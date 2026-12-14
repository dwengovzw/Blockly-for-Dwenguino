/**
 * Tests for blockly/blocks/dwenguino_pins.js with the real Blockly
 * and the IDE's own block definitions and generators.
 */
import { expect, beforeAll, beforeEach, describe, test } from "@jest/globals";
import fs from "fs";
import path from "path";
import { loadBlockly, REPO } from "./load_blockly.js";

beforeAll(loadBlockly);

let workspace;
beforeEach(() => {
    DwenguinoPins.setBoard("dwenguino");
    workspace = new Blockly.Workspace();
});

function loadXml(xmlText) {
    Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(xmlText), workspace);
    return workspace;
}

function pinInput(type, input, inner) {
    return `<xml><block type="${type}" id="root" x="10" y="20"><value name="${input}">${inner}</value></block></xml>`;
}

function arduinoCode(block) {
    // blockToCode skips loose top-level blocks, so call the block's generator.
    Blockly.Arduino.init(workspace);
    const result = Blockly.Arduino.forBlock[block.type].call(block, block, Blockly.Arduino);
    return Array.isArray(result) ? result[0] : result;
}

describe("pin tables", () => {
    test("every board lists D0 and the A pins", () => {
        for (const key of Object.keys(DwenguinoPins.BOARDS)) {
            const board = DwenguinoPins.BOARDS[key];
            expect(board.order).toContain("D0");
            expect(board.order).toEqual(expect.arrayContaining(["A0", "A7", "SW_C", "BUZZER", "LED13"]));
            expect(new Set(board.order).size).toBe(board.order.length);
        }
    });

    test("the Dwenguino boards have D0 to D23, the Halberd D0 to D16", () => {
        expect(DwenguinoPins.BOARDS.dwenguino.order.slice(0, 24)).toEqual([...Array(24).keys()].map((n) => "D" + n));
        expect(DwenguinoPins.BOARDS.dwenguino_v3.pins.D23).toBeDefined();
        expect(DwenguinoPins.BOARDS.halberd.pins.D16).toBeDefined();
        expect(DwenguinoPins.BOARDS.halberd.pins.D17).toBeUndefined();
    });

    test("PWM follows the hardware", () => {
        const avr = DwenguinoPins.BOARDS.dwenguino.pins;
        expect(["D3", "D5", "D6", "D11", "D14", "D15", "BUZZER", "RGB_1_R"].every((p) => avr[p].pwm)).toBe(true);
        expect(avr.D4.pwm || avr.RGB_2_R.pwm || avr.LED0.pwm).toBe(false);
        const v3 = DwenguinoPins.BOARDS.dwenguino_v3.pins;
        expect(v3.D4.pwm && v3.RGB_2_R.pwm && v3.D19.servo).toBe(true);
        expect(v3.D20.pwm || v3.D20.servo || v3.D20.tone || v3.LED0.pwm).toBe(false);
        expect(v3.D20.digital).toBe(true);
    });

    test("old pin numbers become names", () => {
        const map = DwenguinoPins.legacyNumberToPin;
        expect([map(0), map("13"), map(23), map(24), map(31), map(32), map(39), map(40), map(41), map(46), map(47)])
            .toEqual(["D0", "D13", "D23", "A0", "A7", "LED0", "LED7", "SERVO_1", "SERVO_2", "BUZZER", "SW_C"]);
        expect([map(42), map(48), map(-1), map("x"), map("1.5")]).toEqual([null, null, null, null, null]);
    });
});

/** The files of each board's core that give its pin names their numbers. */
const CORE = path.join(REPO, "backend/compilation/hardware/dwengo");
const CORE_FILES = {
    dwenguino: ["avr/variants/dwenguino/pins_arduino.h"],
    dwenguino_v3: ["esp32/1.0.0/variants/dwenguino_v3/pins_arduino.h"],
    halberd: ["nrf52/1.0.0/variants/halberd/variant.h", "nrf52/1.0.0/libraries/DwengoCompatibilityLayer/src/Halberd/Halberd_v2_nrf52.h"],
};

