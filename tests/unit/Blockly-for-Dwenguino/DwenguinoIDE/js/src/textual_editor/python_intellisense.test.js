// The code view's help for Python (A18.6), with the description of the package that the editor serves.
import { describe, expect, test } from "@jest/globals";
import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { readPythonApi } from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/python/python_api.ts";
import { inCommentOrString, pythonCompletions, pythonHover, pythonSignature, typeOf } from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/python/python_intellisense.ts";
import { defaultFileName, languageOfFile } from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/file_language.ts";
import PythonCodeSamples from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/python_code_samples.ts";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../../../..");
const api = readPythonApi(JSON.parse(fs.readFileSync(path.join(REPO, "Blockly-for-Dwenguino/DwenguinoIDE/firmware/dwenguino_v3_micropython/dwenguino_api.json"), "utf8")));
const labels = (items) => items.map((item) => item.label);
const complete = (before, code = before) => pythonCompletions(before, code, api);

describe("a file's language", () => {
    test("is Python when its name ends in .py, C++ otherwise", () => {
        expect(["program.py", "Blink.PY", "blocks (2).py"].map(languageOfFile)).toEqual(["python", "python", "python"]);
        expect(["program.cpp", "sketch.ino", "New tab", "py", "a.py.txt"].map(languageOfFile)).toEqual(["cpp", "cpp", "cpp", "cpp", "cpp"]);
        expect([defaultFileName("python"), defaultFileName("cpp"), defaultFileName("python", true)]).toEqual(["program.py", "program.cpp", "blocks.py"]);
    });
});

describe("the description of the package", () => {
    test("is read", () => {
        expect(api.objects.map((o) => o.name)).toEqual(expect.arrayContaining(["lcd", "leds", "button", "motor1"]));
        expect(api.classes.find((c) => c.name === "Lcd").methods.map((m) => m.name)).toContain("print");
        expect(api.constants).toEqual(expect.arrayContaining(["HIGH", "LED13", "A0"]));
    });

    test("something else is no description; an entry it does not understand is left out", () => {
        expect(readPythonApi(null)).toBeNull();
        expect(readPythonApi({ classes: "x" })).toBeNull();
        const some = readPythonApi({ functions: [{ name: "ok", parameters: [{ name: "pin" }, { name: "<b>" }], doc: 3 }, { name: "no params" }] });
        expect(some.functions).toEqual([{ name: "ok", doc: "", parameters: [{ name: "pin" }] }]);
    });
});

describe("the type of a name", () => {
    test("the package's objects and what they hold", () => {
        expect(typeOf("lcd", "", api)).toBe("Lcd");
        expect(typeOf("leds[0]", "", api)).toBe("Led");
        expect(typeOf("leds[n + 1]", "", api)).toBe("Led");
        expect(typeOf("button.north", "", api)).toBe("Button");
        expect(typeOf("button.up", "", api)).toBeNull();
    });

    test("a variable the program makes from a class of the package", () => {
        const code = "eyes = LedMatrix()\nnear = Sonar(D11, D12)\nnear = 5\nx = other()\n";
        expect(typeOf("eyes", code, api)).toBe("LedMatrix");
        expect(typeOf("near", code, api)).toBe("Sonar");
        expect(typeOf("x", code, api)).toBeNull();
    });
});

describe("suggestions", () => {
    test("after a dot: the methods of the object, and what it holds", () => {
        expect(labels(complete("lcd."))).toEqual(["clear", "move_to", "print", "backlight"]);
        expect(labels(complete("    leds[2].to"))).toEqual(expect.arrayContaining(["on", "off", "toggle"]));
        expect(labels(complete("if button."))).toEqual(["north", "east", "south", "west", "center"]);
        expect(labels(complete("button.north."))).toEqual(["is_pressed", "wait"]);
        expect(labels(complete("near.", "near = Sonar(D11, D12)\nnear."))).toEqual(["distance"]);
        expect(labels(complete("time.sl"))).toEqual(["sleep", "sleep_ms", "ticks_ms"]);
        expect(complete("unknown.")).toEqual([]);
    });

    test("a method says how it is called and what it does", () => {
        const print = complete("lcd.").find((item) => item.label === "print");
        expect(print.detail).toBe("print(text, row=None, column=None)");
        expect(print.documentation).toMatch(/display/);
        expect(print.insertText).toBe("print($0)");
        expect(complete("lcd.").find((item) => item.label === "clear").insertText).toBe("clear()");
    });

    test("elsewhere: the objects, functions, classes to make, pins, words of Python and whole lines", () => {
        const all = labels(complete("le"));
        expect(all).toEqual(expect.arrayContaining(["lcd", "leds", "digital_write", "Sonar", "LED13", "HIGH", "time", "while", "while True", "from dwenguino import *"]));
        expect(all).not.toContain("Lcd"); // a class a program does not make itself
    });

    test("none in a comment or a text", () => {
        expect(complete("# lcd.")).toBeNull();
        expect(complete('lcd.print("lcd.')).toBeNull();
        expect(inCommentOrString('print("a # b") ')).toBe(false);
        expect(inCommentOrString("x = 'it\\'s' # no")).toBe(true);
    });
});

