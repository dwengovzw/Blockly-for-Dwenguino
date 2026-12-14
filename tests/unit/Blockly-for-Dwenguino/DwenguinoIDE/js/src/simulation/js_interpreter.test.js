import { describe, expect, test } from "@jest/globals";
import Interpreter from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/js_interpreter.js";

describe("the interpreter that runs the program", () => {
    test("runs a program step by step and calls the functions it was given", () => {
        const calls = [];
        const interpreter = new Interpreter("var i; for (i = 0; i < 3; i++) { record(i * 2); }", (it, globalObject) => {
            it.setProperty(globalObject, "record", it.createNativeFunction((value) => { calls.push(value); }));
        });
        let steps = 0;
        while (interpreter.step()) {
            steps++;
        }
        expect(calls).toEqual([0, 2, 4]);
        expect(steps).toBeGreaterThan(10);
    });

    test("has no access to the page", () => {
        const interpreter = new Interpreter("var found = typeof document + ' ' + typeof fetch + ' ' + typeof localStorage;");
        interpreter.run();
        expect(interpreter.getProperty(interpreter.getGlobalScope().object, "found")).toBe("undefined undefined undefined");
    });

    test("refuses code that is not ES5 with a SyntaxError", () => {
        expect(() => new Interpreter("let a = 1;")).toThrow(SyntaxError);
        expect(() => new Interpreter("DwenguinoSimulation.digitalWrite(, 1);")).toThrow(SyntaxError);
    });

    test("runs the regular expressions the text blocks write", () => {
        const interpreter = new Interpreter("var out = '  abc '.replace(/^[\\s\\xa0]+/, '') + '|' + 'a.b'.replace(new RegExp('\\\\.', 'g'), '-');");
        interpreter.run();
        expect(interpreter.getProperty(interpreter.getGlobalScope().object, "out")).toBe("abc |a-b");
    });
});