/** @returns a function that gives the number a name has in these header files, or undefined */
function numbersOf(files) {
    const definitions = {};
    for (const file of files) {
        for (const line of fs.readFileSync(path.join(CORE, file), "utf8").split("\n")) {
            const found = /^\s*static const uint8_t\s+(\w+)\s*=\s*([^;]+);/.exec(line) || /^\s*#define\s+(\w+)\s+([^/]+)/.exec(line);
            if (found && definitions[found[1]] === undefined) {
                definitions[found[1]] = found[2].trim();
            }
        }
    }
    const resolve = (text, depth = 0) => {
        const value = text.trim().replace(/^\((.*)\)$/, "$1").trim();
        if (/^\d+u?$/.test(value)) return parseInt(value, 10);
        const expander = /^DWENGUINO_EXPANDER_PIN\((\d+),\s*(\d+)\)$/.exec(value);
        if (expander) return 128 + Number(expander[1]) * 8 + Number(expander[2]);
        return definitions[value] !== undefined && depth < 12 ? resolve(definitions[value], depth + 1) : undefined;
    };
    return (name) => resolve(name);
}

describe("names that are one pin, the voltage and the built-in parts", () => {
    test.each(Object.keys(CORE_FILES))("%s: two names are one pin exactly when the board's core gives them one number", (key) => {
        const board = DwenguinoPins.BOARDS[key];
        const number = numbersOf(CORE_FILES[key]);
        const numbers = {};
        for (const name of board.order) {
            numbers[name] = number(DwenguinoPins.cppName(name));
            expect([name, typeof numbers[name]]).toEqual([name, "number"]);
        }
        const wrong = [];
        for (const a of board.order) {
            for (const b of board.order) {
                const samePin = DwenguinoPins.physicalPin(a, key) === DwenguinoPins.physicalPin(b, key);
                if (samePin !== (numbers[a] === numbers[b])) {
                    wrong.push(`${a} and ${b}`);
                }
            }
        }
        expect(wrong).toEqual([]);
    });

    test.each(Object.keys(CORE_FILES))("%s: a name that is another pin can do what that pin can do", (key) => {
        const board = DwenguinoPins.BOARDS[key];
        for (const [name, pin] of Object.entries(board.same)) {
            if (board.pins[name]) {
                expect([name, board.pins[pin]]).toEqual([name, board.pins[name]]);
            }
        }
    });

    test("a name the board does not have is no pin", () => {
        expect(DwenguinoPins.physicalPin("D20", "halberd")).toBe(null);
        expect(DwenguinoPins.physicalPin("SW_N", "dwenguino")).toBe("D16");
        expect(DwenguinoPins.physicalPin("SW_N", "halberd")).toBe("D13");
        expect(DwenguinoPins.physicalPin("SW_C", "dwenguino")).toBe("SW_C");
        expect(DwenguinoPins.physicalPin("LED5", "halberd")).toBe("RGB_1_G");
    });

    test("the built-in parts use names of the board, and the voltage follows the processor", () => {
        for (const board of Object.values(DwenguinoPins.BOARDS)) {
            const parts = board.parts;
            const named = [...parts.leds, parts.led13, ...(parts.rgbLed || []), parts.lcd && parts.lcd.backlight,
                ...Object.values(parts.buttons || {}), parts.buzzer, ...parts.servos].filter(Boolean);
            for (const name of named) {
                expect([board.key, name, board.pins[name] !== undefined]).toEqual([board.key, name, true]);
            }
        }
        expect(Object.values(DwenguinoPins.BOARDS).map((b) => [b.key, b.voltage, b.analogMax])).toEqual(
            [["dwenguino", 5, 1023], ["dwenguino_v3", 3.3, 4095], ["halberd", 3.3, 4095]]);
        // The backlight of the LCD is D20 in both cores (LCD_BL).
        for (const key of ["dwenguino", "dwenguino_v3"]) {
            const number = numbersOf(CORE_FILES[key]);
            expect(number("LCD_BL")).toBe(number("D20"));
        }
    });
});

