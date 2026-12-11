// The compile worker (REFACTORING_PLAN.md, A5.4): compiles programs for the web app, in a
// container of its own. Same image as the web app, another command:
//
//   node backend/dist/backend/compile_worker.js
//
// It needs no secrets, no database and no internet: run it read-only, as the user
// "compiler", on a network only the web app can reach, with CPU and memory limits. The web
// app sends programs to it when COMPILER_URL is set (see compile/remote_compiler.ts).
// The worker has no rate limits or login of its own: never publish its port.
//
//   POST /compile  {"board": "dwenguino" | "halberd" | "dwenguino_v3", "code": "..."}
//                  → 200 application/octet-stream, the file; its name in X-Program-Filename
//                  → 200 application/json, an error report {ok: false, info, message, trace}
//   GET /healthz   → 200 {status: "ok", running, waiting}

import http from "http";
import { pathToFileURL } from "url";
import { getCompiler, type CompileResult } from "./compile/compiler.js";
import { logger } from "./utils/logger.js";

/** Largest request body: a program of MAX_SOURCE_LENGTH characters, JSON-escaped. */
const MAX_BODY_BYTES = 4 * 1024 * 1024;

function sendJson(res: http.ServerResponse, status: number, body: unknown) {
    const text = JSON.stringify(body);
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(text) });
    res.end(text);
}

function badRequest(res: http.ServerResponse, status: number, trace: string) {
    sendJson(res, status, { ok: false, info: "The program was not compiled", message: {}, trace });
}

function sendResult(res: http.ServerResponse, result: CompileResult) {
    if (result.ok === false) {
        sendJson(res, 200, result);
        return;
    }
    res.writeHead(200, {
        "Content-Type": "application/octet-stream",
        "Content-Length": result.file.length,
        "X-Program-Filename": result.filename,
    });
    res.end(result.file);
}

/** The request body, or null when it is larger than MAX_BODY_BYTES (the rest is read and dropped). */
function readBody(req: http.IncomingMessage): Promise<Buffer | null> {
    return new Promise((resolve, reject) => {
        const chunks: Buffer[] = [];
        let size = 0;
        req.on("data", (chunk: Buffer) => {
            size += chunk.length;
            if (size <= MAX_BODY_BYTES) chunks.push(chunk);
        });
        req.on("end", () => resolve(size > MAX_BODY_BYTES ? null : Buffer.concat(chunks)));
        req.on("error", reject);
    });
}

export function createWorkerServer() {
    const compiler = getCompiler();
    return http.createServer(async (req, res) => {
        try {
            if (req.method === "GET" && req.url === "/healthz") {
                sendJson(res, 200, { status: "ok", ...compiler.queue.stats });
                return;
            }
            if (req.method !== "POST" || req.url !== "/compile") {
                sendJson(res, 404, { error: "not found" });
                return;
            }
            const body = await readBody(req);
            if (body === null) {
                badRequest(res, 413, "The program is too large to compile.");
                return;
            }
            let request: { board?: unknown; code?: unknown };
            try {
                request = JSON.parse(body.toString("utf8"));
            } catch {
                badRequest(res, 400, "The request is not valid JSON.");
                return;
            }
            // compile() checks the board and the code itself.
            sendResult(res, await compiler.compile(request?.board as never, request?.code));
        } catch (error) {
            logger.error("The compile worker failed on a request", error);
            if (!res.headersSent) {
                sendJson(res, 500, { ok: false, info: "An error occured on the server", message: {}, trace: "" });
            } else {
                res.destroy();
            }
        }
    });
}

// Started as a program (not imported by a test).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const port = parseInt(process.env.COMPILER_PORT || "12033", 10);
    const server = createWorkerServer();
    server.listen(port, () => {
        const { concurrency } = getCompiler().config;
        logger.info(`Compile worker listening on port ${port}, ${concurrency} compiles at a time.`);
    });
    const stop = () => server.close(() => process.exit(0));
    process.on("SIGTERM", stop);
    process.on("SIGINT", stop);
}
