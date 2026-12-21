// shared/types/board_pins.ts
//
// The pins of each board: their names, what each pin can do, which names are one and the same
// pin, the board's voltage and the parts that are built in. This is the one table of pins:
//  - the pin block lists the pins of the selected board from it and warns about a pin that cannot
//    do what its block needs (blockly/blocks/dwenguino_pins.js reads it as the global
//    DwenguinoBoardPins, which the Blockly bundle sets);
//  - the simulator builds the selected board from it (DwenguinoIDE/js/src/simulation/board_state.ts).
//
// Programs name a pin (D0 to D23, A0 to A7, SW_N, LED3, ...): the number behind a name is a
// different one on each board. (The simulator knows the old numbers of the Dwenguino as another
// way to write a name: see legacyNumberToPin.) The names follow the core of each board; the files are
// named with each board below, and a test compares this table with those files
// (tests/unit/Blockly-for-Dwenguino/blockly/dwenguino_pins.test.js).

import { hardwareOf, type BoardKey, type HardwareKey } from "./boards.js";

export type PinAbility = "digital" | "pwm" | "analog" | "servo" | "tone";
export type PinAbilities = Record<PinAbility, boolean>;

/** The parts that are built in, by the pin names a program uses for them. */
export interface BoardParts {
    /** The row of LEDs, LED0 first; empty when the board has none. */
    leds: string[];
    led13: string | null;
    /** The pins of a built-in RGB LED: red, green, blue. */
    rgbLed: [string, string, string] | null;
    lcd: { rows: number; columns: number; backlight: string } | null;
    buttons: Record<ButtonName, string> | null;
    buzzer: string | null;
    /** The number of DC motors the board can drive. */
    motors: number;
    /** The servo connectors, connector 1 first. */
    servos: string[];
    /** True when the board has the expansion connector, which takes the expansion shield with its breadboard. */
    expansion: boolean;
}

/** A built-in part that a board has or does not have. */
export type BoardPart = "lcd" | "motors" | "buttons" | "buzzer" | "leds" | "rgbLed" | "expansion";

export type ButtonName = "N" | "E" | "S" | "W" | "C";

export interface BoardPins {
    key: HardwareKey;
    label: string;
    /** What each pin name can do. */
    pins: Record<string, PinAbilities>;
    /** The pin names in the order of the pin block's list. */
    order: string[];
    /** Names that are another name's pin (SW_N is D16). A name that is not listed is a pin of its own. */
    same: Record<string, string>;
    /** The voltage of a pin that is high. */
    voltage: number;
    /** The highest value analogRead gives. */
    analogMax: number;
    parts: BoardParts;
}

// Ability letters: d = digital in and out, p = PWM (analogWrite), a = analog input (analogRead),
// s = servo, t = tone.
const ABILITY_LETTERS: Record<string, PinAbility> = { d: "digital", p: "pwm", a: "analog", s: "servo", t: "tone" };

function names(prefix: string, from: number, to: number): string[] {
    const result: string[] = [];
    for (let i = from; i <= to; i++) {
        result.push(prefix + i);
    }
    return result;
}

interface BoardFacts {
    same: Record<string, string>;
    voltage: number;
    analogMax: number;
    parts: BoardParts;
}

/**
 * Builds a board from groups of [pin names, ability letters]. The order of the groups is the
 * order of the pin block's list.
 */
function makeBoard(key: HardwareKey, label: string, groups: [string[], string][], facts: BoardFacts): BoardPins {
    const pins: Record<string, PinAbilities> = {};
    const order: string[] = [];
    for (const [groupNames, letters] of groups) {
        for (const name of groupNames) {
            const abilities = {} as PinAbilities;
            for (const letter of Object.keys(ABILITY_LETTERS)) {
                abilities[ABILITY_LETTERS[letter]] = letters.indexOf(letter) !== -1;
            }
            if (!pins[name]) {
                order.push(name);
            }
            pins[name] = abilities;
        }
    }
    return { key, label, pins, order, ...facts };
}

const SWITCHES = ["SW_N", "SW_E", "SW_S", "SW_W", "SW_C"];
const SONARS = ["SONAR_1_TRIG", "SONAR_1_ECHO", "SONAR_2_TRIG", "SONAR_2_ECHO"];
const RGB_1: [string, string, string] = ["RGB_1_R", "RGB_1_G", "RGB_1_B"];
const RGB_2_3 = ["RGB_2_R", "RGB_2_G", "RGB_2_B", "RGB_3_R", "RGB_3_G", "RGB_3_B"];
const MATRIX = ["MATRIX_1_D", "MATRIX_1_CS", "MATRIX_1_CLK"];
const LEDS = names("LED", 0, 7).concat(["LED13"]);

