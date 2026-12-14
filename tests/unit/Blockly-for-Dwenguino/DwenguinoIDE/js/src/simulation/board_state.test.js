import { expect } from "@jest/globals";
import {jest} from '@jest/globals'
import BoardState from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/board_state";


test("Test get tone playing on pin", () => {
    let state = new BoardState();
    expect(state.getTonePlayingOnPin(1)).toBe(0);
});

test("the motor speed is kept between -255 and 255", () => {
    let state = new BoardState();
    state.setMotorSpeed(1, 400);
    state.setMotorSpeed(2, -400);
    expect(state.getMotorSpeed(1)).toBe(255);
    expect(state.getMotorSpeed(2)).toBe(-255);
});

test("the scenario's sonar survives a reset of the board as a sonar, at distance 0", () => {
    let state = new BoardState();
    expect(state.getScenarioSonarDistance()).toBe(0);
    state.setScenarioSonarDistance(55);
    expect(state.getSonarDistance(11, 12)).toBe(55);
    state.resetBoard();
    expect(state.getSonarDistance(11, 12)).toBe(0);
    state.setScenarioSonarDistance(null);
    state.setIoPinState(12, 7);
    expect(state.getSonarDistance(11, 12)).toBe(7);
});
