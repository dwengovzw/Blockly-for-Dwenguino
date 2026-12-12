// Compiles a program for one of the boards and returns the file for the board's bootloader.
//
// Used by the web app (in-process) and by the compile worker (compile_worker.ts). It does
// not know about Express: callers turn the result into a response.
//
// Layout on disk:
//   compilationDir  the toolchain (backend/compilation), only read.
//   workDir         where programs are built. It links to the toolchain files, so the
//                   Makefile's relative paths (../Arduino.mk, ../hardware) work from a
//                   build folder inside it. Build folders ("slots", sketch-<board><n>) are
//                   kept between compiles: the core and libraries are built once per slot,
//                   after that only the program is. At most `concurrency` slots per board.
//                   workDir/cache holds the compiled programs (compile_cache.ts).

import fs from "fs";
import os from "os";
import path from "path";
import { compilerUserOptions, hideServerPaths, validateSketchSource } from "../controllers/compile_guard.js";
import { logger } from "../utils/logger.js";
import { CompileCache } from "./compile_cache.js";
import { CompileQueue, QueueFullError } from "./compile_queue.js";
import { runCommand, type CommandResult } from "./run_command.js";

export type BoardKey = "dwenguino" | "halberd" | "dwenguino_v3";
export const BOARD_KEYS: BoardKey[] = ["dwenguino", "halberd", "dwenguino_v3"];

export type CompileResult =
    | { ok: true; file: Buffer; filename: string }
    | {
        ok: false;
        /** Short description, shown as the title of the error in the IDE. */
        info: string;
        /** What the IDE uses of the process error. */
        message: { signal?: string | null; code?: number | null; killed?: boolean };
        /** Compiler output for the user, without server paths. */
        trace: string;
    };

export interface CompilerConfig {
    compilationDir: string;
    workDir: string;
    /** Compiles at the same time. */
    concurrency: number;
    /** Compiles waiting for a place; past this, a compile is refused. */
    maxWaiting: number;
    /** Time limit for one toolchain step, per board. */
    timeoutMs: Record<BoardKey, number>;
    /** Size of the cache of compiled programs; 0 turns it off. */
    cacheBytes: number;
}

/** A program the compiler cannot or will not handle: sent to the user as an error report. */
function failure(info: string, trace = "", result?: CommandResult): CompileResult {
    return {
        ok: false,
        info,
        message: result ? { signal: result.signal, code: result.code, killed: result.killed } : {},
        trace,
    };
}

interface ArduinoCliBoard {
    /** Fully qualified board name; the platform is vendored in compilation/hardware/. */
    fqbn: string;
    /** Extra library folders, relative to the compilation folder. */
    libraries: string[];
    /** The file sent to the user. */
    output: (buildDir: string, sketchName: string) => string;
    /** Optional step that turns the compile output into that file. */
    convert?: (buildDir: string, sketchName: string) => { file: string; args: string[] };
}

/**
 * A build slot: a folder that is kept between compiles, so the next compile only rebuilds
 * the program and not the core and libraries. dir holds the sources, objDir (inside dir) the
 * build output. One compile at a time uses a slot.
 */
interface BuildSlot {
    name: string;
    dir: string;
    objDir: string;
}

/** Part of a slot's folder name; letters and digits only (see hideServerPaths). */
const SLOT_TAG: Record<BoardKey, string> = { dwenguino: "dwenguino", halberd: "halberd", dwenguino_v3: "dwenguinov3" };

export class Compiler {
    readonly queue: CompileQueue;
    readonly cache: CompileCache | null;
    /** Compiles under way, by cache key: the same program sent twice at once is built once. */
    private readonly inFlight = new Map<string, Promise<CompileResult>>();
    private readonly binDir: string;
    private readonly arduinoCliBoards: Record<"halberd" | "dwenguino_v3", ArduinoCliBoard>;
    private workDirReady: Promise<void> | null = null;
    private readonly freeSlots: Record<BoardKey, BuildSlot[]> = { dwenguino: [], halberd: [], dwenguino_v3: [] };
    private slotsMade = 0;