// The expansion connector of the Dwenguino, which the V3 keeps: these names are pins of that
// connector.
const EXPANSION_NAMES: Record<string, string> = {
    SW_N: "D16", SW_E: "D17", SW_S: "D18", SW_W: "D19",
    SERVO_3: "D19", SERVO_4: "D18", SERVO_5: "D17", SERVO_6: "D16",
    LED13: "D13",
    RGB_1_R: "D11", RGB_1_G: "D14", RGB_1_B: "D15",
    RGB_2_R: "A6", RGB_2_G: "A5", RGB_2_B: "A4",
    RGB_3_R: "A3", RGB_3_G: "A2", RGB_3_B: "A1",
    SOUND_1: "A4",
    SONAR_1_TRIG: "A1", SONAR_1_ECHO: "A0", SONAR_2_TRIG: "A3", SONAR_2_ECHO: "A2",
    MATRIX_1_D: "D2", MATRIX_1_CS: "D10", MATRIX_1_CLK: "D13",
};

// The backlight of the LCD is D20 (LCD_BL in both cores).
const DWENGUINO_PARTS: BoardParts = {
    leds: names("LED", 0, 7),
    led13: "LED13",
    rgbLed: null,
    lcd: { rows: 2, columns: 16, backlight: "D20" },
    buttons: { N: "SW_N", E: "SW_E", S: "SW_S", W: "SW_W", C: "SW_C" },
    buzzer: "BUZZER",
    motors: 2,
    servos: ["SERVO_1", "SERVO_2"],
    expansion: true,
};

// Dwenguino (ATmega): PWM only where a timer is wired (see digital_pin_to_timer_PGM in the
// variant). RGB_2 and RGB_3 are on A pins, which have no PWM.
// Core: backend/compilation/hardware/dwengo/avr/variants/dwenguino/pins_arduino.h
const AVR_PWM = ["D3", "D5", "D6", "D11", "D14", "D15"];
const dwenguino = makeBoard("dwenguino", "Dwenguino", [
    [names("D", 0, 23).filter((name) => AVR_PWM.indexOf(name) === -1), "dst"],
    [AVR_PWM, "dpst"],
    [names("A", 0, 7), "dast"],
    [SWITCHES, "dst"],
    [["BUZZER"], "dpst"],
    [["SOUND_1"].concat(SONARS), "dast"],
    [names("SERVO_", 1, 6), "dst"],
    [RGB_1, "dpst"],
    [RGB_2_3, "dast"],
    [MATRIX, "dst"],
    [LEDS, "dst"],
], { same: EXPANSION_NAMES, voltage: 5, analogMax: 1023, parts: DWENGUINO_PARTS });
// Keep the D pins in numeric order in the list.
dwenguino.order = names("D", 0, 23).concat(dwenguino.order.filter((name) => !/^D\d+$/.test(name)));

// Dwenguino V3 (ESP32-S3): every GPIO can do PWM, servo and tone (8 LEDC channels shared between
// them). D20 to D23 and the LEDs are on the I2C port expander: digital only.
// Core: backend/compilation/hardware/dwengo/esp32/1.0.0/variants/dwenguino_v3/pins_arduino.h
const dwenguinoV3 = makeBoard("dwenguino_v3", "Dwenguino V3", [
    [names("D", 0, 19), "dpst"],
    [["D20", "D21", "D22", "D23"], "d"],
    [names("A", 0, 7), "dpast"],
    [SWITCHES, "dpst"],
    [["BUZZER"], "dpst"],
    [["SOUND_1"].concat(SONARS), "dpast"],
    [names("SERVO_", 1, 6), "dpst"],
    [RGB_1, "dpst"],
    [RGB_2_3, "dpast"],
    [MATRIX, "dpst"],
    [names("LED", 0, 7), "d"],
    [["LED13"], "dpst"],
], { same: EXPANSION_NAMES, voltage: 3.3, analogMax: 4095, parts: DWENGUINO_PARTS });

