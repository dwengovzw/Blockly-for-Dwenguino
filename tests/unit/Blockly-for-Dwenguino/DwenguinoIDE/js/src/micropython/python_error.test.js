// The error a MicroPython program stopped with (A18.4). The texts are a real board's.
import { describe, expect, test } from "@jest/globals";
import { readPythonError } from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/micropython/python_error.ts";

describe("the error in a program's output", () => {
    test("an error with its line", () => {
        expect(readPythonError("1\r\nTraceback (most recent call last):\r\n  File \"main.py\", line 4, in <module>\r\nNameError: name 'nothing' isn't defined\r\n"))
            .toEqual({ type: "NameError", message: "name 'nothing' isn't defined", line: 4 });
    });

    test("a syntax error", () => {
        expect(readPythonError("Traceback (most recent call last):\r\n  File \"main.py\", line 2\r\nSyntaxError: invalid syntax\r\n"))
            .toEqual({ type: "SyntaxError", message: "invalid syntax", line: 2 });
    });

    test("the line is the program's own, not the module's the error is in", () => {
        const output = "Traceback (most recent call last):\r\n  File \"main.py\", line 7, in <module>\r\n  File \"main.py\", line 3, in blink\r\n  File \"dwenguino/board.py\", line 40, in on\r\nValueError: no such LED\r\n";
        expect(readPythonError(output)).toEqual({ type: "ValueError", message: "no such LED", line: 3 });
    });

    test("an error without a message or a line of the program", () => {
        expect(readPythonError("Traceback (most recent call last):\r\n  File \"boot.py\", line 1, in <module>\r\nKeyboardInterrupt: \r\n"))
            .toEqual({ type: "KeyboardInterrupt", message: "", line: null });
        expect(readPythonError("Traceback (most recent call last):\nMemoryError\n")).toEqual({ type: "MemoryError", message: "", line: null });
    });

    test("the last error counts; no error is none", () => {
        const first = "Traceback (most recent call last):\n  File \"main.py\", line 1, in <module>\nValueError: a\n";
        expect(readPythonError(first + "more\n" + first.replace("line 1", "line 9").replace("a\n", "b\n"))).toEqual({ type: "ValueError", message: "b", line: 9 });
        expect(readPythonError("all is well\r\n")).toBeNull();
        expect(readPythonError("Traceback (most recent call last):\r\n  File \"main.py\", li")).toBeNull();
    });
});
