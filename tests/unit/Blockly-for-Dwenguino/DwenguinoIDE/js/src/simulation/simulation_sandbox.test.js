/**
 * @jest-environment jsdom
 */

import { expect, test } from "@jest/globals";
import BoardState from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/board_state.ts";
import SimulationSandbox from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/simulation_sandbox.js";

test("the program gets the functions the blocks call, bound to the sandbox", () => {
    const board = new BoardState();
    const functions = new SimulationSandbox(board).programFunctions();
    for (const name of ["digitalWrite", "digitalRead", "analogRead", "setLeds", "tone", "noTone", "startDcMotor",
        "servoWithPin", "continuousServoWithPin", "sonar", "writeLcd", "clearLcd", "rgbLed", "mathRandomInt"]) {
        expect(typeof functions[name]).toBe("function");
    }
    const startDcMotor = functions.startDcMotor; // called without the sandbox in front of it
    startDcMotor(1, 200);
    expect(board.getMotorSpeed(1)).toBe(200);
});

test("the program does not get the sandbox's own machinery, nor a wait", () => {
    const functions = new SimulationSandbox(new BoardState()).programFunctions();
    for (const name of ["constructor", "setCurrentScenario", "programFunctions", "_seededRandom", "_callScenario", "sleep", "boardState", "scenarioFunctions"]) {
        expect(Object.keys(functions)).not.toContain(name);
    }
});

test("the scenario's sonar is read on the pins the sonar block names", () => {
    const board = new BoardState();
    const sandbox = new SimulationSandbox(board);
    board.setScenarioSonarDistance(41.8);
    expect(sandbox.sonar(11, 12)).toBe(42);
    expect(sandbox.sonar("A1", "A0")).toBe(42);
    expect(sandbox.sonar("SONAR_2_TRIG", "SONAR_2_ECHO")).toBe(42);
});

test("without a sonar of the scenario, a sonar part is read on its own pins", () => {
    const board = new BoardState();
    const sandbox = new SimulationSandbox(board);
    board.setScenarioSonarDistance(null);
    board.setSonarDistance("SONAR_1_TRIG", "SONAR_1_ECHO", 30);
    board.setSonarDistance("SONAR_2_TRIG", "SONAR_2_ECHO", 70);
    expect(sandbox.sonar("SONAR_1_TRIG", "SONAR_1_ECHO")).toBe(30);
    expect(sandbox.sonar("SONAR_2_TRIG", "SONAR_2_ECHO")).toBe(70);
});

test("a motor that does not exist is an error with a known text", () => {
    const sandbox = new SimulationSandbox(new BoardState());
    expect(() => sandbox.startDcMotor(3, 100)).toThrow(BoardState.errors.motorNumber);
    expect(() => sandbox.startDcMotor(1, 100)).not.toThrow();
});

test("a text for an LCD row that does not exist is on the last row, as on the board, with a note", () => {
    const board = new BoardState();
    const sandbox = new SimulationSandbox(board);
    sandbox.writeLcd("first", 0, 0);
    sandbox.writeLcd("hello", 2, 3);
    expect(board.getLcdContent(0).trim()).toBe("first");
    expect(board.getLcdContent(1)).toBe("   hello        ");
    expect(board.getNotes()).toEqual([{ id: "lcdRow", row: 2, rows: 2 }]);
    sandbox.writeLcd("again", 2, 0);
    sandbox.writeLcd("row 1", 1, 0);
    expect(board.getNotes().length).toBe(1); // the same note once per run
});

test("the LCD blocks do nothing on a board without an LCD, with a note", () => {
    const board = new BoardState("halberd");
    const sandbox = new SimulationSandbox(board);
    sandbox.clearLcd();
    sandbox.writeLcd("hello", 0, 0);
    expect(board.getLcdContent(0).trim()).toBe("");
    expect(board.getBackLightStatus()).toBe(0);
    expect(board.getNotes()).toEqual([{ id: "missingPart", part: "lcd" }]);
});

test("writing on the LCD turns its backlight on", () => {
    const board = new BoardState();
    new SimulationSandbox(board).writeLcd("hello", 0, 0);
    expect(board.getBackLightStatus()).toBe(1);
    expect(board.getNotes()).toEqual([]);
});

test("a digital write takes HIGH and LOW, a number or true and false", () => {
    const board = new BoardState();
    const sandbox = new SimulationSandbox(board);
    for (const [value, level] of [["HIGH", 1], ["LOW", 0], [1, 1], [0, 0], [true, 1], [false, 0], ["1", 1], ["0", 0]]) {
        sandbox.digitalWrite("D5", value);
        expect(sandbox.digitalRead("D5")).toBe(level);
    }
});

test("an analog write is a value between off and on only on a pin with PWM, as on the board", () => {
    const board = new BoardState("dwenguino");
    const sandbox = new SimulationSandbox(board);
    sandbox.analogWrite("D3", 100);
    expect(board.signalOn("D3", "pwm")).toBe(100);
    sandbox.analogWrite("D13", 100); // no PWM on the Dwenguino: low below 128
    expect(board.signalOn("D13", "level")).toBe(0);
    sandbox.analogWrite("D13", 200);
    expect(board.signalOn("D13", "level")).toBe(1);
    sandbox.analogWrite("D3", 999);
    expect(board.signalOn("D3", "pwm")).toBe(255);

    const v3 = new BoardState("dwenguino_v3"); // every GPIO of the V3 has PWM
    new SimulationSandbox(v3).analogWrite("D13", 100);
    expect(v3.signalOn("D13", "pwm")).toBe(100);
});

