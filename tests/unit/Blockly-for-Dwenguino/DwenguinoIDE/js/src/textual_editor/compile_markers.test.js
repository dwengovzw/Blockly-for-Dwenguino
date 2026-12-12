// Compile errors in the editor (A9.6): from the compiler's output to squiggles on the right lines, for the
// three boards, and the line numbers in the Output as buttons to them.
import { describe, expect, it, jest } from "@jest/globals";
import { compileMarkers, markerRange } from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/compile_markers.ts";
import { renderCompileErrors } from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/compile_errors/render_compile_errors.ts";
import { PROGRAM, TRACES } from "./compile_traces.js";

const TEXTS = { line: "Line %1", fixFirst: "Start with the first error.", notDeclared: "%1 is not known here." };
const translate = (key) => TEXTS[key] ?? `[${key}]`;

/** The text a marker is under. */
function marked(code, marker) {
    return code.split("\n")[marker.startLineNumber - 1].slice(marker.startColumn - 1, marker.endColumn - 1);
}

describe("compileMarkers", () => {
    it.each(Object.keys(TRACES))("marks the right lines and words on the %s", (board) => {
        const markers = compileMarkers(TRACES[board], PROGRAM, translate);
        expect(markers.map((m) => [m.startLineNumber, marked(PROGRAM, m)])).toEqual([
            [8, "atach"],
            [10, "digitalWrite"],
            [14, "undefinedThing"],
        ]);
        expect(markers.every((m) => m.endLineNumber === m.startLineNumber)).toBe(true);
    });

    it("explains each error, with the compiler's words on the next line", () => {
        const markers = compileMarkers(TRACES.dwenguino_v3, PROGRAM, translate);
        expect(markers[2].message).toBe("undefinedThing is not known here.\n'undefinedThing' was not declared in this scope");
        // An error the rules don't know: only the compiler's words.
        expect(markers[0].message).toBe("'class Servo' has no member named 'atach'; did you mean 'attach'?");
    });

    it("leaves out warnings, errors in other files and errors without a line", () => {
        const trace = [
            "sketch.cpp:9:7: warning: unused variable 'x' [-Wunused-variable]",
            "In file included from sketch.cpp:2:0:",
            "Servo.h:3:1: error: 'x' was not declared in this scope",
            "sketch.cpp:(.text+0x1c): undefined reference to `missing()'",
        ].join("\n");
        expect(compileMarkers(trace, PROGRAM, translate)).toEqual([]);
    });

    it("keeps a line past the end of the program on its last line", () => {
        const [marker] = compileMarkers("sketch.cpp:40:1: error: expected '}' at end of input", "void loop() {\n  x();", translate);
        expect(marker.startLineNumber).toBe(2);
    });

    it("gives no markers for output without errors", () => {
        expect(compileMarkers("", PROGRAM, translate)).toEqual([]);
        expect(compileMarkers(undefined, PROGRAM, translate)).toEqual([]);
    });
});

describe("markerRange", () => {
    it("marks the word at the column, also from its middle", () => {
        expect(markerRange("  s.atach(SERVO_1);", 5)).toEqual({ startColumn: 5, endColumn: 10 });
        expect(markerRange("  s.atach(SERVO_1);", 7)).toEqual({ startColumn: 5, endColumn: 10 });
    });

    it("marks the name before the brackets the older gcc points at", () => {
        expect(markerRange("  undefinedThing();", 18)).toEqual({ startColumn: 3, endColumn: 17 });
        expect(markerRange("  undefinedThing();", 17)).toEqual({ startColumn: 3, endColumn: 17 });
    });

    it("marks one character that is no word, such as a brace", () => {
        expect(markerRange("}", 1)).toEqual({ startColumn: 1, endColumn: 2 });
        expect(markerRange("  x = ;", 7)).toEqual({ startColumn: 7, endColumn: 8 });
    });

    it("marks the line's text without a column, and the last character past its end", () => {
        expect(markerRange("  int x = 3   ", null)).toEqual({ startColumn: 3, endColumn: 12 });
        expect(markerRange("  int x = 3", 40)).toEqual({ startColumn: 11, endColumn: 12 });
        expect(markerRange("", 5)).toEqual({ startColumn: 1, endColumn: 2 });
    });
});

describe("renderCompileErrors with onLine", () => {
    const trace = [
        "sketch.cpp:14:18: error: 'undefinedThing' was not declared in this scope",
        "Servo.h:3:1: error: 'x' was not declared in this scope",
    ].join("\n");

    it("makes the line of an error in the program a button that calls onLine", () => {
        const onLine = jest.fn();
        const list = renderCompileErrors(trace, translate, onLine);
        const buttons = list.querySelectorAll("button.compile-errors__goto");
        expect([...buttons].map((b) => b.textContent)).toEqual(["Line 14"]);
        expect(buttons[0].type).toBe("button");
        buttons[0].click();
        expect(onLine).toHaveBeenCalledWith(14, 18);
        // The header's error keeps a plain line number.
        expect([...list.querySelectorAll("span.compile-errors__line")].map((s) => s.textContent)).toEqual(["Line 3"]);
    });

    it("has no buttons without onLine (the dialog in block mode)", () => {
        expect(renderCompileErrors(trace, translate).querySelector("button")).toBeNull();
    });
});
