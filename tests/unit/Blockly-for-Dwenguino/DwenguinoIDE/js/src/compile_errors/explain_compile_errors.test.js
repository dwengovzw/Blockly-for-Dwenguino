import { explainCompileErrors, fillMessage, isSketchFile } from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/compile_errors/explain_compile_errors.ts";

// Messages as the bundled avr-g++ (and newer gcc versions) print them.
const CASES = [
    ["sketch.cpp:3:2: error: expected ',' or ';' before 'x'", "missingSemicolon", [], 3],
    ["sketch.ino:3:2: error: expected ';' before 'x'", "missingSemicolon", [], 3],
    ["sketch.cpp:2:2: error: 'y' was not declared in this scope", "notDeclared", ["y"], 2],
    ["sketch.ino:2:2: error: 'y' was not declared in this scope; did you mean 'x'?", "notDeclared", ["y"], 2],
    ["sketch.cpp:5:13: error: expected '}' at end of input", "missingCloseBrace", [], 5],
    ["sketch.cpp:3:1: error: expected declaration before '}' token", "extraCloseBrace", [], 3],
    ["sketch.cpp:2:11: error: a function-definition is not allowed here before '{' token", "functionInFunction", [], 2],
    ["sketch.cpp:2:16: error: expected ')' before ';' token", "missingParenthesis", [], 2],
    ["sketch.cpp:3:6: error: redeclaration of 'int a'", "declaredTwice", ["a"], 3],
    ["sketch.cpp:4:6: error: redefinition of 'void f()'", "declaredTwice", ["f"], 4],
    ["sketch.cpp:2:10: error: invalid conversion from 'const char*' to 'int' [-fpermissive]", "wrongType", ["const char*", "int"], 2],
    ["sketch.cpp:3:8: error: too many arguments to function 'void f(int)'", "tooManyArguments", ["f"], 3],
    ["sketch.cpp:3:5: error: too few arguments to function 'void f(int, int)'", "tooFewArguments", ["f"], 3],
    ["sketch.cpp:1:10: error: return-statement with no value, in function returning 'int' [-fpermissive]", "returnWithoutValue", [], 1],
    ["sketch.cpp:1:18: error: return-statement with a value, in function returning 'void' [-fpermissive]", "returnValueFromVoid", [], 1],
    ["sketch.cpp:2:9: error: expected primary-expression before ';' token", "missingValue", [";"], 2],
    ["sketch.cpp:2:2: error: missing terminating \" character", "unclosedText", ["\""], 2],
    ["sketch.cpp:1:25: fatal error: bestaatniet.h: No such file or directory", "missingFile", ["bestaatniet.h"], 1],
    // The gripper blocks compiled for a Dwenguino: the library is the Halberd's.
    ["sketch.cpp:3:10: fatal error: HalberdGripper.h: No such file or directory", "halberdLibrary", ["HalberdGripper"], 3],
    ["sketch.cpp:2:2: error: 'else' without a previous 'if'", "elseWithoutIf", [], 2],
    ["sketch.cpp:2:4: error: lvalue required as left operand of assignment", "notAssignable", [], 2],
    ["sketch.cpp:2:2: error: 'Int' does not name a type", "notAType", ["Int"], 2],
    ["sketch.cpp:4:3: error: stray '\\342' in program", "strayCharacter", ["\\342"], 4],
    ["sketch.cpp:3:3: error: break statement not within loop or switch", "breakOutsideLoop", [], 3],
    ["main.cpp:(.text.startup.main+0x8): undefined reference to `setup'", "undefinedFunction", ["setup"], null],
];

describe("explainCompileErrors", () => {
    test.each(CASES)("%s", (trace, key, params, line) => {
        const [explanation] = explainCompileErrors(trace);
        expect(explanation).toMatchObject({ key, params, line });
    });

    test("strips server paths and keeps the column", () => {
        const [e] = explainCompileErrors("/compile/work/sketch-1/sketch.cpp:7:12: error: 'x' was not declared in this scope");
        expect(e).toEqual({ key: "notDeclared", params: ["x"], file: "sketch.cpp", line: 7, column: 12, raw: "'x' was not declared in this scope" });
    });

    test("skips notes, warnings and other output; keeps errors in order", () => {
        const trace = [
            "sketch.cpp: In function 'void setup()':",
            "sketch.cpp:3:6: error: redeclaration of 'int a'",
            "sketch.cpp:2:6: note: 'int a' previously declared here",
            "sketch.cpp:9:1: warning: unused variable 'b' [-Wunused-variable]",
            "sketch.cpp:5:13: error: expected '}' at end of input",
            "make: *** [sketch.o] Error 1",
        ].join("\n");
        expect(explainCompileErrors(trace).map((e) => [e.key, e.line])).toEqual([["declaredTwice", 3], ["missingCloseBrace", 5]]);
    });

    test("lists the same explanation for the same line once", () => {
        const trace = "sketch.cpp:3:1: error: expected ',' or ';' before '}' token\nsketch.cpp:3:1: error: expected ';' before '}' token";
        expect(explainCompileErrors(trace)).toHaveLength(1);
    });

    test("an unknown error keeps the compiler message", () => {
        expect(explainCompileErrors("sketch.cpp:4:2: error: something new")).toEqual([
            { key: "unknown", params: [], file: "sketch.cpp", line: 4, column: 2, raw: "something new" },
        ]);
    });

    test("names the file, so errors in a library's header can be told from errors in the program", () => {
        const trace = [
            "sketch-dwenguinov31.ino:8:5: error: 'class Servo' has no member named 'atach'; did you mean 'attach'?",
            "Servo.h:30:3: error: 'x' was not declared in this scope",
            "sketch.cpp:30:3: error: 'x' was not declared in this scope",
            "sketch.cpp:(.text+0x1c): undefined reference to `missing()'",
        ].join("\n");
        const errors = explainCompileErrors(trace);
        expect(errors.map((e) => [e.file, e.line])).toEqual([["sketch-dwenguinov31.ino", 8], ["Servo.h", 30], ["sketch.cpp", 30], [null, null]]);
        expect(errors.map((e) => isSketchFile(e.file))).toEqual([true, false, true, false]);
        expect(isSketchFile("sketch-halberd2.ino")).toBe(true);
        expect(isSketchFile("mysketch.cpp")).toBe(false);
    });

    test("works on Windows paths and on empty output", () => {
        expect(explainCompileErrors("C:\\tmp\\sketch.cpp:3:2: error: 'y' was not declared in this scope")[0].line).toBe(3);
        expect(explainCompileErrors("")).toEqual([]);
        expect(explainCompileErrors(undefined)).toEqual([]);
    });
});

describe("fillMessage", () => {
    test("fills numbered placeholders and leaves missing ones", () => {
        expect(fillMessage("%2 to %1 (%3)", ["int", "text"])).toBe("text to int (%3)");
    });
});