describe("pin inputs", () => {
    test("every listed input exists and takes only pins", () => {
        for (const [type, inputs] of Object.entries(DwenguinoPins.PIN_INPUTS)) {
            const block = workspace.newBlock(type);
            for (const name of Object.keys(inputs)) {
                const input = block.getInput(name);
                expect({ type, name, exists: !!input }).toEqual({ type, name, exists: true });
                expect(input.connection.getCheck()).toEqual(["Pin"]);
            }
        }
    });

    test("pin blocks fit pin inputs and number inputs", () => {
        for (const type of ["dwenguino_pins", "dwenguino_led_pins", "dwenguino_servo_dropdown"]) {
            expect(workspace.newBlock(type).outputConnection.getCheck()).toEqual(["Pin", "Number"]);
        }
        const write = workspace.newBlock("dwenguino_digital_write");
        const number = workspace.newBlock("math_number");
        const pinInput = write.getInput("PIN").connection;
        expect(workspace.connectionChecker.canConnect(pinInput, number.outputConnection, false)).toBe(false);
        expect(pinInput.connect(number.outputConnection)).toBe(false);
        expect(number.getParent()).toBeNull();
    });
});

describe("loading old programs", () => {
    test("old dropdown numbers become D pins", () => {
        loadXml(pinInput("dwenguino_digital_write", "PIN", '<block type="dwenguino_pins"><field name="PIN">5</field></block>'));
        const pin = workspace.getBlockById("root").getInputTargetBlock("PIN");
        expect(pin.getFieldValue("PIN")).toBe("D5");
    });

    test("named pins stay, unknown values fall back to the first pin", () => {
        loadXml('<xml><block type="dwenguino_pins" id="a"><field name="PIN">SONAR_1_TRIG</field></block>' +
            '<block type="dwenguino_pins" id="b"><field name="PIN">NOPE</field></block>' +
            '<block type="dwenguino_pins" id="c"><field name="PIN">SERVO_0</field></block></xml>');
        expect(workspace.getBlockById("a").getFieldValue("PIN")).toBe("SONAR_1_TRIG");
        expect(workspace.getBlockById("b").getFieldValue("PIN")).toBe("D0");
        expect(workspace.getBlockById("c").getFieldValue("PIN")).toBe("SERVO_0"); // Halberd pin, kept
    });

    test("a number in a pin input becomes a pin block", () => {
        loadXml(pinInput("dwenguino_set_led", "LED", '<block type="math_number" id="n"><field name="NUM">35</field></block>'));
        const pin = workspace.getBlockById("root").getInputTargetBlock("LED");
        expect(pin.type).toBe("dwenguino_pins");
        expect(pin.id).toBe("n");
        expect(pin.getFieldValue("PIN")).toBe("LED3");
    });

    test("a text block with a pin number or name becomes a pin block", () => {
        loadXml(`<xml><block type="sonar_sensor" id="root"><value name="trig"><block type="char_type"><field name="BITMASK">11</field></block></value>
            <value name="echo"><block type="char_type"><field name="BITMASK"> SONAR_1_ECHO </field></block></value></block></xml>`);
        const root = workspace.getBlockById("root");
        expect(root.getInputTargetBlock("trig").getFieldValue("PIN")).toBe("D11");
        expect(root.getInputTargetBlock("echo").getFieldValue("PIN")).toBe("SONAR_1_ECHO");
    });

    test("a text block with other text is taken out", () => {
        loadXml(pinInput("sonar_sensor", "trig", '<block type="char_type" id="t"><field name="BITMASK">0b1010</field></block>'));
        expect(workspace.getBlockById("t").getParent()).toBeNull();
    });

    test("a number shadow becomes a pin shadow", () => {
        loadXml(pinInput("dwenguino_analog_read", "PIN", '<shadow type="math_number"><field name="NUM">24</field></shadow>'));
        const pin = workspace.getBlockById("root").getInputTargetBlock("PIN");
        expect(pin.isShadow()).toBe(true);
        expect(pin.getFieldValue("PIN")).toBe("A0");
    });

    test("blocks that cannot be a pin are taken out and kept beside the program", () => {
        loadXml(pinInput("dwenguino_digital_write", "PIN",
            '<block type="math_arithmetic" id="sum"><field name="OP">ADD</field></block>'));
        const root = workspace.getBlockById("root");
        const sum = workspace.getBlockById("sum");
        expect(root.getInputTargetBlock("PIN")).toBeNull();
        expect(sum.getParent()).toBeNull();
        expect(sum.getRelativeToSurfaceXY().x).toBeGreaterThan(root.getRelativeToSurfaceXY().x);
        expect(workspace.getTopBlocks(false).length).toBe(2);
    });

    test("a number that is no pin is taken out", () => {
        loadXml(pinInput("dwenguino_tone_on_pin", "PIN", '<block type="math_number" id="n"><field name="NUM">99</field></block>'));
        expect(workspace.getBlockById("root").getInputTargetBlock("PIN")).toBeNull();
        expect(workspace.getBlockById("n").getParent()).toBeNull();
    });

    test("variables stay in pin inputs", () => {
        loadXml('<xml><variables><variable id="v">myPin</variable></variables>' +
            pinInput("dwenguino_digital_write", "PIN", '<block type="variables_get" id="g"><field name="VAR" id="v">myPin</field></block>')
                .replace("<xml>", "").replace("</xml>", "") + "</xml>");
        expect(workspace.getBlockById("root").getInputTargetBlock("PIN").id).toBe("g");
    });

    test("nested pin inputs are converted too", () => {
        loadXml(`<xml><block type="dwenguino_digital_write" id="root"><value name="PIN"><block type="dwenguino_pins"><field name="PIN">13</field></block></value>
            <next><block type="dwenguino_analog_write" id="w"><value name="PIN"><block type="math_number"><field name="NUM">3</field></block></value></block></next></block></xml>`);
        expect(workspace.getBlockById("w").getInputTargetBlock("PIN").getFieldValue("PIN")).toBe("D3");
    });
});

