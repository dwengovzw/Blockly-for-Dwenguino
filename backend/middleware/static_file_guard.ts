import { Request, Response, NextFunction } from "express";

// The frontend folder is served as static files, but it also holds source code, templates,
// notes, backups and unused vendored demos. Until the build writes everything the browser
// needs into one public folder (REFACTORING_PLAN.md, A3), this guard refuses the files the
// browser never needs.

/** Folders that are never served (matched against the start of the path). */
const BLOCKED_FOLDERS = [
    "/blockly/demos/",
    "/blockly/tests/",
    "/blockly/appengine/",
    "/DwenguinoIDE/js/lib/admin/",
    "/node_modules/",
];

/** File names and extensions that are never served. */
const BLOCKED_FILES = [
    /\.(?:ts|tsx|ejs|md|bak|orig|sh|cjs)$/i,  // source, templates, notes, scripts (.d.ts included)
    /(?:^|\/)\.[^/]*$/,                       // dotfiles like .gitignore or .env
    /_backup\d*\.[^/]*$/i,                    // old copies like DwenguinoSimulation_backup.js
    /(?:^|\/)(?:package(?:-lock)?|tsconfig[^/]*)\.json$/i,
    /(?:^|\/)admin\.html$/i,
    /(?:^|\/)tsconfigold\.json\.txt$/i,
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
    if (BLOCKED_FOLDERS.some((folder) => decoded.startsWith(folder))) return true;
    if (BLOCKED_FILES.some((pattern) => pattern.test(decoded))) return true;
    return production && SOURCE_MAP.test(decoded);
}

export function staticFileGuard(req: Request, res: Response, next: NextFunction) {
    if (isBlockedStaticPath(req.path, process.env.NODE_ENV === "production")) {
        return res.status(404).send("Not found");
    }
    next();
}
