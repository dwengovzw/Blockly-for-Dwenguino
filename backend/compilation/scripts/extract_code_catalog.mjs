#!/usr/bin/env node
/**
 * Drafts the code view's IntelliSense catalog (REFACTORING_PLAN.md A9.5) from the boards' headers:
 * the Arduino core and the libraries students use. For every name it prints what it is (function,
 * constant, class with its public methods, object) and its signatures per board.
 *
 * It only drafts: the catalog the IDE uses is written by hand from this output
 * (Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/catalog/catalog.ts), with a short
 * description for each entry. Run it again when a board or a library is added, and compare.
 *
 * The parsing is a few regular expressions, good enough for these headers, not for C++ in general.
 * It misses what only exists through a macro, such as Serial on the Dwenguino V3 and the Halberd
 * (#define Serial USBSerial).
 *
 * usage: node backend/compilation/scripts/extract_code_catalog.mjs [--json] [board ...]
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const here = path.dirname(fileURLToPath(import.meta.url));
const hw = path.resolve(here, "../hardware/dwengo");

// The headers that make up what a student's program can use, per board. Libraries are listed by the
// name the catalog gives them, so a library that is missing on a board shows as missing.
const AVR = path.join(hw, "avr");
const ESP32 = path.join(hw, "esp32/1.0.0");
const NRF52 = path.join(hw, "nrf52/1.0.0");
const BOARDS = {
    dwenguino: {
        core: ["cores/dwenguino/Arduino.h", "cores/dwenguino/Print.h", "cores/dwenguino/Stream.h", "cores/dwenguino/HardwareSerial.h", "cores/dwenguino/WCharacter.h", "variants/dwenguino/pins_arduino.h"].map((f) => path.join(AVR, f)),
        libraries: {
            Dwenguino: ["libraries/Dwenguino/src/Dwenguino.h", "libraries/Dwenguino/src/DwenguinoLCD.h", "libraries/Dwenguino/src/DwenguinoMotor.h"],
            Servo: ["libraries/Servo/src/Servo.h"],
            NewPing: ["libraries/NewPing/src/NewPing.h"],
            Wire: ["libraries/Wire/src/Wire.h"],
            EEPROM: ["libraries/EEPROM/src/EEPROM.h"],
        },
        root: AVR,
    },
    dwenguino_v3: {
        core: ["cores/esp32/Arduino.h", "cores/esp32/esp32-hal-gpio.h", "cores/esp32/esp32-hal-adc.h", "cores/esp32/esp32-hal.h", "cores/esp32/Print.h", "cores/esp32/Stream.h", "cores/esp32/HardwareSerial.h", "cores/esp32/WCharacter.h", "variants/dwenguino_v3/pins_arduino.h"].map((f) => path.join(ESP32, f)),
        libraries: {
            Dwenguino: ["libraries/DwengoCompatibilityLayer/src/Dwenguino.h", "libraries/DwengoCompatibilityLayer/src/DwenguinoLCD.h", "libraries/DwengoCompatibilityLayer/src/DwenguinoMotor.h", "libraries/LiquidCrystal_AIP31068/LiquidCrystal_AIP31068_I2C.h"],
            Servo: ["libraries/Servo/src/Servo.h"],
            Wire: ["libraries/Wire/src/Wire.h"],
            EEPROM: ["libraries/EEPROM/src/EEPROM.h"],
            WiFi: ["libraries/WiFi/src/WiFi.h", "libraries/WiFi/src/WiFiSTA.h", "libraries/WiFi/src/WiFiGeneric.h"],
        },
        root: ESP32,
    },
    halberd: {
        core: ["cores/nRF5/Arduino.h", "cores/nRF5/wiring_digital.h", "cores/nRF5/wiring_analog.h", "cores/nRF5/wiring.h", "cores/nRF5/delay.h", "cores/nRF5/Tone.h", "cores/nRF5/pulse.h", "cores/nRF5/wiring_shift.h", "cores/nRF5/WMath.h", "cores/nRF5/WInterrupts.h", "cores/nRF5/Print.h", "cores/nRF5/Stream.h", "cores/nRF5/Uart.h", "cores/nRF5/WCharacter.h", "variants/halberd/variant.h"].map((f) => path.join(NRF52, f)),
        libraries: {
            Dwenguino: ["libraries/DwengoCompatibilityLayer/src/Dwenguino.h", "libraries/DwengoCompatibilityLayer/src/DwenguinoLCD.h", "libraries/DwengoCompatibilityLayer/src/DwenguinoMotor.h", "libraries/DwengoCompatibilityLayer/src/shared/lcd.h", "libraries/DwengoCompatibilityLayer/src/shared/dc_motor.h", "libraries/DwengoCompatibilityLayer/src/Halberd/Halberd_v2_nrf52.h"],
            Servo: ["libraries/Servo/src/Servo.h"],
            NewPing: ["libraries/NewPing/src/NewPing.h"],
            Wire: ["libraries/Wire/Wire.h"],
            HalberdGripper: ["libraries/HalberdGripper/src/HalberdGripper.h"],
        },
        root: NRF52,
    },
};

/** Comments out, line continuations joined, whitespace runs single spaces within lines. */
function clean(source) {
    return source
        .replace(/\/\*[\s\S]*?\*\//g, " ")
        .replace(/\/\/.*$/gm, "")
        .replace(/\\\n/g, " ");
}

/** The body of the braces that open at `open`, and where it ends. */
function braceBody(text, open) {
    let depth = 0;
    for (let i = open; i < text.length; i++) {
        if (text[i] === "{") depth++;
        else if (text[i] === "}" && --depth === 0) return { body: text.slice(open + 1, i), end: i };
    }
    return { body: text.slice(open + 1), end: text.length };
}

const PROTOTYPE = /(?:^|[;{}\n])\s*((?:(?:static|extern|inline|virtual|explicit|const|unsigned|signed|long|short|struct)\s+)*[A-Za-z_][\w:<>]*[\s*&]+)?([A-Za-z_]\w*)\s*\(([^;{}()]*(?:\([^()]*\)[^;{}()]*)*)\)\s*(?:const\s*)?(?:override\s*)?(?:=\s*0\s*)?[;{]/g;
const IGNORED_NAMES = new Set(["if", "while", "for", "switch", "return", "sizeof", "defined", "__attribute__", "operator"]);

function prototypes(text) {
    const result = [];
    for (const m of text.matchAll(PROTOTYPE)) {
        const [, type = "", name, params] = m;
        if (IGNORED_NAMES.has(name) || name.startsWith("_")) continue;
        result.push({ name, signature: `${type.replace(/\s+/g, " ").trim()} ${name}(${params.replace(/\s+/g, " ").trim()})`.trim() });
    }
    return result;
}

/** Classes with their public methods (constructors included), and what is left outside them. */
function classes(text) {
    const found = [];
    let outside = "";
    let from = 0;
    const CLASS = /\b(class|struct)\s+([A-Za-z_]\w*)\s*(?::\s*(?:public|protected|private)?\s*([\w:<>]+))?[^;{]*\{/g;
    for (let m; (m = CLASS.exec(text)); ) {
        const [, kind, name, base] = m;
        const { body, end } = braceBody(text, CLASS.lastIndex - 1);
        outside += text.slice(from, m.index);
        from = end + 1;
        CLASS.lastIndex = end + 1;
        // Only the public parts (a struct starts public, a class private).
        let visible = "";
        let isPublic = kind === "struct";
        for (const part of body.split(/\b(public|protected|private)\s*:/)) {
            if (part === "public") isPublic = true;
            else if (part === "protected" || part === "private") isPublic = false;
            else if (isPublic) visible += part;
        }
        // Nested bodies (inline methods) hold no declarations we want.
        const flat = visible.replace(/\{[^{}]*\}/g, ";").replace(/\{[^{}]*\}/g, ";");
        found.push({ name, base: base ?? null, methods: prototypes(flat).filter((p) => p.name !== `~${name}`) });
    }
    outside += text.slice(from);
    return { found, outside };
}

function extract(file) {
    const text = clean(fs.readFileSync(file, "utf8"));
    const { found, outside } = classes(text);
    const constants = [];
    for (const m of outside.matchAll(/^\s*#define\s+([A-Z][A-Z0-9_]*)\s+(\S.*)$/gm)) {
        if (!/_[hH]$|^[A-Z]+_H_?$/.test(m[1])) constants.push({ name: m[1], value: m[2].trim() });
    }
    for (const m of outside.matchAll(/\b(?:static\s+)?(?:const|constexpr)\s+([\w]+)\s+([A-Z][A-Z0-9_]*)\s*=\s*([^;]+);/g)) {
        constants.push({ name: m[2], value: m[3].trim(), type: m[1] });
    }
    // Function-like macros in lower case (min, constrain, bitRead): the core's "functions" that are macros.
    const macros = [...outside.matchAll(/^\s*#define\s+([a-z]\w*)\(([^)]*)\)/gm)].map((m) => ({ name: m[1], signature: `${m[1]}(${m[2].replace(/\s+/g, " ").trim()})` }));
    const objects = [...outside.matchAll(/\bextern\s+([A-Za-z_]\w*)\s+([A-Za-z_]\w*)\s*;/g)].map((m) => ({ name: m[2], className: m[1] }));
    const withoutDefines = outside.replace(/^\s*#.*$/gm, "");
    return { classes: found, constants, objects, functions: [...prototypes(withoutDefines), ...macros] };
}

/** name → { kind, boards: { board → [signatures or values] }, base?, methods? } */
function catalog(boardKeys) {
    const symbols = new Map();
    const note = (name, kind, board, detail, extra = {}) => {
        if (!symbols.has(name)) symbols.set(name, { kind, boards: {}, ...extra });
        const entry = symbols.get(name);
        (entry.boards[board] ??= []);
        if (detail && !entry.boards[board].includes(detail)) entry.boards[board].push(detail);
        return entry;
    };
    for (const board of boardKeys) {
        const config = BOARDS[board];
        const files = [...config.core.map((file) => ["core", file]), ...Object.entries(config.libraries).flatMap(([lib, list]) => list.map((f) => [lib, path.join(config.root, f)]))];
        for (const [library, file] of files) {
            if (!fs.existsSync(file)) {
                console.error(`${board}: missing ${path.relative(hw, file)}`);
                continue;
            }
            const found = extract(file);
            found.functions.forEach((f) => note(f.name, "function", board, f.signature, { library }));
            found.constants.forEach((c) => note(c.name, "constant", board, c.type ? `${c.type} = ${c.value}` : c.value, { library }));
            found.objects.forEach((o) => note(o.name, "object", board, o.className, { library }));
            found.classes.forEach((c) => {
                const entry = note(c.name, "class", board, null, { library, base: c.base, methods: {} });
                c.methods.forEach((m) => {
                    (entry.methods[m.name] ??= {});
                    (entry.methods[m.name][board] ??= []);
                    if (!entry.methods[m.name][board].includes(m.signature)) entry.methods[m.name][board].push(m.signature);
                });
            });
        }
    }
    return symbols;
}

const args = process.argv.slice(2);
const json = args.includes("--json");
const boards = args.filter((a) => !a.startsWith("--"));
const keys = boards.length ? boards : Object.keys(BOARDS);
const unknown = keys.filter((k) => !BOARDS[k]);
if (unknown.length) {
    console.error(`unknown board: ${unknown.join(", ")} (known: ${Object.keys(BOARDS).join(", ")})`);
    process.exit(1);
}
const symbols = catalog(keys);
if (json) {
    console.log(JSON.stringify(Object.fromEntries(symbols), null, 2));
} else {
    const onBoards = (entry) => Object.keys(entry).length === keys.length ? "all" : Object.keys(entry).join(", ");
    for (const [name, entry] of [...symbols].sort(([a], [b]) => a.localeCompare(b))) {
        console.log(`${entry.kind.padEnd(8)} ${name}  [${entry.library}; ${onBoards(entry.boards)}]${entry.base ? ` : ${entry.base}` : ""}`);
        if (entry.kind === "function") new Set(Object.values(entry.boards).flat()).forEach((s) => console.log(`           ${s}`));
        for (const [method, perBoard] of Object.entries(entry.methods ?? {})) {
            console.log(`           .${method}  [${onBoards(perBoard)}]  ${[...new Set(Object.values(perBoard).flat())].join("  |  ")}`);
        }
    }
}
