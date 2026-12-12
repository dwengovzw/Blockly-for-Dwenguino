// The utilities controller: compiling programs for the boards.
// Compiling itself happens in backend/compile/; this file turns its result into a response.

import { getCompiler, type BoardKey, type CompileResult } from '../compile/compiler.js';
import { getRemoteCompiler } from '../compile/remote_compiler.js';
import type { Response } from 'express';

class UtilController{

    /** Compiles in the compile worker when COMPILER_URL is set, otherwise in this process. */
    static compiler() {
        return getRemoteCompiler() ?? getCompiler();
    }

    /** Compiles the code for the board and sends the file, or the compile errors as error.log. */
    static async compileAndSend(code: unknown, res: Response, board: BoardKey) {
        const result: CompileResult = await UtilController.compiler().compile(board, code);
        if (result.ok === false) {
            UtilController.sendErrorMessage(res, "error", result.info, result.message, result.trace);
            return;
        }
        res.attachment(result.filename);
        res.type("application/octet-stream");
        res.send(result.file);
    }

    /**
     * Sends an error report. The IDE shows a compile error only for a 200 response with an
     * error.log attachment, so every refusal is sent this way. The trace must not hold server
     * paths (the compiler removes them).
     */
    static sendErrorMessage(res: Response, status: string, info: string, message?: unknown, trace?: unknown){
        let response = JSON.stringify({
            status: status,
            info: info,
            message: message ?? {},
            trace: String(trace ?? ""),
        });
        res.writeHead(200, {
            'Content-Type': "text/plain; charset=utf-8",
            'Content-disposition': 'attachment;filename=' + "error.log",
            'Content-Length': Buffer.byteLength(response, 'utf8')
        });
        res.end(response, 'utf8');
    }

}

export default UtilController;
