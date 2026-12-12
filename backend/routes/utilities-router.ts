import express from 'express';
import UtilController from '../controllers/util.controller.js';
import { compileRateLimit } from '../middleware/rate_limits.js';
import { asyncHandler } from '../middleware/errors.js';
import type { BoardKey } from '../compile/compiler.js';

let utilitiesRouter = express.Router();

// Compiling is anonymous (it works without logging in) but rate-limited per IP address.
utilitiesRouter.use(compileRateLimit);

// Each board's route takes the code from the query (GET) or the body (POST). A program that does
// not compile is answered as a 200 with an error.log attachment: the IDE depends on that.
const routes: [string, BoardKey][] = [
    ['/getDwenguinoBinary', 'dwenguino'],     // a file for the Dwenguino's USB bootloader
    ['/getHalberdBinary', 'halberd'],         // a file for the Halberd's UF2 bootloader
    ['/getDwenguinoV3Binary', 'dwenguino_v3'], // a file for the Dwenguino V3's TinyUF2 bootloader
];
for (const [path, board] of routes) {
    utilitiesRouter.get(path, asyncHandler((req, res) => UtilController.compileAndSend(req.query?.["code"], res, board)));
    utilitiesRouter.post(path, asyncHandler((req, res) => UtilController.compileAndSend(req.body?.["code"], res, board)));
}

export { utilitiesRouter }
