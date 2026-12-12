// Sends programs to the compile worker (compile_worker.ts) when COMPILER_URL is set. Has the
// same compile() as Compiler, so the controller does not care where compiling happens.

import { validateSketchSource } from "../controllers/compile_guard.js";
import { logger } from "../utils/logger.js";
import type { BoardKey, CompileResult } from "./compiler.js";

/** File names the worker may give; anything else is replaced. */
const FILENAMES = ["program.dw", "program.uf2"];

function failure(info: string, trace: string): CompileResult {
    return { ok: false, info, message: {}, trace };
}

export class RemoteCompiler {
    /**
     * @param url the worker, e.g. http://compiler:12033
     * @param timeoutMs how long to wait for an answer, including the time in the worker's queue
     */
    constructor(readonly url: string, readonly timeoutMs: number) {}

    async compile(board: BoardKey, code: unknown): Promise<CompileResult> {
        // Checked here too, so a refused program never leaves the web app.
        const refusal = validateSketchSource(code);
        if (refusal) {
            return failure("The program was not compiled", refusal);
        }
        let response: Response;
        try {
            response = await fetch(new URL("/compile", this.url), {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ board, code }),
                signal: AbortSignal.timeout(this.timeoutMs),
            });
        } catch (error) {
            logger.error("The compile worker cannot be reached", String(error));
            return failure("The compiler is not available", "The compiler could not be reached. Try again in a minute.");
        }
        const type = response.headers.get("content-type") || "";
        if (response.ok && type.startsWith("application/octet-stream")) {
            const filename = response.headers.get("x-program-filename") || "";
            return {
                ok: true,
                file: Buffer.from(await response.arrayBuffer()),
                filename: FILENAMES.includes(filename) ? filename : "program.bin",
            };
        }
        if (type.startsWith("application/json")) {
            const report: any = await response.json().catch((): null => null);
            if (report && report.ok === false) {
                return {
                    ok: false,
                    info: String(report.info ?? "The program was not compiled"),
                    message: typeof report.message === "object" && report.message ? report.message : {},
                    trace: String(report.trace ?? ""),
                };
            }
        }
        logger.error("The compile worker sent an unexpected answer", response.status, type);
        return failure("An error occured on the server", "");
    }
}

let shared: RemoteCompiler | null | undefined;

/** The worker of this process when COMPILER_URL is set, otherwise null (compile in-process). */
export function getRemoteCompiler(env: NodeJS.ProcessEnv = process.env): RemoteCompiler | null {
    if (shared === undefined) {
        const timeout = parseInt(env.COMPILER_TIMEOUT_MS || "", 10);
        shared = env.COMPILER_URL
            ? new RemoteCompiler(env.COMPILER_URL, Number.isInteger(timeout) && timeout > 0 ? timeout : 10 * 60 * 1000)
            : null;
    }
    return shared;
}
