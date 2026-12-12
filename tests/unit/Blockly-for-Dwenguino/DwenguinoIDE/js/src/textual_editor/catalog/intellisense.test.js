// IntelliSense from the board catalog (A9.5), with the real pin tables (DwenguinoPins) and the real
// English texts: what is suggested, which signature is shown and what a hover says, per board.
import { describe, expect, it, beforeAll, beforeEach } from "@jest/globals";
import { loadBlockly } from "../../../../../blockly/load_blockly.js";

const SRC = "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/catalog";
let completions, signatureHelp, hover, methodsOf, CATALOG, catalogFor, currentContext, boardPins, CODE_MESSAGES;

beforeAll(async () => {
    await loadBlockly();
    ({ completions, signatureHelp, hover, methodsOf } = await import(`${SRC}/intellisense`));
    ({ CATALOG, catalogFor } = await import(`${SRC}/catalog`));
    ({ currentContext, boardPins } = await import(`${SRC}/board_context`));
    ({ CODE_MESSAGES } = await import("../../../../../../../../Blockly-for-Dwenguino/dashboards/js/src/localization/ide_code_messages"));
});

beforeEach(() => DwenguinoPins.setBoard("dwenguino"));

/** The labels suggested at the end of `code` on the board. */
function labelsAt(code, board = "dwenguino") {
    DwenguinoPins.setBoard(board);
    const items = completions(code, code, currentContext());
    return items && items.map((i) => i.label);
}

describe("member completion", () => {
    it("after `Servo s;`, `s.` lists only Servo's methods", () => {
        const code = "#include <Servo.h>\nServo s;\nvoid setup() {\n  s.";
        const servo = CATALOG.classes.find((c) => c.name === "Servo").methods.map((m) => m.name);
        expect(labelsAt(code).sort()).toEqual([...servo].sort());
        expect(labelsAt(code)).not.toContain("print");
        expect(labelsAt(code)).not.toContain("digitalWrite");
    });

    it("lists the methods of the variable's class wherever it is declared", () => {
        expect(labelsAt("NewPing sonar(SONAR_1_TRIG, SONAR_1_ECHO, 200);\nint d = sonar.p")).toContain("ping_cm");
        expect(labelsAt("DCMotor motors[2];\nmotors[0].")).toEqual(["init", "setSpeed"]);
    });

    it("includes the methods of base classes, without duplicates", () => {
        const serial = labelsAt("Serial.");
        expect(serial).toEqual(expect.arrayContaining(["begin", "available", "read", "parseInt", "print", "println"]));
        expect(new Set(serial).size).toBe(serial.length);
        expect(labelsAt("dwenguinoLCD.")).toEqual(expect.arrayContaining(["clear", "setCursor", "print", "println"]));
        expect(labelsAt("dwenguinoLCD.")).not.toContain("available");
    });

    it("suggests nothing after the dot of an unknown variable", () => {
        expect(labelsAt("int x;\nx.")).toEqual([]);
    });

    it("leaves out methods the board lacks", () => {
        expect(labelsAt("EEPROM.", "dwenguino")).not.toContain("commit");
        expect(labelsAt("EEPROM.", "dwenguino_v3")).toEqual(expect.arrayContaining(["begin", "commit"]));
    });
});