// Halberd (nRF52840): D0 to D16 only. It has one RGB LED and four servo connectors (D0 to D3).
// Every LED name is the green of that LED, and the names of parts it lacks are spare pins.
// Core: backend/compilation/hardware/dwengo/nrf52/1.0.0/variants/halberd/variant.h and
// libraries/DwengoCompatibilityLayer/src/Halberd/Halberd_v2_nrf52.h
const HALBERD_NAMES: Record<string, string> = {
    SERVO_0: "D0", SERVO_1: "D1", SERVO_2: "D2", SERVO_3: "D3", SERVO_4: "D0", SERVO_5: "D4", SERVO_6: "D5",
    SW_N: "D13", SW_E: "D12", SW_S: "D11", SW_W: "D10", SW_C: "D9",
    BUZZER: "D8",
    SOUND_1: "A4",
    SONAR_1_TRIG: "A1", SONAR_1_ECHO: "A0", SONAR_2_TRIG: "A3", SONAR_2_ECHO: "A2",
    MATRIX_1_D: "D15", MATRIX_1_CS: "D11", MATRIX_1_CLK: "D14",
};
for (const name of LEDS) {
    HALBERD_NAMES[name] = "RGB_1_G";
}
const halberd = makeBoard("halberd", "Halberd", [
    [names("D", 0, 16), "dpst"],
    [names("A", 0, 7), "dpast"],
    [SWITCHES, "dpst"],
    [["BUZZER"], "dpst"],
    [["SOUND_1"].concat(SONARS), "dpast"],
    [names("SERVO_", 0, 6), "dpst"],
    [RGB_1, "dpst"],
    [MATRIX, "dpst"],
    [LEDS, "dpst"],
], {
    same: HALBERD_NAMES,
    voltage: 3.3,
    analogMax: 4095,
    parts: {
        leds: [],
        led13: null,
        rgbLed: RGB_1,
        lcd: null,
        buttons: null,
        buzzer: null,
        motors: 0,
        servos: ["SERVO_1", "SERVO_2", "SERVO_3", "SERVO_4"],
        expansion: false,
    },
});

export const BOARD_PINS: Record<HardwareKey, BoardPins> = { dwenguino, dwenguino_v3: dwenguinoV3, halberd };

/**
 * The pin table of a board. An entry of the board list that is another board with another language
 * (the Dwenguino V3 with Python) has that board's table: ask here, not BOARD_PINS[key].
 */
export function pinsOf(board: BoardKey): BoardPins {
    return BOARD_PINS[hardwareOf(board)];
}

/** Every pin name of every board. */
export const ALL_PINS: Record<string, true> = {};
for (const board of Object.values(BOARD_PINS)) {
    for (const name of board.order) {
        ALL_PINS[name] = true;
    }
}

/**
 * Converts an old pin number (the numbering of the Dwenguino with the ATmega) to a pin name.
 * @returns null when the number does not stand for a pin a program can use
 */
export function legacyNumberToPin(value: unknown): string | null {
    const text = String(value).trim();
    if (!/^\d+$/.test(text)) {
        return null;
    }
    const n = parseInt(text, 10);
    if (n <= 23) return "D" + n;
    if (n <= 31) return "A" + (n - 24);
    if (n <= 39) return "LED" + (n - 32);
    if (n === 40) return "SERVO_1";
    if (n === 41) return "SERVO_2";
    if (n === 46) return "BUZZER";
    if (n === 47) return "SW_C";
    return null;
}

/**
 * The old pin number of a pin name: the inverse of legacyNumberToPin. The simulator gives a
 * program these numbers for its pin words, so that a program can count with pins as on the board
 * (from LED0 to LED7). The number is another way to write the name, on every board.
 * @returns null for a name without a number (SW_N, SERVO_3, LED13, ...)
 */
export function pinToLegacyNumber(name: string): number | null {
    const match = /^(D|A|LED)(\d+)$/.exec(name);
    if (match) {
        const n = parseInt(match[2], 10);
        if (match[1] === "D" && n <= 23) return n;
        if (match[1] === "A" && n <= 7) return 24 + n;
        if (match[1] === "LED" && n <= 7) return 32 + n;
        return null;
    }
    if (name === "SERVO_1") return 40;
    if (name === "SERVO_2") return 41;
    if (name === "BUZZER") return 46;
    if (name === "SW_C") return 47;
    return null;
}

/**
 * The pin a name stands for on a board: the name itself, or the pin it is another name of (SW_N
 * gives D16 on the Dwenguino). Two names with the same answer are one pin.
 * @returns null when the board has no pin of that name
 */
export function physicalPin(name: string, board: BoardPins): string | null {
    if (!board.pins[name]) {
        return null;
    }
    return board.same[name] || name;
}

/**
 * As physicalPin, for a name as a program or a saved robot gives it: an old pin number is read as
 * the name it had.
 * @returns null when the board has no such pin
 */
export function pinOnBoard(name: unknown, board: BoardPins): string | null {
    const text = String(name);
    const known = physicalPin(text, board);
    if (known !== null) {
        return known;
    }
    const old = legacyNumberToPin(text);
    return old === null ? null : physicalPin(old, board);
}

/** True when the board has this part built in. */
export function boardHas(board: BoardPins, part: BoardPart): boolean {
    const parts = board.parts;
    if (part === "motors") return parts.motors > 0;
    if (part === "leds") return parts.leds.length > 0;
    if (part === "expansion") return parts.expansion;
    return parts[part] !== null;
}
