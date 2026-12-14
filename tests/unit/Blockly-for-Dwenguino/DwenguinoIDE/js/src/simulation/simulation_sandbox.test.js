/**
 * @jest-environment jsdom
 */

import { expect, test } from "@jest/globals";
import BoardState from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/board_state.js";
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
    for (const name of ["constructor", "setCurrentScenario", "programFunctions", "update", "_seededRandom", "sleep", "boardState"]) {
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

test("a motor that does not exist and an LCD row that does not exist are errors with a known text", () => {
    const sandbox = new SimulationSandbox(new BoardState());
    expect(() => sandbox.startDcMotor(3, 100)).toThrow(BoardState.errors.motorNumber);
    expect(() => sandbox.writeLcd("hello", 2, 0)).toThrow(BoardState.errors.lcdRow);
    expect(() => sandbox.startDcMotor(1, 100)).not.toThrow();
    expect(() => sandbox.writeLcd("hello", 1, 0)).not.toThrow();
});
