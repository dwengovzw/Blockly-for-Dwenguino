import { describe, expect, test } from "@jest/globals";
import BoardState from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/board_state.ts";

/** A board with a clock the test moves. */
function boardWithClock(key = "dwenguino") {
    const board = new BoardState(key);
    const clock = { t: 0 };
    board.setClock(() => clock.t);
    return { board, clock };
}

describe("the pins of the board", () => {
    test("two names of one pin are one pin", () => {
        const board = new BoardState("dwenguino");
        expect(board.pinOf("SW_N")).toBe("D16");
        expect(board.pinOf("SERVO_6")).toBe("D16");
        board.output("SERVO_3", "servo", 90);
        expect(board.signalOn("D19", "servo")).toBe(90);
        expect(board.signalOn("SW_W", "servo")).toBe(90);
    });

    test("a name is the pin of the selected board", () => {
        expect(new BoardState("dwenguino").pinOf("SW_N")).toBe("D16");
        expect(new BoardState("dwenguino_v3").pinOf("SW_N")).toBe("D16");
        expect(new BoardState("halberd").pinOf("SW_N")).toBe("D13");
        expect(new BoardState("halberd").pinOf("LED3")).toBe("RGB_1_G");
    });

    test("an old pin number is read as the name it had", () => {
        const board = new BoardState();
        expect(board.pinOf(13)).toBe("D13");
        expect(board.pinOf("24")).toBe("A0");
        expect(board.pinOf(32)).toBe("LED0");
        expect(board.pinOf(46)).toBe("BUZZER");
    });

    test("a pin the board does not have is no pin: a note, and nothing happens", () => {
        const board = new BoardState("halberd");
        expect(board.pinOf("D20")).toBe(null);
        board.output("D20", "level", 1);
        expect(board.input("D20")).toBe(0);
        expect(board.getNotes()).toEqual([{ id: "missingPin", name: "D20" }]);
    });

    test("PWM is where the board has it", () => {
        expect(new BoardState("dwenguino").isPWMPin("D3")).toBe(true);
        expect(new BoardState("dwenguino").isPWMPin("D13")).toBe(false);
        expect(new BoardState("dwenguino").isPWMPin("LED3")).toBe(false);
        expect(new BoardState("dwenguino_v3").isPWMPin("D13")).toBe(true);
        expect(new BoardState("dwenguino").isPWMPin(3)).toBe(true); // an old number
    });

    test("every pin name is a word a program can use, and the board reads it as that name", () => {
        const constants = BoardState.pinConstants();
        for (const key of ["dwenguino", "dwenguino_v3", "halberd"]) {
            const board = new BoardState(key);
            for (const name of board.definition.order) {
                expect([name, board.pinOf(constants[name])]).toEqual([name, board.pinOf(name)]);
            }
        }
        expect(constants.SERVO_0).toBe("SERVO_0"); // a name of the Halberd only
    });

    test("a program can count with pin words that had a number: from LED0 to LED7, from D2 to D9", () => {
        const constants = BoardState.pinConstants();
        const board = new BoardState();
        expect(constants.LED7 - constants.LED0).toBe(7);
        expect(board.pinOf(constants.LED0 + 3)).toBe("LED3");
        expect(board.pinOf(constants.D2 + 7)).toBe("D9");
        expect(board.pinOf(constants.A0 + 1)).toBe("A1");
        // A name whose pin differs per board has no number: it stays a name.
        expect(constants.SW_N).toBe("SW_N");
        expect(constants.LED13).toBe("LED13");
    });

    test("a note names a pin by its name, also when the program gave its old number", () => {
        const board = new BoardState();
        board.output(32, "level", 1);
        board.output(32, "servo", 90);
        expect(board.getNotes()[0].uses.map((u) => u.name)).toEqual(["LED0", "LED0"]);
        const halberd = new BoardState("halberd");
        halberd.output(20, "level", 1);
        expect(halberd.getNotes()).toEqual([{ id: "missingPin", name: "D20" }]);
    });

    test("a program cannot fill the page with notes", () => {
        const board = new BoardState();
        for (let i = 0; i < 100; i++) {
            board.output("NOPE" + i, "level", 1);
        }
        expect(board.getNotes().length).toBe(12);
    });
});