describe("the explanation of a call", () => {
    test("a method, with the parameter that is being typed", () => {
        expect(pythonSignature("lcd.print(", "", api)).toMatchObject({ label: "Lcd.print(text, row=None, column=None)", activeParameter: 0 });
        const second = pythonSignature('lcd.print("Hi, there", ', "", api);
        expect(second.activeParameter).toBe(1);
        expect(second.label.slice(second.parameters[1].start, second.parameters[1].end)).toBe("row=None");
        expect(pythonSignature("lcd.print(str(max(1, 2)), 0, ", "", api).activeParameter).toBe(2);
    });

    test("a function, a class and a module's function; the innermost call counts", () => {
        expect(pythonSignature("digital_write(D5, ", "", api)).toMatchObject({ label: "digital_write(pin, value)", activeParameter: 1 });
        expect(pythonSignature("near = Sonar(", "", api).label).toMatch(/^Sonar\(trigger/);
        expect(pythonSignature("time.sleep(", "", api).label).toBe("time.sleep(seconds)");
        expect(pythonSignature("lcd.print(analog_read(", "", api).label).toBe("analog_read(pin)");
    });

    test("none outside a call or for a call it does not know", () => {
        expect(pythonSignature("lcd.clear()\nx = ", "", api)).toBeNull();
        expect(pythonSignature("mine(", "", api)).toBeNull();
        expect(pythonSignature("lcd.clear()\n", "", api)).toBeNull();
    });
});

describe("a hover", () => {
    test("says what a method, a function, an object and a variable of the program are", () => {
        expect(pythonHover("button.north.is_pressed", "", api)).toMatchObject({ code: "Button.is_pressed()" });
        expect(pythonHover("x = analog_read", "", api).documentation).toMatch(/4095/);
        expect(pythonHover("leds", "", api).code).toBe("leds: Leds");
        expect(pythonHover("button.north", "", api).code).toBe("north: Button");
        expect(pythonHover("near", "near = Sonar(D11, D12)\n", api).code).toBe("near: Sonar");
        expect(pythonHover("mine", "", api)).toBeNull();
    });
});

describe("the examples", () => {
    test("are Python that Python accepts, and call only what the package has", () => {
        const names = Object.keys(PythonCodeSamples);
        expect(names.length).toBeGreaterThanOrEqual(8);
        const known = new Set([...api.objects.map((o) => o.name), ...api.functions.map((f) => f.name), ...api.constructible, ...api.constants,
            ...api.classes.flatMap((c) => [...c.methods.map((m) => m.name), ...c.attributes.map((a) => a.name)])]);
        for (const name of names) {
            const code = PythonCodeSamples[name];
            expect(code).toMatch(/^# .+\nfrom dwenguino import \*\n/);
            // every name before "(" is the package's, Python's or the modules' own
            const calls = [...code.replace(/#.*$/gm, "").matchAll(/([A-Za-z_]\w*)\s*\(/g)].map((m) => m[1]);
            expect(calls.filter((call) => !known.has(call) && !["range", "sleep", "print", "str"].includes(call))).toEqual([]);
        }
        const run = spawnSync("python3", ["-c", "import json,sys\nfor n,c in json.load(sys.stdin).items(): compile(c,n,'exec')"], { input: JSON.stringify(PythonCodeSamples), encoding: "utf8" });
        if (!run.error) {
            expect(run.stderr).toBe("");
        }
    });
});
