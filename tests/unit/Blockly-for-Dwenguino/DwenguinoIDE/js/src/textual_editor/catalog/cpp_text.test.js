// The small C++ scans of IntelliSense (A9.5): declarations, `x.` before the cursor, the call the cursor
// is in, and signatures.
import { describe, expect, it } from "@jest/globals";
import {
    blankCommentsAndStrings, endsInCommentOrString, scanDeclarations, memberAccessBefore, callBefore, parseSignature, callSnippet,
} from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/catalog/cpp_text";

const CLASSES = ["Servo", "NewPing", "DCMotor", "String"];
const declared = (code) => Object.fromEntries(scanDeclarations(code, CLASSES));

describe("blankCommentsAndStrings", () => {
    it("blanks comments, strings and characters but keeps offsets, newlines and quotes", () => {
        const code = 'a; // Servo s;\n/* x.\n y */ b = "s.w"; c = \'.\';';
        const blank = blankCommentsAndStrings(code);
        expect(blank.length).toBe(code.length);
        expect(blank).not.toMatch(/Servo|x\.|s\.w/);
        expect(blank.split("\n").length).toBe(3);
        expect(blank).toContain('b = "   ";');
        expect(blank).toContain("c = ' ';");
    });

    it("knows an escaped quote does not end a string", () => {
        expect(endsInCommentOrString('Serial.print("say \\"hi')).toBe(true);
        expect(endsInCommentOrString('Serial.print("say \\"hi\\"");')).toBe(false);
    });

    it("tells whether the cursor is in a comment or a string", () => {
        expect(endsInCommentOrString("x = 1; // s.")).toBe(true);
        expect(endsInCommentOrString("x = 1; // s.\ny")).toBe(false);
        expect(endsInCommentOrString("/* s.")).toBe(true);
        expect(endsInCommentOrString("/* s. */ y")).toBe(false);
        expect(endsInCommentOrString('print("s.')).toBe(true);
        expect(endsInCommentOrString("c = '")).toBe(true);
    });
});

describe("scanDeclarations", () => {
    it("finds a simple declaration", () => {
        expect(declared("Servo s;")).toEqual({ s: "Servo" });
    });

    it("finds lists, constructor arguments, arrays and initialisers", () => {
        expect(declared("Servo left, right;")).toEqual({ left: "Servo", right: "Servo" });
        expect(declared("NewPing sonar(SONAR_1_TRIG, SONAR_1_ECHO, 200);")).toEqual({ sonar: "NewPing" });
        expect(declared("DCMotor motors[2];")).toEqual({ motors: "DCMotor" });
        expect(declared('String name = "Dwengo", other;')).toEqual({ name: "String", other: "String" });
        expect(declared("DCMotor a(MOTOR_1_0, MOTOR_1_1), b(MOTOR_2_0, MOTOR_2_1);")).toEqual({ a: "DCMotor", b: "DCMotor" });
    });

    it("finds declarations inside functions, and pointers and references", () => {
        expect(declared("void setup() {\n  Servo s;\n  s.attach(SERVO_1);\n}")).toEqual({ s: "Servo" });
        expect(declared("Servo *p = &s;")).toEqual({ p: "Servo" });
    });

    it("ignores parameters, comments, strings and other names that contain the class name", () => {
        expect(declared("void turn(Servo s) {}")).toEqual({});
        expect(declared("void turn(Servo s, int angle) {}")).toEqual({});
        expect(declared("// Servo s;\n/* NewPing p(1, 2, 3); */")).toEqual({});
        expect(declared('Serial.print("Servo s;");')).toEqual({});
        expect(declared("MyServo s; ServoX t; x.Servo y;")).toEqual({});
    });

    it("ignores unfinished code", () => {
        expect(declared("Servo s")).toEqual({});
    });
});

describe("memberAccessBefore", () => {
    it("finds the receiver and what is typed after the dot", () => {
        expect(memberAccessBefore("s.")).toEqual({ receiver: "s", prefix: "" });
        expect(memberAccessBefore("  s.wri")).toEqual({ receiver: "s", prefix: "wri" });
        expect(memberAccessBefore("p->att")).toEqual({ receiver: "p", prefix: "att" });
        expect(memberAccessBefore("motors[i + 1].set")).toEqual({ receiver: "motors", prefix: "set" });
    });

    it("finds nothing without a dot, in a comment or after a number or a string", () => {
        expect(memberAccessBefore("digitalWr")).toBeNull();
        expect(memberAccessBefore("// s.")).toBeNull();
        expect(memberAccessBefore("x = 3.")).toBeNull();
        expect(memberAccessBefore('"abc".')).toBeNull();
    });
});

describe("callBefore", () => {
    it("finds the function and the argument the cursor is at", () => {
        expect(callBefore("tone(")).toEqual({ name: "tone", receiver: null, declaredClass: null, argument: 0 });
        expect(callBefore("tone(BUZZER, ")).toMatchObject({ name: "tone", argument: 1 });
        expect(callBefore("tone(BUZZER, map(x, 0, 1023, 200, 2000), ")).toMatchObject({ name: "tone", argument: 2 });
        expect(callBefore("tone(BUZZER, map(x, 0, ")).toMatchObject({ name: "map", argument: 2 });
    });

    it("finds a method's receiver and a declaration's class", () => {
        expect(callBefore("s.attach(SERVO_1, ")).toEqual({ name: "attach", receiver: "s", declaredClass: null, argument: 1 });
        expect(callBefore("NewPing sonar(")).toEqual({ name: "sonar", receiver: null, declaredClass: "NewPing", argument: 0 });
    });

    it("does not count commas in strings or nested brackets", () => {
        expect(callBefore('Serial.print("a, b", ')).toMatchObject({ name: "print", argument: 1 });
        expect(callBefore("f(a[1, 2], ")).toMatchObject({ name: "f", argument: 1 });
    });

    it("finds nothing outside a call", () => {
        expect(callBefore("tone(BUZZER, 440);")).toBeNull();
        expect(callBefore("x = 1;\ny")).toBeNull();
        expect(callBefore("int a[")).toBeNull();
        expect(callBefore("void loop() {\n  ")).toBeNull();
    });
});

describe("parseSignature and callSnippet", () => {
    it("gives the name and each parameter with its position in the label", () => {
        const sig = "void tone(uint8_t pin, unsigned int frequency)";
        const parsed = parseSignature(sig);
        expect(parsed.name).toBe("tone");
        expect(parsed.parameters.map((p) => p.name)).toEqual(["pin", "frequency"]);
        for (const p of parsed.parameters) {
            expect(sig.slice(p.start, p.end)).toBe(p.label);
        }
    });

    it("reads function pointers, arrays and untyped macro parameters", () => {
        expect(parseSignature("void attachInterrupt(uint8_t interrupt, void (*function)(void), int mode)").parameters.map((p) => p.name))
            .toEqual(["interrupt", "function", "mode"]);
        expect(parseSignature("void createChar(uint8_t location, uint8_t charmap[])").parameters.map((p) => p.name)).toEqual(["location", "charmap"]);
        expect(parseSignature("bitRead(value, bit)").parameters.map((p) => p.name)).toEqual(["value", "bit"]);
        expect(parseSignature("unsigned long millis()").parameters).toEqual([]);
        expect(parseSignature("void f(void)").parameters).toEqual([]);
    });

    it("makes a snippet with a placeholder per parameter", () => {
        expect(callSnippet("void digitalWrite(uint8_t pin, uint8_t value)")).toBe("digitalWrite(${1:pin}, ${2:value})");
        expect(callSnippet("unsigned long millis()")).toBe("millis()");
    });
});