describe("what is on a pin", () => {
    test("a read gives what was put on the pin last, by the program or by a part", () => {
        const board = new BoardState();
        expect(board.input("D5")).toBe(0);
        board.output("D5", "level", 1);
        expect(board.input("D5")).toBe(1);
        board.setInput("D5", 0);
        expect(board.input("D5")).toBe(0);
        board.output("D5", "level", 1);
        expect(board.input("D5")).toBe(1);
        expect(board.inputOn("D5")).toBe(0); // the part still gives its value
    });

    test("a part sees only its kind of signal", () => {
        const board = new BoardState();
        board.output("D5", "servo", 120);
        expect(board.signalOn("D5", "servo")).toBe(120);
        expect(board.signalOn("D5", "tone")).toBe(null);
        board.output("D5", "level", 1);
        expect(board.signalOn("D5", "servo")).toBe(null);
    });

    test("a reset takes everything off the pins, and a button that is not pressed is high", () => {
        const board = new BoardState();
        board.output("D5", "level", 1);
        board.setButtonState(0, 0);
        board.resetBoard();
        expect(board.getIoPinState("D5")).toBe(0);
        expect(board.getButtonState(0)).toBe(1);
        expect(board.input("SW_N")).toBe(1);
    });
});

describe("one pin for two things", () => {
    const note = (board) => board.getNotes().filter((n) => n.id === "sharedPin");

    test("gives a note with the pin and both uses, and the run goes on with the last value", () => {
        const board = new BoardState();
        board.output("SERVO_6", "servo", 45);
        board.input("SW_N");
        expect(note(board)).toEqual([{
            id: "sharedPin",
            pin: "D16",
            uses: [{ use: "servo", name: "SERVO_6" }, { use: "input", name: "SW_N" }],
        }]);
        board.output("D16", "servo", 90);
        expect(board.signalOn("SERVO_6", "servo")).toBe(90);
    });

    test("is told once per run", () => {
        const board = new BoardState();
        for (let i = 0; i < 3; i++) {
            board.output("D3", "pwm", 100);
            board.output("D3", "tone", 440);
        }
        expect(note(board).length).toBe(1);
        board.resetBoard();
        expect(board.getNotes()).toEqual([]);
        board.output("D3", "pwm", 100);
        board.output("D3", "tone", 440);
        expect(note(board).length).toBe(1);
    });

    test("is not a program that reads back a pin it writes", () => {
        const board = new BoardState();
        board.output("LED3", "level", 1);
        board.input("LED3");
        board.output("LED3", "level", 0);
        expect(board.getNotes()).toEqual([]);
    });

    test("is a program that writes to a pin a part puts a value on", () => {
        const board = new BoardState();
        board.input("SW_C"); // the button of the board is on this pin
        board.output("SW_C", "level", 0);
        expect(note(board)[0].uses.map((u) => u.use)).toEqual(["input", "output"]);
    });

    test("is not the same use under two names", () => {
        const board = new BoardState();
        board.output("LED13", "level", 1);
        board.output("D13", "level", 0);
        board.output("D13", "pwm", 0);
        expect(board.getNotes()).toEqual([]);
    });

    test("is a sonar on a pin that is also read", () => {
        const board = new BoardState();
        board.sonar("A1", "A0");
        board.input("A0");
        expect(note(board)[0]).toEqual({ id: "sharedPin", pin: "A0", uses: [{ use: "sonar", name: "A0" }, { use: "input", name: "A0" }] });
    });
});

