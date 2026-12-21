// The board list (shared/types/boards.ts): a board, its language, and whose pins it has (A18.3).
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { describe, expect, test } from "@jest/globals";
import * as source from "../../../../shared/types/boards.ts";
import * as copy from "../../../../shared/types/boards.js";
import { BOARD_PINS, pinsOf } from "../../../../shared/types/board_pins.ts";

const { BOARDS, hardwareOf, isBoardKey, isBoardOffered, languageOf } = source;
const here = path.dirname(fileURLToPath(import.meta.url));
const ideFolder = path.join(here, "../../../../Blockly-for-Dwenguino/DwenguinoIDE");

describe("the board list", () => {
    test("boards.js, which the IDE bundle reads, says what boards.ts says", () => {
        expect(copy.BOARDS).toEqual(source.BOARDS);
        for (const key of [...Object.keys(BOARDS), "toaster"]) {
            expect(copy.hardwareOf(key)).toBe(source.hardwareOf(key));
            expect(copy.languageOf(key)).toBe(source.languageOf(key));
            for (const extra of [[], [key]]) {
                expect(copy.isBoardOffered(key, extra)).toBe(source.isBoardOffered(key, extra));
            }
        }
    });

    test("every board has its key, a name and a language", () => {
        for (const [key, board] of Object.entries(BOARDS)) {
            expect(board.key).toBe(key);
            expect(board.label).not.toBe("");
            expect(["cpp", "micropython"]).toContain(board.language);
        }
    });

    test("a C++ board is compiled by the server; a MicroPython board has a firmware and nothing to compile", () => {
        for (const board of Object.values(BOARDS)) {
            if (board.language === "cpp") {
                expect(board.compilationRoute).toMatch(/^\/utilities\/get\w+Binary$/);
                expect(board.fileExtension).toMatch(/^\.\w+$/);
                expect(board.firmware).toBeUndefined();
            } else {
                expect(board.compilationRoute).toBeUndefined();
                expect(board.firmware).toMatch(/^firmware\/\w+$/);
                expect(board.uf2Drive).toBeTruthy();
            }
        }
    });

    test("the Dwenguino V3 with Python is a Dwenguino V3: the same pins, parts and drive", () => {
        expect(hardwareOf("dwenguino_v3_python")).toBe("dwenguino_v3");
        expect(languageOf("dwenguino_v3_python")).toBe("micropython");
        expect(pinsOf("dwenguino_v3_python")).toBe(BOARD_PINS.dwenguino_v3);
        expect(BOARDS.dwenguino_v3_python.uf2Drive).toBe(BOARDS.dwenguino_v3.uf2Drive);
    });

    test("every other board is its own hardware, with a pin table", () => {
        for (const key of ["dwenguino", "dwenguino_v3", "halberd"]) {
            expect(hardwareOf(key)).toBe(key);
            expect(languageOf(key)).toBe("cpp");
            expect(pinsOf(key).key).toBe(key);
        }
        expect(Object.keys(BOARD_PINS).sort()).toEqual(["dwenguino", "dwenguino_v3", "halberd"]);
    });

    test("the hardware a board names is a board of its own", () => {
        for (const board of Object.values(BOARDS)) {
            if (board.hardware) {
                expect(isBoardKey(board.hardware)).toBe(true);
                expect(BOARDS[board.hardware].hardware).toBeUndefined();
            }
        }
    });

    test("every board is offered (A18.7); a hidden one would be only on a site that names it", () => {
        for (const key of ["dwenguino", "dwenguino_v3", "dwenguino_v3_python", "halberd"]) {
            expect(BOARDS[key].hidden).toBeUndefined();
            expect(isBoardOffered(key)).toBe(true);
        }
        BOARDS.halberd.hidden = true;
        try {
            expect(isBoardOffered("halberd")).toBe(false);
            expect(isBoardOffered("halberd", ["conveyor"])).toBe(false);
            expect(isBoardOffered("halberd", ["halberd"])).toBe(true);
        } finally {
            delete BOARDS.halberd.hidden;
        }
        expect(isBoardOffered("toaster", ["toaster"])).toBe(false);
    });

    test("a board's firmware folder holds the firmware its firmware.json names, and the module's description", () => {
        for (const board of Object.values(BOARDS)) {
            if (!board.firmware) {
                continue;
            }
            const folder = path.join(ideFolder, board.firmware);
            const firmware = JSON.parse(fs.readFileSync(path.join(folder, "firmware.json"), "utf8"));
            expect(firmware.version).toMatch(/^\d+\.\d+\.\d+$/);
            expect(fs.statSync(path.join(folder, firmware.file)).size).toBe(firmware.bytes);
            expect(fs.readdirSync(folder).filter((name) => name.endsWith(".uf2"))).toEqual([firmware.file]);
            const api = JSON.parse(fs.readFileSync(path.join(folder, "dwenguino_api.json"), "utf8"));
            expect(api.objects.map((part) => part.name)).toContain("lcd");
        }
    });
});