describe("generated code", () => {
    function pinBlock(value) {
        const block = workspace.newBlock("dwenguino_pins");
        block.setFieldValue(value, "PIN");
        return block;
    }

    test("C++ uses pin names", () => {
        expect(arduinoCode(pinBlock("D13"))).toBe("D13");
        expect(arduinoCode(pinBlock("SONAR_1_TRIG"))).toBe("SONAR_1_TRIG");
        expect(arduinoCode(pinBlock("MATRIX_1_D"))).toBe("PIN_SPI_MOSI");
        const led = workspace.newBlock("dwenguino_led_pins");
        led.setFieldValue("13", "LED_NUMBER");
        expect(arduinoCode(led)).toBe("LED13");
        led.setFieldValue("4", "LED_NUMBER");
        expect(arduinoCode(led)).toBe("LED4");
        const servo = workspace.newBlock("dwenguino_servo_dropdown");
        servo.setFieldValue("SERVO2", "SERVO_DROPDOWN");
        expect(arduinoCode(servo)).toBe("SERVO_2");
    });

    test("C++ of a statement with a pin", () => {
        loadXml(pinInput("dwenguino_digital_write", "PIN", '<block type="math_number"><field name="NUM">7</field></block>'));
        expect(arduinoCode(workspace.getBlockById("root"))).toContain("digitalWrite(D7, ");
    });

    test("the simulator gets the name of the pin, as the board does", () => {
        const code = (b) => Blockly.JavaScript.forBlock[b.type].call(b, b, Blockly.JavaScript)[0];
        Blockly.JavaScript.init(workspace);
        expect(code(pinBlock("D13"))).toBe("D13");
        expect(code(pinBlock("D0"))).toBe("D0");
        expect(code(pinBlock("SOUND_1"))).toBe("SOUND_1");
        expect(code(pinBlock("A3"))).toBe("A3");
        const led = workspace.newBlock("dwenguino_led_pins");
        led.setFieldValue("4", "LED_NUMBER");
        expect(code(led)).toBe("LED4");
        const servo = workspace.newBlock("dwenguino_servo_dropdown");
        servo.setFieldValue("SERVO2", "SERVO_DROPDOWN");
        expect(code(servo)).toBe("SERVO_2");
    });

    test("a variable of the program cannot take the name of a pin in the simulator", () => {
        loadXml('<xml><variables><variable id="v1">A1</variable><variable id="v2">LED0</variable><variable id="v3">count</variable></variables>'
            + '<block type="variables_declare_set_int" id="root"><field name="VAR" id="v1">A1</field>'
            + '<value name="VALUE"><block type="math_number"><field name="NUM">5</field></block></value>'
            + '<next><block type="variables_declare_set_int"><field name="VAR" id="v2">LED0</field>'
            + '<value name="VALUE"><block type="math_number"><field name="NUM">6</field></block></value>'
            + '<next><block type="variables_declare_set_int"><field name="VAR" id="v3">count</field>'
            + '<value name="VALUE"><block type="math_number"><field name="NUM">7</field></block></value></block></next></block></next></block></xml>');
        const code = Blockly.JavaScript.workspaceToCode(workspace);
        // The variables get another name; a name that is no pin stays.
        const declared = /^var ([^;]*);/.exec(code)[1].split(", ");
        expect(declared).toContain("count");
        expect(declared).not.toContain("A1");
        expect(declared).not.toContain("LED0");
        expect(declared.filter((name) => name in DwenguinoBoardPins.ALL_PINS)).toEqual([]);
    });
});