describe("how bright an LED is", () => {
    test("is the share of the time its pin was high in the last step", () => {
        const { board, clock } = boardWithClock();
        board.tick();
        board.setLedState(0, 1);
        clock.t = 4;
        board.setLedState(0, 0);
        clock.t = 16;
        board.tick();
        expect(board.getLedBrightness(0)).toBeCloseTo(0.25);
        // and the level, which a program reads, is that of the moment
        expect(board.getLedState(0)).toBe(0);
    });

    test("is full for an LED that stays on, and nothing for one that stays off", () => {
        const { board, clock } = boardWithClock();
        board.setLedState(1, 1);
        clock.t = 16;
        board.tick();
        clock.t = 32;
        board.tick();
        expect(board.getLedBrightness(1)).toBe(1);
        expect(board.getLedBrightness(2)).toBe(0);
    });

    test("is the PWM value of a pin with PWM", () => {
        const { board, clock } = boardWithClock();
        board.output("D3", "pwm", 51);
        clock.t = 16;
        board.tick();
        expect(board.brightness("D3")).toBeCloseTo(0.2);
    });

    test("is the level of the moment when the run stands still", () => {
        const { board, clock } = boardWithClock();
        board.tick();
        board.setLedState(0, 1);
        clock.t = 1;
        board.setLedState(0, 0);
        clock.t = 2;
        board.setLedState(0, 1);
        board.settle();
        expect(board.getLedBrightness(0)).toBe(1);
        board.setLedState(0, 0);
        board.settle();
        expect(board.getLedBrightness(0)).toBe(0);
    });

    test("LED 13 is the ninth LED; on the Dwenguino it is pin D13", () => {
        const { board } = boardWithClock();
        board.output("D13", "level", 1);
        board.settle();
        expect(board.getLedState(8)).toBe(1);
        expect(board.getLedBrightness(8)).toBe(1);
    });
});

describe("the built-in parts of each board", () => {
    test("the Dwenguino and the V3 have an LCD of two rows, eight LEDs, five buttons, a buzzer and two motors", () => {
        for (const key of ["dwenguino", "dwenguino_v3"]) {
            const board = new BoardState(key);
            expect(board.lcdRows).toBe(2);
            for (const part of ["lcd", "motors", "buttons", "buzzer", "leds"]) {
                expect(board.has(part)).toBe(true);
            }
            expect(board.has("rgbLed")).toBe(false);
            expect(board.getRgbLed()).toBe(null);
        }
    });

    test("the Halberd has one RGB LED, and every LED name lights its green", () => {
        const { board } = boardWithClock("halberd");
        for (const part of ["lcd", "motors", "buttons", "buzzer", "leds"]) {
            expect(board.has(part)).toBe(false);
        }
        expect(board.has("rgbLed")).toBe(true);
        board.setLedState(5, 1);
        board.output("RGB_1_R", "pwm", 255);
        board.settle();
        expect(board.getRgbLed()).toEqual([1, 1, 0]);
        expect(board.getLedBrightness(5)).toBe(0); // it has no row of LEDs
    });

    test("the Halberd has four servo connectors, the Dwenguino two", () => {
        const halberd = new BoardState("halberd");
        halberd.setServoAngle(4, 70);
        expect(halberd.getServoAngle(4)).toBe(70);
        expect(halberd.signalOn("D0", "servo")).toBe(70); // SERVO_4 is D0 on the Halberd
        const dwenguino = new BoardState("dwenguino");
        dwenguino.setServoAngle(2, 30);
        dwenguino.setServoAngle(4, 70);
        expect(dwenguino.getServoAngle(2)).toBe(30);
        expect(dwenguino.getServoAngle(4)).toBe(0);
    });

    test("the buzzer plays the tone on the pin BUZZER", () => {
        const board = new BoardState();
        board.output("BUZZER", "tone", 440);
        expect(board.getTonePlaying()).toBe(440);
        board.output("BUZZER", "tone", 0);
        expect(board.getTonePlaying()).toBe(0);
        board.output("D5", "tone", 880);
        expect(board.getTonePlaying()).toBe(0);
        expect(board.signalOn("D5", "tone")).toBe(880);
    });

    test("the backlight of the LCD is on or off; another value is an error of the program", () => {
        const board = new BoardState();
        expect(board.getBackLightStatus()).toBe(0);
        board.setBacklight(1);
        expect(board.getBackLightStatus()).toBe(1);
        expect(() => board.setBacklight(2)).toThrow(BoardState.errors.backlight);
    });

    test("the LCD keeps sixteen characters per row", () => {
        const board = new BoardState();
        board.setLcdContent(1, "a text that is too long for a row");
        expect(board.getLcdContent(1)).toBe("a text that is t");
        expect(board.getLcdContent(0)).toBe(" ".repeat(16));
        board.setLcdContent(2, "not on the screen");
        expect(board.getLcdContent(2)).toBe(" ".repeat(16));
    });

    test("the motor speed is kept between -255 and 255", () => {
        const board = new BoardState();
        board.setMotorSpeed(1, 400);
        board.setMotorSpeed(2, -400);
        expect(board.getMotorSpeed(1)).toBe(255);
        expect(board.getMotorSpeed(2)).toBe(-255);
    });

    test("motor 3 is an error of the program on every board", () => {
        for (const key of ["dwenguino", "dwenguino_v3", "halberd"]) {
            expect(() => new BoardState(key).setMotorSpeed(3, 100)).toThrow(BoardState.errors.motorNumber);
        }
    });

    test("a motor on a board without motors does nothing, with a note", () => {
        const board = new BoardState("halberd");
        board.setMotorSpeed(1, 200);
        board.setMotorSpeed(2, 200);
        expect(board.getMotorSpeed(1)).toBe(0);
        expect(board.getNotes()).toEqual([{ id: "missingPart", part: "motors" }]);
    });

    test("a button writes to its pin only when it changes", () => {
        const board = new BoardState();
        board.output("SW_N", "level", 0);
        board.setButtonState(0, 1); // not pressed, as it was
        expect(board.input("SW_N")).toBe(0);
        board.setButtonState(0, 0);
        board.setButtonState(0, 1);
        expect(board.input("SW_N")).toBe(1);
    });
});

