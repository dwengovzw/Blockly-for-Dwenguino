// Runs one toolchain program (make, arduino-cli, ...) for a compile.
//
// - No shell: the program and its arguments are passed as a list, so nothing in them is
//   interpreted by a shell.
// - The program gets a minimal environment (buildCompilerEnv), never the server's secrets,
//   and runs as COMPILE_UID/COMPILE_GID when those are set.
// - It runs in its own process group. On timeout, or when it writes too much output, the
//   whole group is killed: make and arduino-cli start compilers of their own, and killing
//   only the parent would leave those running.

import { spawn } from "child_process";
import { buildCompilerEnv, compilerUserOptions } from "../controllers/compile_guard.js";
import { logger } from "../utils/logger.js";

export interface CommandResult {
    /** Exit code, or null when the program was ended by a signal. */
    code: number | null;
    signal: NodeJS.Signals | null;
    /** True when we killed it: timeout or too much output. */
    killed: boolean;
    stdout: string;
    stderr: string;
}

export interface CommandOptions {
    cwd?: string;
    /** Variables added to the minimal environment. */
    env?: Record<string, string>;
    timeoutMs: number;
    /** Most bytes kept of stdout and of stderr together; past this the program is killed. */
    maxOutputBytes?: number;
}

const DEFAULT_MAX_OUTPUT = 20 * 1024 * 1024;

export function runCommand(file: string, args: string[], options: CommandOptions): Promise<CommandResult> {
    const maxOutput = options.maxOutputBytes ?? DEFAULT_MAX_OUTPUT;
    logger.debug("compile step:", file, args.join(" "));
    return new Promise((resolve) => {
        const child = spawn(file, args, {
            cwd: options.cwd,
            env: buildCompilerEnv(options.env ?? {}),
            detached: true, // its own process group, see killGroup
            stdio: ["ignore", "pipe", "pipe"],
            ...compilerUserOptions(),
        });
        const stdout: Buffer[] = [];
        const stderr: Buffer[] = [];
        let outputBytes = 0;
        let killed = false;
        let settled = false;

        const killGroup = () => {
            if (child.pid === undefined) return;
            try {
                process.kill(-child.pid, "SIGKILL");
            } catch {
                // The group is already gone.
            }
        };
        const collect = (into: Buffer[]) => (chunk: Buffer) => {
            outputBytes += chunk.length;
            if (outputBytes > maxOutput) {
                if (!killed) {
                    killed = true;
                    killGroup();
                }
                return;
            }
            into.push(chunk);
        };
        child.stdout.on("data", collect(stdout));
        child.stderr.on("data", collect(stderr));

        const timer = setTimeout(() => {
            killed = true;
            killGroup();
        }, options.timeoutMs);

        const finish = (code: number | null, signal: NodeJS.Signals | null, extraError = "") => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            // Whatever the program left running in the background goes too.
            killGroup();
            resolve({
                code,
                signal,
                killed,
                stdout: Buffer.concat(stdout).toString("utf8"),
                stderr: Buffer.concat(stderr).toString("utf8") + extraError,
            });
        };
        // "error": the program could not be started (missing, not executable).
        child.on("error", (error) => finish(null, null, String(error.message)));
        child.on("close", (code, signal) => finish(code, signal));
    });
}
