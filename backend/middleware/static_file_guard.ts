import path from "path";
import { Request, Response, NextFunction } from "express";
import { settings } from "../config/settings.js";

// The frontend folder holds source code, templates, notes and vendored build tooling next to
// the files the browser needs. Only the paths below are served from /dwenguinoblockly; the
// rest gets a 404. Add a folder here when the pages start loading something new from it.

/** Folders the browser loads from (matched against the start of the path). */
const ALLOWED_FOLDERS = [
    "/DwenguinoIDE/js/dist/",       // simulator bundle and its chunks, Blockly with its texts and media
    "/DwenguinoIDE/js/lib/",        // jQuery, JsDiff, ResizeSensor, ElementQueries
    "/DwenguinoIDE/css/",
    "/DwenguinoIDE/img/",
    "/DwenguinoIDE/fonts/",
    "/DwenguinoIDE/webfonts/",
    "/DwenguinoIDE/levels/",        // toolbox per scenario
    "/DwenguinoIDE/models/",        // the 3D model of the gripper scenario
    "/DwenguinoIDE/firmware/",      // firmware the editor offers for a board (MicroPython for the Dwenguino V3)
    "/DwenguinoIDE/exercise_templates/",
    "/dashboards/js/dist/",         // dashboards bundle (Lit, Vaadin, the IDE's texts) and its locale chunks
    // Dwengo's block and generator scripts; Blockly itself is in /DwenguinoIDE/js/dist/blockly/
    "/blockly/blocks/",
    "/blockly/generators/",
];

/** Single files the pages load from folders that are otherwise private. */
const ALLOWED_FILES = [
    "/", "/index.html",             // redirects old /dwenguinoblockly/ links to the IDE
    "/DwenguinoIDE/js/src/settings.js",
    "/DwenguinoIDE/js/src/goog_shim.js",
];

/** Never served, even inside an allowed folder. */
const BLOCKED_FILES = [
    /\.(?:ts|tsx|ejs|md|bak|orig|sh|cjs)$/i,  // source, templates, notes, scripts (.d.ts included)
    /(?:^|\/)\.[^/]*$/,                       // dotfiles like .gitignore or .env
    /(?:^|\/)(?:package(?:-lock)?|tsconfig[^/]*)\.json$/i,
];

/** Source maps expose the original source: served only with SERVE_SOURCE_MAPS (default: outside production). */
const SOURCE_MAP = /\.map$/i;

export function isBlockedStaticPath(urlPath: string, blockSourceMaps: boolean): boolean {
    let decoded: string;
    try {
        decoded = decodeURIComponent(urlPath);
    } catch {
        return true;
    }
    if (decoded.includes("\0") || decoded.includes("\\")) return true;
    // Collapse "//" and resolve "." and ".." the way the static file server will
    const normalized = path.posix.normalize(decoded);
    const allowed = ALLOWED_FILES.includes(normalized)
        || ALLOWED_FOLDERS.some((folder) => normalized.startsWith(folder));
    if (!allowed) return true;
    if (BLOCKED_FILES.some((pattern) => pattern.test(normalized))) return true;
    return blockSourceMaps && SOURCE_MAP.test(normalized);
}

export function staticFileGuard(req: Request, res: Response, next: NextFunction) {
    if (isBlockedStaticPath(req.path, !settings.serveSourceMaps)) {
        return res.status(404).send("Not found");
    }
    next();
}
