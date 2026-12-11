import path from "path";
import { Request, Response, NextFunction } from "express";

// The frontend folder holds source code, templates, notes and vendored build tooling next to
// the files the browser needs. Only the paths below are served from /dwenguinoblockly; the
// rest gets a 404. Add a folder here when the pages start loading something new from it.

/** Folders the browser loads from (matched against the start of the path). */
const ALLOWED_FOLDERS = [
    "/DwenguinoIDE/js/dist/",       // simulator bundle and its chunks
    "/DwenguinoIDE/js/lib/",        // jQuery, jQuery UI, JsDiff, debugjs, ResizeSensor, ElementQueries
    "/DwenguinoIDE/css/",
    "/DwenguinoIDE/img/",           // also Blockly's media folder
    "/DwenguinoIDE/fonts/",
    "/DwenguinoIDE/webfonts/",
    "/DwenguinoIDE/msg/",           // IDE translations
    "/DwenguinoIDE/levels/",        // toolbox per scenario
    "/DwenguinoIDE/exercise_templates/",
    "/dashboards/js/dist/",
    // Blockly 3 is loaded as separate scripts until the upgrade (REFACTORING_PLAN.md, A7)
    "/blockly/blocks/",
    "/blockly/generators/",
    "/blockly/msg/",
    "/blockly/media/",
];

/** Single files the pages load from folders that are otherwise private. */
const ALLOWED_FILES = [
    "/", "/index.html",             // redirects old /dwenguinoblockly/ links to the IDE
    "/blockly/blockly_compressed.js",
    "/DwenguinoIDE/js/src/settings.js",
    "/DwenguinoIDE/js/src/language_select.js",
    "/DwenguinoIDE/js/src/goog_shim.js",
];

/** Never served, even inside an allowed folder. */
const BLOCKED_FILES = [
    /\.(?:ts|tsx|ejs|md|bak|orig|sh|cjs)$/i,  // source, templates, notes, scripts (.d.ts included)
    /(?:^|\/)\.[^/]*$/,                       // dotfiles like .gitignore or .env
    /(?:^|\/)(?:package(?:-lock)?|tsconfig[^/]*)\.json$/i,
];

/** Source maps are only served outside production: they expose the original source. */
const SOURCE_MAP = /\.map$/i;

export function isBlockedStaticPath(urlPath: string, production: boolean): boolean {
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
    return production && SOURCE_MAP.test(normalized);
}

export function staticFileGuard(req: Request, res: Response, next: NextFunction) {
    if (isBlockedStaticPath(req.path, process.env.NODE_ENV === "production")) {
        return res.status(404).send("Not found");
    }
    next();
}