    constructor(readonly config: CompilerConfig) {
        this.queue = new CompileQueue(config.concurrency, config.maxWaiting);
        this.cache = config.cacheBytes > 0 ? new CompileCache(path.join(config.workDir, "cache"), config.cacheBytes) : null;
        this.binDir = path.join(config.compilationDir, "bin", process.env.DEPLOYED_OS || "linux");
        const uf2conv = path.join(this.binDir, "uf2conv.py");
        this.arduinoCliBoards = {
            // nRF52: compile to hex, then convert to UF2 for the UF2 bootloader.
            halberd: {
                fqbn: "dwengo:nrf52:halberd",
                libraries: [],
                output: (buildDir, sketch) => path.join(buildDir, sketch + ".uf2"),
                convert: (buildDir, sketch) => ({
                    file: "python3",
                    args: [uf2conv, path.join(buildDir, sketch + ".ino.hex"), "-f", "0xada52840", "--convert",
                        "--output", path.join(buildDir, sketch + ".uf2")],
                }),
            },
            // ESP32-S3: the platform's build recipe already writes <sketch>.ino.uf2 for TinyUF2.
            dwenguino_v3: {
                fqbn: "dwengo:esp32:dwenguino_v3",
                libraries: ["board_libraries/dwenguino_v3"],
                output: (buildDir, sketch) => path.join(buildDir, sketch + ".ino.uf2"),
            },
        };
    }

    /**
     * Compiles code for board. Never throws: every problem becomes an error report.
     */
    async compile(board: BoardKey, code: unknown): Promise<CompileResult> {
        if (!BOARD_KEYS.includes(board)) {
            return failure("The program was not compiled", "Unknown board.");
        }
        const refusal = validateSketchSource(code);
        if (refusal) {
            return failure("The program was not compiled", refusal);
        }
        const key = CompileCache.key(board, code as string);
        const cached = await this.cache?.get(key);
        if (cached) {
            return { ok: true, ...cached };
        }
        let compiling = this.inFlight.get(key);
        if (!compiling) {
            compiling = this.queueBuild(board, code as string, key)
                .finally(() => this.inFlight.delete(key));
            this.inFlight.set(key, compiling);
        }
        return compiling;
    }

    private async queueBuild(board: BoardKey, code: string, key: string): Promise<CompileResult> {
        try {
            const result = await this.queue.run(() => this.build(board, code));
            if (result.ok === true) {
                await this.cache?.put(key, { file: result.file, filename: result.filename });
            }
            return result;
        } catch (error) {
            if (error instanceof QueueFullError) {
                return failure("The compiler is busy",
                    "Many programs are being compiled right now. Wait a minute and try again.");
            }
            logger.error("Compiling failed unexpectedly", error);
            return failure("An error occured on the server");
        }
    }