test("a tone plays on the pin it is given; the buzzer is the pin BUZZER", () => {
    const board = new BoardState();
    const sandbox = new SimulationSandbox(board);
    sandbox.tone("BUZZER", 440);
    expect(board.getTonePlaying()).toBe(440);
    sandbox.tone("D5", 880);
    expect(board.signalOn("D5", "tone")).toBe(880);
    expect(board.getTonePlaying()).toBe(440);
    sandbox.noTone("BUZZER");
    expect(board.getTonePlaying()).toBe(0);
});

test("a pin can be named by an old pin number", () => {
    const board = new BoardState();
    const sandbox = new SimulationSandbox(board);
    sandbox.digitalWrite(13, 1);
    expect(board.signalOn("LED13", "level")).toBe(1);
    sandbox.servoWithPin(40, 90);
    expect(board.getServoAngle(1)).toBe(90);
});

test("the servo blocks of the board's connectors and of a pin are the same servo", () => {
    const board = new BoardState();
    const sandbox = new SimulationSandbox(board);
    sandbox.servo(1, 200);
    expect(board.getServoAngle(1)).toBe(180);
    sandbox.servoWithPin("SERVO_1", 45);
    expect(board.getServoAngle(1)).toBe(45);
});

test("setLeds sets the eight LEDs from the bits of a number", () => {
    const board = new BoardState();
    new SimulationSandbox(board).setLeds(0b10000101);
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((i) => board.getLedState(i))).toEqual([1, 0, 1, 0, 0, 0, 0, 1]);
});

test("an RGB LED gets its three values on its three pins", () => {
    const board = new BoardState("dwenguino_v3");
    new SimulationSandbox(board).rgbLed(["RGB_1_R", "RGB_1_G", "RGB_1_B"], [255, 128, 0]);
    expect(board.signalOn("D11", "pwm")).toBe(255);
    expect(board.signalOn("D14", "pwm")).toBe(128);
    expect(board.signalOn("D15", "pwm")).toBe(0);
});

// ------------------------------------------------------------------------------------------
// The functions a scenario adds (A12.4)
// ------------------------------------------------------------------------------------------

const conveyor = { name: "conveyor", functions: ["rgbColorSensor", "ledStrip"] };
const plotter = { name: "plotter", functions: ["changeColor"], offered: () => false };
const owners = () => new Map([["rgbColorSensor", conveyor], ["ledStrip", conveyor], ["changeColor", plotter]]);

test("the program gets every function a scenario adds, next to the board's", () => {
    const functions = new SimulationSandbox(new BoardState(), owners()).programFunctions();
    for (const name of ["rgbColorSensor", "ledStrip", "changeColor", "digitalWrite"]) {
        expect(typeof functions[name]).toBe("function");
    }
});

test("a function of the scenario that is shown is called, with what the program gave", () => {
    const board = new BoardState();
    const sandbox = new SimulationSandbox(board, owners());
    const functions = sandbox.programFunctions();
    const calls = [];
    sandbox.setCurrentScenario({ rgbColorSensor: (pin) => { calls.push(pin); return 255; }, ledStrip: () => {} });
    expect(functions.rgbColorSensor("A3")).toBe(255);
    expect(calls).toEqual(["A3"]);
    expect(board.getNotes()).toEqual([]);
});

test("in another scenario such a function does nothing and gives 0, and a note names its scenario once", () => {
    const board = new BoardState();
    const sandbox = new SimulationSandbox(board, owners());
    const functions = sandbox.programFunctions();
    sandbox.setCurrentScenario({});
    expect(functions.rgbColorSensor("A3")).toBe(0);
    expect(functions.ledStrip([1, 2, 3, 4, 5])).toBe(0);
    expect(functions.rgbColorSensor("A4")).toBe(0);
    expect(board.getNotes()).toEqual([{ id: "otherScenario", scenario: "conveyor" }]);
});

test("a function of a scenario the user cannot choose gives a note without a scenario", () => {
    const board = new BoardState();
    const sandbox = new SimulationSandbox(board, owners());
    sandbox.programFunctions().changeColor("#ff0000");
    expect(board.getNotes()).toEqual([{ id: "otherScenario", scenario: null }]);
});

test("the functions follow the scenario that is shown", () => {
    const board = new BoardState();
    const sandbox = new SimulationSandbox(board, owners());
    const functions = sandbox.programFunctions(); // the program keeps these for the whole page
    sandbox.setCurrentScenario({ rgbColorSensor: () => 7, ledStrip: () => {} });
    expect(functions.rgbColorSensor("A3")).toBe(7);
    sandbox.setCurrentScenario();
    expect(functions.rgbColorSensor("A3")).toBe(0);
});

test("a scenario cannot add a function the board has", () => {
    const sandbox = new SimulationSandbox(new BoardState(), new Map([["digitalWrite", conveyor]]));
    expect(() => sandbox.programFunctions()).toThrow(/digitalWrite/);
});
