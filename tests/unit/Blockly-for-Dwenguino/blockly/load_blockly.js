/**
 * Loads the vendored Blockly with the IDE's own blocks and generators into the test's global
 * scope, in the order index.ejs loads them, so tests see what the IDE page sees.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(here, "../../../..");
export const FRONTEND = path.join(REPO, "Blockly-for-Dwenguino");

function load(file) {
    // Indirect eval runs the script in the global scope, like a <script> tag.
    try {
        // In a browser a script's top-level vars are global even in strict
        // mode; in a strict indirect eval they are not, so drop the directive.
        const source = fs.readFileSync(path.join(FRONTEND, file), "utf8").replace(/^\s*(['"])use strict\1;/m, "");
        (0, eval)(source);
    } catch (e) {
        e.message = file + ": " + e.message;
        throw e;
    }
}

/** The blockly/blocks and blockly/generators scripts index.ejs loads, in page order, without repeats. */
export function pageBlocklyScripts() {
    const page = fs.readFileSync(path.join(FRONTEND, "index.ejs"), "utf8");
    const scripts = [...page.matchAll(/<script src="[^"]*\/dwenguinoblockly\/(blockly\/(?:blocks|generators)\/[^"]+\.js)"><\/script>/g)]
        .map((m) => m[1]);
    return [...new Set(scripts)];
}

let loaded = false;

/** Load Blockly, English messages and every block and generator script of the IDE page. */
export function loadBlockly() {
    if (loaded) return;
    loaded = true;
    // blockly_compressed.js is strict code: its `var Blockly` stays local.
    const core = fs.readFileSync(path.join(FRONTEND, "blockly", "blockly_compressed.js"), "utf8");
    globalThis.Blockly = new Function(core + ";return Blockly;")();
    load("DwenguinoIDE/js/src/goog_shim.js");
    load("blockly/msg/js/en.js");
    load("blockly/msg/messages.js");
    load("DwenguinoIDE/msg/fallback.js");
    load("DwenguinoIDE/msg/en.js");
    globalThis.settings = { basepath: "", hostname: "" };
    globalThis.DwenguinoBlocklyLanguageSettings = {
        translate: (keys) => MSG[keys[0]] || MSG_FALLBACK[keys[0]] || "No translation",
        translateFrom: (section, keys) => (MSG[section] || MSG_FALLBACK[section] || {})[keys[0]] || "No translation",
    };
    pageBlocklyScripts().forEach(load);
}