describe("global completion", () => {
    it("suggests the board's pins, such as SW_N, and constants such as LEDS", () => {
        const labels = labelsAt("void loop() {\n  if (digitalRead(");
        expect(labels).toEqual(expect.arrayContaining(["SW_N", "SW_C", "BUZZER", "LED13", "LEDS", "PRESSED", "HIGH"]));
    });

    it("gives the C++ names of pins", () => {
        expect(labelsAt("x")).toContain("PIN_SPI_MOSI");
        expect(labelsAt("x")).not.toContain("MATRIX_1_D");
    });

    it("follows the board: pins, constants, functions, classes and objects", () => {
        expect(labelsAt("x", "dwenguino")).toContain("D23");
        expect(labelsAt("x", "halberd")).not.toContain("D23");
        expect(labelsAt("x", "halberd")).not.toContain("LEDS");
        expect(labelsAt("x", "dwenguino_v3")).toContain("analogReadMilliVolts");
        expect(labelsAt("x", "dwenguino")).not.toContain("analogReadMilliVolts");
        expect(labelsAt("x", "dwenguino_v3")).not.toContain("NewPing");
        expect(labelsAt("x", "halberd")).toContain("HalberdGripper");
        expect(labelsAt("x", "dwenguino")).not.toContain("HalberdGripper");
    });

    it("suggests V3-only libraries only for the V3", () => {
        expect(labelsAt("x", "dwenguino_v3")).toContain("WiFi");
        expect(labelsAt("x", "dwenguino")).not.toContain("WiFi");
        expect(labelsAt("x", "halberd")).not.toContain("WiFi");
        expect(labelsAt("#include <", "dwenguino_v3")).toContain("WiFi.h");
        expect(labelsAt("#include <", "dwenguino")).not.toContain("WiFi.h");
    });

    it("suggests visible classes, objects, keywords and snippets, but not the internal classes", () => {
        const labels = labelsAt("x");
        expect(labels).toEqual(expect.arrayContaining(["Servo", "DCMotor", "String", "Serial", "dwenguinoLCD", "while", "setup / loop", "initDwenguino"]));
        expect(labels).not.toContain("HardwareSerial");
        expect(labels).not.toContain("BufferedLCD");
    });

    it("suggests headers after #include", () => {
        expect(labelsAt("#include <")).toEqual(expect.arrayContaining(["Dwenguino.h", "Servo.h", "NewPing.h", "Wire.h"]));
        expect(labelsAt('#include "Ser')).toContain("Servo.h");
    });

    it("suggests nothing in comments and strings", () => {
        expect(labelsAt("// s")).toBeNull();
        expect(labelsAt("/* Serial.")).toBeNull();
        expect(labelsAt('Serial.print("Ser')).toBeNull();
    });

    it("inserts a call with a placeholder per parameter, and describes it", () => {
        DwenguinoPins.setBoard("dwenguino");
        const items = completions("digitalW", "digitalW", currentContext());
        const item = items.find((i) => i.label === "digitalWrite");
        expect(item).toMatchObject({ kind: "function", snippet: true, insertText: "digitalWrite(${1:pin}, ${2:value})" });
        expect(item.detail).toBe("void digitalWrite(uint8_t pin, uint8_t value)");
        expect(item.documentation).toBe("Turns a digital pin on (HIGH) or off (LOW).");
        expect(items.find((i) => i.label === "tone").detail).toMatch(/\(\+1\)$/);
        expect(items.find((i) => i.label === "SW_N")).toMatchObject({ kind: "pin", detail: "Pin: digital in/out, servo, tone" });
    });
});

