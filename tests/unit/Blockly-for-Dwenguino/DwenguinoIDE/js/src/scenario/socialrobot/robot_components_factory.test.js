/**
 * @jest-environment jsdom
 *
 * The parts of the social robot on the simulated board (REFACTORING_PLAN.md, A12.3): each part
 * reads the signal of its kind from its pin, and a part that senses something puts its value on
 * its pin.
 */
import { beforeAll, describe, expect, jest, test } from "@jest/globals";
import BoardState from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/board_state.ts";

let RobotComponentsFactory;
let TypesEnum;

beforeAll(async () => {
    // What the IDE page gives the scenario's code.
    global.settings = { basepath: "/" };
    global.DwengoUI = { t: (id) => id, showDialog: jest.fn() };
    global.ResizeSensor = class {};
    ({ RobotComponentsFactory, TypesEnum } = await import("../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/socialrobot/robot_components_factory.js"));
});

/** A factory with these parts as its robot; it draws nothing. */
function robotOf(parts) {
    const factory = Object.create(RobotComponentsFactory.prototype);
    factory._robot = parts;
    return factory;
}

/** A part that keeps what the factory tells it. */
function part(type, pins, more = {}) {
    return {
        _state: 0,
        _stateUpdated: false,
        getType: () => type,
        getPin: (name = "digitalPin") => pins[name],
        getPins: () => pins,
        getState() { return this._state; },
        setState(state) { this._state = state; },
        isStateUpdated() { return this._stateUpdated; },
        ...more,
    };
}

function servoPart(pin) {
    return part(TypesEnum.SERVO, { digitalPin: pin }, {
        angle: 0,
        getAngle() { return this.angle; },
        setAngle(angle) { this.angle = angle; },
        setPrevAngle() {},
    });
}

/** A board with a clock the test moves. */
function boardWithClock(key = "dwenguino") {
    const board = new BoardState(key);
    const clock = { t: 0 };
    board.setClock(() => clock.t);
    return { board, clock };
}

describe("a servo of the robot", () => {
    test("follows the servo signal on its pin, also under another name of that pin", () => {
        const { board } = boardWithClock();
        const servo = servoPart("SERVO_3");
        board.output("D19", "servo", 120); // SERVO_3 is D19 on the Dwenguino
        robotOf([servo]).updateScenarioState(board);
        expect(servo.angle).toBe(120);
    });

    test("stays where it is when its pin has another kind of signal, or none", () => {
        const { board } = boardWithClock();
        const servo = servoPart("SERVO_1");
        const robot = robotOf([servo]);
        board.output("SERVO_1", "servo", 45);
        robot.updateScenarioState(board);
        board.output("SERVO_1", "level", 1);
        robot.updateScenarioState(board);
        expect(servo.angle).toBe(45);
        board.resetBoard();
        robot.updateScenarioState(board);
        expect(servo.angle).toBe(45); // the scenario's reset puts it back, not the board
    });

    test("a continuous servo stands still without a servo signal", () => {
        const { board } = boardWithClock();
        const servo = part(TypesEnum.CONTINUOUSSERVO, { digitalPin: "SERVO_5" }, {
            speed: 0,
            getSpeed() { return this.speed; },
            setSpeed(speed) { this.speed = speed; },
            setPrevSpeed() {},
            startInnerLoop() {},
        });
        const robot = robotOf([servo]);
        board.output("SERVO_5", "servo", -80);
        robot.updateScenarioState(board);
        expect(servo.speed).toBe(-80);
        board.resetBoard();
        robot.updateScenarioState(board);
        expect(servo.speed).toBe(0);
    });
});

describe("the lights of the robot", () => {
    test("an LED is on when its pin is high, and off for a pin that only a part drives", () => {
        const { board } = boardWithClock();
        const led = part(TypesEnum.LED, { digitalPin: "LED3" });
        const robot = robotOf([led]);
        board.output("LED3", "level", 1);
        board.settle();
        robot.updateScenarioState(board);
        expect(led.getState()).toBe(1);
        board.output("LED3", "level", 0);
        board.settle();
        robot.updateScenarioState(board);
        expect(led.getState()).toBe(0);
    });

    test("an RGB LED gets 0 to 255 per colour: from a PWM value, and fully on for a pin that is high", () => {
        const { board, clock } = boardWithClock();
        const led = part(TypesEnum.RGBLED, { redPin: "RGB_1_R", greenPin: "RGB_1_G", bluePin: "RGB_1_B" });
        const robot = robotOf([led]);
        board.output("RGB_1_R", "pwm", 51);
        board.output("RGB_1_G", "level", 1);
        clock.t = 16;
        board.tick();
        robot.updateScenarioState(board);
        expect(led.getState()).toEqual([51, 255, 0]);
    });

    test("an LED matrix gets the data of its data pin, and nothing before the program sends any", () => {
        const { board } = boardWithClock();
        const matrix = part(TypesEnum.LEDMATRIX, {}, { getDataPin: () => "MATRIX_1_D" });
        const robot = robotOf([matrix]);
        robot.updateScenarioState(board);
        expect(matrix.getState()).toBe(0);
        const data = { dataType: "display", data: [1, 2, 3, 4] };
        board.output("MATRIX_1_D", "data", data);
        robot.updateScenarioState(board);
        expect(matrix.getState()).toBe(data);
    });
});

