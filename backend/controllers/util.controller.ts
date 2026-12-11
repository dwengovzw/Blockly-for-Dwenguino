// The utilities controller: compiling programs for the boards, and the language cookie.
// Compiling itself happens in backend/compile/; this file turns its result into a response.

import { getCompiler, type BoardKey, type CompileResult } from '../compile/compiler.js';
import { getRemoteCompiler } from '../compile/remote_compiler.js';

class UtilController{

    /** Compiles in the compile worker when COMPILER_URL is set, otherwise in this process. */
    static compiler() {
        return getRemoteCompiler() ?? getCompiler();
    }

    static async compileAndSend(req, res, board: BoardKey) {
        const result: CompileResult = await UtilController.compiler().compile(board, req.data?.["code"]);
        if (result.ok === false) {
            UtilController.sendErrorMessage(res, "error", result.info, result.message, result.trace);
            return;
        }
        res.attachment(result.filename);
        res.type("application/octet-stream");
        res.send(result.file);
    }

    // Compile for the Dwenguino, as a file for its USB bootloader.
    static getDwenguinoBinary(req, res) {
        return UtilController.compileAndSend(req, res, "dwenguino");
    }

    // Compile for the Halberd, as a file for its UF2 bootloader.
    static getHalberdBinary(req, res) {
        return UtilController.compileAndSend(req, res, "halberd");
    }

    // Compile for the Dwenguino V3 (ESP32-S3), as a file for its TinyUF2 bootloader.
    static getDwenguinoV3Binary(req, res) {
        return UtilController.compileAndSend(req, res, "dwenguino_v3");
    }

    /**
     * Sends an error report. The IDE shows a compile error only for a 200 response with an
     * error.log attachment, so every refusal is sent this way. The trace must not hold server
     * paths (the compiler removes them).
     */
    static sendErrorMessage(res, status, info, message, trace){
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

    /**
     * Sets the preferred language of the user as a language cookie, used for email communication.
     * The language should be included as a two-letter country code. This request should be made every
     * time the user changes the language in the frontend application.
     * @param {*} req 
     * @param {*} res 
     */
    static setLanguage(req, res) {
        const { 
            lang
        } = req.body;

        let errors:object[] = [];

        if (!lang) {
            errors.push({msg: "no-lang-included"});
        }

        if (errors.length > 0) {
            res.status(401).send(errors);
        } else {
            res.cookie('lang', lang, { maxAge: 900000, httpOnly: true });
            res.status(200).send(lang);    
        }
        res.status(200);
    };



}

export default UtilController;