    private async build(board: BoardKey, code: string): Promise<CompileResult> {
        await this.prepareWorkDir();
        const slot = this.freeSlots[board].pop() ?? await this.newSlot(board);
        // A slot is used again only when its build output can be trusted.
        let reusable = false;
        try {
            await this.removeOutputs(slot);
            const result = board === "dwenguino"
                ? await this.buildDwenguino(slot, code)
                : await this.buildArduinoCli(board, slot, code);
            if (result.ok === false) {
                result.trace = hideServerPaths(result.trace, [this.config.compilationDir, this.config.workDir]);
                // A killed compiler (timeout, too much output) can leave half-written objects
                // that look up to date. A compile error leaves the core and libraries intact.
                reusable = !result.message.killed;
            } else {
                reusable = true;
            }
            return result;
        } finally {
            if (reusable) {
                this.freeSlots[board].push(slot);
            } else {
                await fs.promises.rm(slot.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
                    .catch((error) => logger.warn("Unable to remove the build folder", slot.dir, error));
            }
        }
    }

    /**
     * Links the toolchain files into the work folder, once, and removes build slots of an
     * earlier process: they may have been built with another toolchain.
     */
    private prepareWorkDir(): Promise<void> {
        this.workDirReady ??= (async () => {
            const { compilationDir, workDir } = this.config;
            await fs.promises.mkdir(workDir, { recursive: true });
            for (const entry of await fs.promises.readdir(workDir)) {
                if (entry.startsWith("sketch-")) {
                    await fs.promises.rm(path.join(workDir, entry), { recursive: true, force: true });
                }
            }
            for (const entry of await fs.promises.readdir(compilationDir)) {
                if (entry.startsWith("sketch-") || entry.startsWith(".")) continue;
                const link = path.join(workDir, entry);
                const target = path.join(compilationDir, entry);
                const existing = await fs.promises.readlink(link).catch((): null => null);
                if (existing === target) continue;
                await fs.promises.rm(link, { recursive: true, force: true });
                await fs.promises.symlink(target, link);
            }
        })().catch((error) => {
            this.workDirReady = null; // try again with the next compile
            throw error;
        });
        return this.workDirReady;
    }

    private async newSlot(board: BoardKey): Promise<BuildSlot> {
        const id = SLOT_TAG[board] + this.slotsMade++;
        const name = "sketch-" + id;
        const dir = path.join(this.config.workDir, name);
        await fs.promises.rm(dir, { recursive: true, force: true });
        await fs.promises.mkdir(dir);
        await this.giveToCompiler(dir);
        // Like the toolchain links in workDir: arduino-cli looks for hardware/ in its user
        // folder, which is the slot's folder.
        await fs.promises.symlink(path.join(this.config.compilationDir, "hardware"), path.join(dir, "hardware"));
        if (board === "dwenguino") {
            const makefile = path.join(dir, "Makefile");
            await fs.promises.copyFile(path.join(this.config.compilationDir, "Makefile"), makefile);
            await this.giveToCompiler(makefile);
        }
        return { name, dir, objDir: path.join(dir, "build-" + id) };
    }

    /**
     * Removes the previous program's output files (all named after the slot), so a build
     * that fails can never send the previous user's program.
     */
    private async removeOutputs(slot: BuildSlot) {
        const files = await fs.promises.readdir(slot.objDir).catch(() => [] as string[]);
        await Promise.all(files.filter((file) => file.startsWith(slot.name + "."))
            .map((file) => fs.promises.rm(path.join(slot.objDir, file), { force: true })));
    }

    /** The compiler may run as another user (COMPILE_UID), which must own what it writes to. */
    private async giveToCompiler(file: string) {
        const { uid, gid } = compilerUserOptions();
        if (uid !== undefined && gid !== undefined) {
            await fs.promises.chown(file, uid, gid);
        }
    }

    private async writeSource(file: string, code: string) {
        await fs.promises.writeFile(file, code);
        await this.giveToCompiler(file);
    }

    private run(board: BoardKey, file: string, args: string[], env?: Record<string, string>) {
        return runCommand(file, args, { env, timeoutMs: this.config.timeoutMs[board] });
    }

    /** Dwenguino (ATmega32U4): the Makefile, then the signature the USB bootloader expects. */
    private async buildDwenguino(build: BuildSlot, code: string): Promise<CompileResult> {
        // A newer sketch.cpp makes make rebuild the program; the core and libraries are up to date.
        await this.writeSource(path.join(build.dir, "sketch.cpp"), code);

        const make = await this.run("dwenguino", path.join(this.binDir, "make"),
            ["-C", build.dir, "OBJDIR=" + path.basename(build.objDir)]);
        if (make.code !== 0) {
            return failure("An error occured during compilation", make.stderr, make);
        }

        // The Makefile names its output after the folder.
        const elf = path.join(build.objDir, build.name + ".elf");
        const flat = path.join(build.objDir, build.name + ".flat.bin");
        const objcopy = await this.run("dwenguino", this.avrTool("avr-objcopy"), ["-O", "binary", elf, flat]);
        if (objcopy.code !== 0) {
            return failure("An error occured during signing", objcopy.stderr, objcopy);
        }
        const program = await fs.promises.readFile(flat);
        return { ok: true, file: signDwenguinoProgram(program), filename: "program.dw" };
    }

    /** The bundled AVR tool, or the one on PATH when it is not bundled. */
    private avrTool(name: string): string {
        const bundled = path.join(this.config.compilationDir, "hardware", "tools", "avr", "bin", name);
        return fs.existsSync(bundled) ? bundled : name;
    }

    /**
     * Halberd and Dwenguino V3: arduino-cli, with the board's platform vendored in
     * compilation/hardware/. ARDUINO_DIRECTORIES_USER points at the build folder, which links
     * to it. The toolchains are installed by deploy/install_compilation_toolchains.sh.
     */
    private async buildArduinoCli(boardKey: "halberd" | "dwenguino_v3", build: BuildSlot, code: string): Promise<CompileResult> {
        const board = this.arduinoCliBoards[boardKey];
        // arduino-cli wants the sketch file named after its folder.
        await this.writeSource(path.join(build.dir, build.name + ".ino"), code);

        const libraries = board.libraries.flatMap((library) => ["--libraries", path.join(this.config.compilationDir, library)]);
        const compile = await this.run(boardKey, path.join(this.binDir, "arduino-cli"),
            ["compile", "--fqbn", board.fqbn, ...libraries, build.dir, "--build-path", build.objDir],
            { ARDUINO_DIRECTORIES_USER: build.dir });
        if (compile.code !== 0) {
            return failure("An error occured during compilation", compile.stderr, compile);
        }
        if (board.convert) {
            const step = board.convert(build.objDir, build.name);
            const convert = await this.run(boardKey, step.file, step.args);
            if (convert.code !== 0) {
                return failure("An error occured during UF2 conversion", convert.stderr, convert);
            }
        }
        const file = await fs.promises.readFile(board.output(build.objDir, build.name));
        return { ok: true, file, filename: "program.uf2" };
    }
}

/**
 * The Dwenguino USB bootloader expects a 512-byte header sector before the program:
 * a 4-byte signature, the number of 512-byte sectors that follow, then zeros.
 * (Formerly compilation/signature/package.sh.)
 */
export function signDwenguinoProgram(program: Buffer): Buffer {
    const SECTOR = 512;
    const header = Buffer.alloc(SECTOR);
    header.set([0x74, 0x08, 0xcc, 0x96], 0);
    header[4] = (Math.floor(program.length / SECTOR) + 1) & 0xff;
    return Buffer.concat([header, program]);
}

function positiveInt(value: string | undefined, fallback: number): number {
    const parsed = parseInt(value || "", 10);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

/** The configuration from the environment; see the compile section of backend/README.md. */
export function configFromEnv(env: NodeJS.ProcessEnv = process.env): CompilerConfig {
    const timeout = env.COMPILE_TIMEOUT_MS ? positiveInt(env.COMPILE_TIMEOUT_MS, 60_000) : undefined;
    return {
        compilationDir: path.resolve("backend", "compilation"),
        workDir: path.resolve(env.COMPILE_WORK_DIR || path.join(os.tmpdir(), "dwenguino-compile")),
        concurrency: positiveInt(env.COMPILE_CONCURRENCY, Math.max(1, os.cpus().length - 1)),
        maxWaiting: positiveInt(env.COMPILE_QUEUE_LIMIT, 100),
        // The ESP32 toolchain is much slower than the others.
        timeoutMs: { dwenguino: timeout ?? 60_000, halberd: timeout ?? 60_000, dwenguino_v3: timeout ?? 120_000 },
        cacheBytes: (env.COMPILE_CACHE_MB === "0" ? 0 : positiveInt(env.COMPILE_CACHE_MB, 256)) * 1024 * 1024,
    };
}

let shared: Compiler | null = null;

/** The compiler of this process, configured from the environment. */
export function getCompiler(): Compiler {
    shared ??= new Compiler(configFromEnv());
    return shared;
}