describe("a part of the robot that senses something", () => {
    test("puts its value on its pin when it changes, and again after a reset of the board", () => {
        const { board } = boardWithClock();
        const button = part(TypesEnum.BUTTON, { digitalPin: "D5" });
        const robot = robotOf([button]);
        robot.updateScenarioState(board);
        expect(board.inputOn("D5")).toBe(0);

        button._state = 1;
        button._stateUpdated = true;
        robot.updateScenarioState(board);
        expect(board.input("D5")).toBe(1);
        expect(button._stateUpdated).toBe(false);

        board.resetBoard();
        expect(board.inputOn("D5")).toBe(null);
        robot.updateScenarioState(board);
        expect(board.input("D5")).toBe(1);
    });

    test("does not write over what the program put on the pin while its value stays the same", () => {
        const { board } = boardWithClock();
        const touch = part(TypesEnum.TOUCH, { digitalPin: "D7" });
        const robot = robotOf([touch]);
        robot.updateScenarioState(board);
        board.output("D7", "level", 1);
        robot.updateScenarioState(board);
        expect(board.getIoPinState("D7")).toBe(1);
    });

    test("a program that also writes to its pin gets a note", () => {
        const { board } = boardWithClock();
        const robot = robotOf([part(TypesEnum.PIR, { digitalPin: "D7" })]);
        robot.updateScenarioState(board);
        board.input("D7");
        board.output("D7", "level", 1);
        expect(board.getNotes().map((note) => note.id)).toEqual(["sharedPin"]);
    });

    test("a sonar gives its distance to the sonar block with its pins, under any name of those pins", () => {
        const { board } = boardWithClock();
        board.setScenarioSonarDistance(null); // as the runner does for a scenario without a sonar of its own
        const sonar = part(TypesEnum.SONAR, { triggerPin: "SONAR_1_TRIG", echoPin: "SONAR_1_ECHO" });
        sonar._state = 37;
        const robot = robotOf([sonar]);
        robot.updateScenarioState(board);
        expect(board.sonar("A1", "A0")).toBe(37);
        board.resetBoard();
        robot.updateScenarioState(board);
        expect(board.sonar("SONAR_1_TRIG", "SONAR_1_ECHO")).toBe(37);
        expect(board.getNotes()).toEqual([]);
    });
});

describe("the buzzer and the LCD of the robot", () => {
    test("the buzzer plays the tone of the pin BUZZER", () => {
        const { board } = boardWithClock();
        const buzzer = part(TypesEnum.BUZZER, { digitalPin: "BUZZER" }, { tone: 0, setTone(tone) { this.tone = tone; } });
        board.output("BUZZER", "tone", 440);
        robotOf([buzzer]).updateScenarioState(board);
        expect(buzzer.tone).toBe(440);
    });

    test("the LCD shows the two rows of the board, and empty rows on a board without an LCD", () => {
        const lcd = part(TypesEnum.LCD, {}, { rows: [], setState(row0, row1) { this.rows = [row0, row1]; } });
        const { board } = boardWithClock();
        board.setLcdContent(0, "hello");
        robotOf([lcd]).updateScenarioState(board);
        expect(lcd.rows).toEqual(["hello", " ".repeat(16)]);
        robotOf([lcd]).updateScenarioState(new BoardState("halberd"));
        expect(lcd.rows).toEqual([" ".repeat(16), " ".repeat(16)]);
    });
});

describe("the pins a new part gets", () => {
    test("are pins of the board that is selected", () => {
        const before = globalThis.DwenguinoPins;
        const factory = robotOf([part(TypesEnum.SERVO, { digitalPin: "SERVO_0" })]);
        const newPart = { getAllPossiblePins: () => ["SERVO_4", "SERVO_5", "SERVO_6"] };
        try {
            // On the Halberd SERVO_4 is the pin of SERVO_0, which the robot uses.
            globalThis.DwenguinoPins = { getBoardKey: () => "halberd" };
            expect(factory.freePins(newPart, ["digitalPin"], [["SERVO_4"], ["SERVO_5"]])).toEqual({ digitalPin: "SERVO_5" });
            // The Dwenguino has no SERVO_0, and its SERVO_4 is free.
            globalThis.DwenguinoPins = { getBoardKey: () => "dwenguino" };
            expect(factory.freePins(newPart, ["digitalPin"], [["SERVO_4"], ["SERVO_5"]])).toEqual({ digitalPin: "SERVO_4" });
        } finally {
            globalThis.DwenguinoPins = before;
        }
    });
});