describe("another board", () => {
    test("starts in its first state", () => {
        const board = new BoardState("dwenguino");
        board.setLcdContent(0, "hello");
        board.setMotorSpeed(1, 100);
        board.output("D5", "level", 1);
        board.setBoard("halberd");
        expect(board.boardKey).toBe("halberd");
        expect(board.lcdRows).toBe(0);
        expect(board.getMotorSpeed(1)).toBe(0);
        expect(board.getIoPinState("D5")).toBe(0);
        expect(board.getNotes()).toEqual([]);
    });
});

describe("sonars and the values of a scenario", () => {
    test("the scenario's sonar and its distance survive a reset of the board: a program reads it from its first instruction", () => {
        const board = new BoardState();
        expect(board.getScenarioSonarDistance()).toBe(0);
        board.setScenarioSonarDistance(55);
        expect(board.getSonarDistance(11, 12)).toBe(55);
        board.resetBoard();
        expect(board.getSonarDistance(11, 12)).toBe(55);
        board.setScenarioSonarDistance(null);
        board.resetBoard();
        expect(board.getSonarDistance(11, 12)).toBe(0);
    });

    test("without a sonar of the scenario, a sonar part is read on the pin of its echo", () => {
        const board = new BoardState();
        board.setScenarioSonarDistance(null);
        board.setSonarDistance("SONAR_1_TRIG", "SONAR_1_ECHO", 30);
        expect(board.getSonarDistance("A1", "A0")).toBe(30); // the same pins by another name
        expect(board.getSonarDistance("SONAR_2_TRIG", "SONAR_2_ECHO")).toBe(0);
    });

    test("a value of a scenario's own part is kept by name and cleared by a reset", () => {
        const board = new BoardState();
        expect(board.getScenarioValue("stepper0")).toBe(0);
        board.setScenarioValue("stepper0", 12);
        expect(board.getScenarioValue("stepper0")).toBe(12);
        board.resetBoard();
        expect(board.getScenarioValue("stepper0")).toBe(0);
    });
});