describe("signature help", () => {
    const help = (code, board = "dwenguino") => {
        DwenguinoPins.setBoard(board);
        return signatureHelp(code, code, currentContext());
    };

    it("shows a function's overloads and the parameter the cursor is at", () => {
        const result = help("tone(BUZZER, 440, ");
        expect(result.signatures.map((s) => s.label)).toEqual([
            "void tone(uint8_t pin, unsigned int frequency)",
            "void tone(uint8_t pin, unsigned int frequency, unsigned long duration)",
        ]);
        expect(result.activeParameter).toBe(2);
        expect(result.activeSignature).toBe(1);
        const { label, parameters } = result.signatures[1];
        expect(label.slice(parameters[2].start, parameters[2].end)).toBe("unsigned long duration");
        expect(result.signatures[0].documentation).toMatch(/^Plays a tone/);
    });

    it("shows the method of the receiver's class", () => {
        expect(help("Servo s;\ns.write(").signatures[0].label).toBe("void write(int angle)");
        expect(help("Serial.write(").signatures[0].label).toBe("size_t write(uint8_t byte)");
        expect(help("Serial.println(").signatures).toHaveLength(3);
    });

    it("shows constructors for a declaration", () => {
        expect(help("NewPing sonar(SONAR_1_TRIG, ").signatures[0].label).toMatch(/^NewPing\(/);
        expect(help("NewPing sonar(SONAR_1_TRIG, ").activeParameter).toBe(1);
        expect(help("DCMotor m(").signatures[0].label).toBe("DCMotor(uint8_t pwmPin, uint8_t directionPin)");
    });

    it("shows nothing for unknown calls, outside calls and in strings", () => {
        expect(help("myFunction(")).toBeNull();
        expect(help("x.write(")).toBeNull();
        expect(help("delay(10);")).toBeNull();
        expect(help('Serial.print("tone(')).toBeNull();
    });

    it("follows the board", () => {
        expect(help("analogReadMilliVolts(", "dwenguino_v3")).not.toBeNull();
        expect(help("analogReadMilliVolts(", "dwenguino")).toBeNull();
    });
});

describe("hover", () => {
    const at = (word, code, board = "dwenguino") => {
        DwenguinoPins.setBoard(board);
        return hover(word, code, code, currentContext());
    };

    it("describes functions, constants, classes, objects and pins", () => {
        expect(at("delay", "delay")).toEqual({ code: ["void delay(unsigned long ms)"], documentation: "Waits this many milliseconds." });
        expect(at("LEDS", "LEDS").code).toEqual(["uint8_t LEDS"]);
        expect(at("Servo", "Servo").code).toEqual(["#include <Servo.h>", "Servo()"]);
        expect(at("Serial", "Serial").code).toEqual(["HardwareSerial Serial"]);
        expect(at("SW_N", "SW_N")).toEqual({ code: [], documentation: "Pin: digital in/out, servo, tone" });
    });

    it("describes the method of the receiver's class", () => {
        expect(at("write", "Servo s;\ns.write").code).toEqual(["void write(int angle)"]);
        expect(at("write", "Serial.write").code).toEqual(["size_t write(uint8_t byte)"]);
        expect(at("write", "x.write")).toBeNull();
    });

    it("says nothing about other words, in comments, or for what the board lacks", () => {
        expect(at("counter", "counter")).toBeNull();
        expect(at("delay", "// delay")).toBeNull();
        expect(at("WiFi", "WiFi", "dwenguino")).toBeNull();
        expect(at("WiFi", "WiFi", "dwenguino_v3")).not.toBeNull();
    });
});

describe("the catalog", () => {
    const allDocs = () => {
        const docs = [];
        for (const f of CATALOG.functions) docs.push(f.doc);
        for (const c of CATALOG.constants) docs.push(c.doc);
        for (const c of CATALOG.classes) docs.push(c.doc, ...c.methods.map((m) => m.doc));
        for (const o of CATALOG.objects) docs.push(o.doc);
        for (const s of CATALOG.snippets) docs.push(s.doc);
        return docs;
    };

    it("has a text for every description, and no text without an entry", () => {
        const docs = new Set(allDocs());
        for (const doc of docs) {
            expect(CODE_MESSAGES).toHaveProperty([doc]);
        }
        const pinTexts = ["code.pin", "code.pin.digital", "code.pin.pwm", "code.pin.analog", "code.pin.servo", "code.pin.tone"];
        expect(Object.keys(CODE_MESSAGES).filter((id) => !docs.has(id)).sort()).toEqual(pinTexts.sort());
        expect(DwengoUI.t("code.Servo.write")).toBe("Turns the servo to an angle from 0 to 180 degrees.");
    });

    it("names existing classes as bases and as the classes of objects", () => {
        const names = new Set(CATALOG.classes.map((c) => c.name));
        for (const c of CATALOG.classes) {
            if (c.base) expect(names).toContain(c.base);
        }
        for (const o of CATALOG.objects) {
            expect(names).toContain(o.className);
        }
    });

    it("has unique names per board, and every board's object has its class", () => {
        for (const board of ["dwenguino", "dwenguino_v3", "halberd"]) {
            const catalog = catalogFor(board);
            const globals = [...catalog.functions, ...catalog.constants, ...catalog.classes, ...catalog.objects].map((e) => e.name);
            expect(new Set(globals).size).toBe(globals.length);
            for (const o of catalog.objects) {
                expect(catalog.classes.map((c) => c.name)).toContain(o.className);
                expect(methodsOf(catalog, o.className).length).toBeGreaterThan(0);
            }
        }
    });

    it("gives each board's pins with what they can do", () => {
        const halberd = boardPins("halberd");
        expect(halberd.find((p) => p.name === "D0").capabilities).toEqual(["digital", "pwm", "servo", "tone"]);
        expect(boardPins("dwenguino").find((p) => p.name === "A0").capabilities).toContain("analog");
    });
});