describe("pin dropdown and warnings", () => {
    test("the dropdown lists the pins of the selected board", () => {
        const field = workspace.newBlock("dwenguino_pins").getField("PIN");
        expect(field.getOptions(false).length).toBe(DwenguinoPins.BOARDS.dwenguino.order.length);
        DwenguinoPins.setBoard("halberd");
        expect(field.getOptions(false).map((o) => o[1])).toEqual(DwenguinoPins.BOARDS.halberd.order);
    });

    test("a pin of another board stays in the list and gets a warning", () => {
        DwenguinoPins.setBoard("halberd");
        const block = workspace.newBlock("dwenguino_pins");
        block.setFieldValue("D20", "PIN");
        expect(block.getFieldValue("PIN")).toBe("D20");
        expect(block.getField("PIN").getOptions(false).map((o) => o[1])).toContain("D20");
        expect(DwenguinoPins.warningFor(block)).toBe("The Halberd board has no pin D20. Choose another pin or another board.");
    });

    function connected(type, input, pin) {
        loadXml(pinInput(type, input, `<block type="dwenguino_pins" id="p"><field name="PIN">${pin}</field></block>`));
        return workspace.getBlockById("p");
    }

    test("warns when a pin cannot do what its block needs", () => {
        expect(DwenguinoPins.warningFor(connected("dwenguino_analog_write", "PIN", "D4"))).toMatch(/^Pin D4 of the Dwenguino board has no PWM/);
        workspace.clear();
        expect(DwenguinoPins.warningFor(connected("dwenguino_analog_write", "PIN", "D3"))).toBeNull();
        workspace.clear();
        expect(DwenguinoPins.warningFor(connected("dwenguino_analog_read", "PIN", "D3"))).toMatch(/cannot read analog values/);
        workspace.clear();
        DwenguinoPins.setBoard("dwenguino_v3");
        expect(DwenguinoPins.warningFor(connected("dwenguino_servo", "pin", "D21"))).toMatch(/^Pin D21 of the Dwenguino V3 board cannot drive a servo/);
        workspace.clear();
        expect(DwenguinoPins.warningFor(connected("dwenguino_analog_write", "PIN", "D4"))).toBeNull();
    });

    test("a loose pin block only warns when the board lacks it", () => {
        const block = workspace.newBlock("dwenguino_pins");
        block.setFieldValue("D4", "PIN");
        expect(DwenguinoPins.warningFor(block)).toBeNull();
    });

    test("updateWarnings sets the warning on the block", () => {
        const block = connected("dwenguino_tone_on_pin", "PIN", "LED0");
        const texts = [];
        block.setWarningText = (text) => texts.push(text);
        DwenguinoPins.setBoard("dwenguino_v3");
        DwenguinoPins.updateWarnings(workspace);
        DwenguinoPins.updateWarnings(workspace); // unchanged: not set again
        DwenguinoPins.setBoard("dwenguino");
        DwenguinoPins.updateWarnings(workspace);
        expect(texts).toEqual([expect.stringMatching(/cannot play a tone/), null]);
    });
});
