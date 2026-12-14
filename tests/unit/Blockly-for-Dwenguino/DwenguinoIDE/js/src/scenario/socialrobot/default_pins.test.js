import { describe, expect, test } from "@jest/globals";
import BoardState from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/board_state.ts";
import { usedSlots, chooseFreePins } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/socialrobot/default_pins.js";

const board = new BoardState("dwenguino");
const slotOf = (pin) => board.pinOf(pin) ?? undefined;
const part = (pins) => ({ getPins: () => pins });
const digital = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

describe("the pins a new part gets", () => {
    test("are its first preferred pins on an empty robot", () => {
        const pins = chooseFreePins(["digitalPin"], [["SERVO_3"], ["SERVO_4"]], digital, usedSlots([], slotOf), slotOf);
        expect(pins).toEqual({ digitalPin: "SERVO_3" });
    });

    test("are not the pins another part has under another name", () => {
        // SERVO_3 is pin D19, and so is the button SW_W; SERVO_4 is pin D18, and so is SW_S
        const used = usedSlots([part({ digitalPin: "SERVO_3" }), part({ digitalPin: "SERVO_4" })], slotOf);
        const pins = chooseFreePins(["digitalPin"], [["SW_S"], ["SW_W"], ["SW_N"], ["SW_E"], ["SW_C"]], digital, used, slotOf);
        expect(pins).toEqual({ digitalPin: "SW_N" });
    });

    test("for a third sonar are two free pins of the board", () => {
        const robot = [
            part({ triggerPin: "SONAR_1_TRIG", echoPin: "SONAR_1_ECHO" }),
            part({ triggerPin: "SONAR_2_TRIG", echoPin: "SONAR_2_ECHO" }),
            part({ digitalPin: 0 }),
        ];
        const pins = chooseFreePins(["triggerPin", "echoPin"],
            [["SONAR_1_TRIG", "SONAR_1_ECHO"], ["SONAR_2_TRIG", "SONAR_2_ECHO"]], digital, usedSlots(robot, slotOf), slotOf);
        expect(pins).toEqual({ triggerPin: 1, echoPin: 2 });
    });

    test("skip a preferred set of which one pin is taken", () => {
        // RGB_2_B is pin A4, and so is the sound sensor SOUND_1
        const used = usedSlots([part({ redPin: "RGB_1_R", greenPin: "RGB_1_G", bluePin: "RGB_1_B" }), part({ digitalPin: "SOUND_1" })], slotOf);
        const pins = chooseFreePins(["redPin", "greenPin", "bluePin"],
            [["RGB_1_R", "RGB_1_G", "RGB_1_B"], ["RGB_2_R", "RGB_2_G", "RGB_2_B"], ["RGB_3_R", "RGB_3_G", "RGB_3_B"]], digital, used, slotOf);
        expect(pins).toEqual({ redPin: "RGB_3_R", greenPin: "RGB_3_G", bluePin: "RGB_3_B" });
    });

    test("are the first preferred ones again when the board is full", () => {
        const used = new Set(board.definition.order.map(slotOf));
        const pins = chooseFreePins(["digitalPin"], [["SOUND_1"]], digital, used, slotOf);
        expect(pins).toEqual({ digitalPin: "SOUND_1" });
    });

    test("count the three pins of an LED matrix as taken", () => {
        const matrix = { getDataPin: () => "2", getCsPin: () => "10", getClkPin: () => "13" };
        expect(usedSlots([matrix], slotOf)).toEqual(new Set(["D2", "D10", "D13"]));
    });

    test("follow the selected board: on the Halberd SERVO_4 is the pin of SERVO_0", () => {
        const halberd = new BoardState("halberd");
        const halberdSlot = (pin) => halberd.pinOf(pin) ?? undefined;
        const used = usedSlots([part({ digitalPin: "SERVO_0" })], halberdSlot);
        const pins = chooseFreePins(["digitalPin"], [["SERVO_4"], ["SERVO_5"]], digital, used, halberdSlot);
        expect(pins).toEqual({ digitalPin: "SERVO_5" });
    });

    test("skip a pin the board does not have", () => {
        const halberd = new BoardState("halberd");
        const halberdSlot = (pin) => halberd.pinOf(pin) ?? undefined;
        const pins = chooseFreePins(["digitalPin"], [["D20"], ["D5"]], digital, usedSlots([], halberdSlot), halberdSlot);
        expect(pins).toEqual({ digitalPin: "D5" });
    });
});
