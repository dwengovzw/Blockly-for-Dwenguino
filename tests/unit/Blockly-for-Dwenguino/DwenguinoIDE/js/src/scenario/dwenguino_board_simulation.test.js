/**
 * @jest-environment jsdom
 */

import { expect, jest } from "@jest/globals";
import DwenguinoBoardSimulation from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/dwenguino_board_simulation.js";

beforeAll(() => {
    global.DwenguinoBlocklyLanguageSettings = {
        translateFrom: () => "distance",
    };
});

test("Wall sonar value is rounded to no decimals", () => {
    document.body.innerHTML = '<div id="sim_container"></div>';

    const board = {
        getScenarioSonarDistance: jest.fn(() => 41.8),
        getButtonState: jest.fn(() => 1),
        getTonePlaying: jest.fn(() => 0),
        getBackLightStatus: jest.fn(() => 1),
        getLcdContent: jest.fn(() => ""),
        getLedState: jest.fn(() => 0),
    };

    const simulation = new DwenguinoBoardSimulation(null);
    simulation.setUseSonarSlider(false);
    simulation.initSimulationDisplay('sim_container');
    // The sonar value is only shown while a simulation runs
    simulation.setIsSimulationRunning(true);
    simulation.updateScenarioDisplay(board);

    const input = document.getElementById('sonar_input');
    expect(input).not.toBeNull();
    expect(input.value).toBe('42');
});


/** A board picture on the page, with a board that remembers what the picture tells it. */
function boardPicture() {
    document.body.innerHTML = '<div id="sim_container"></div>';
    const buttons = [1, 1, 1, 1, 1];
    const board = {
        sonar: null,
        tone: 0,
        setButtonState: (index, state) => { buttons[index] = state; },
        getButtonState: (index) => buttons[index],
        setScenarioSonarDistance(distance) { this.sonar = distance; },
        getScenarioSonarDistance() { return this.sonar === null ? 0 : this.sonar; },
        getTonePlaying() { return this.tone; },
        getBackLightStatus: () => 0,
        getLcdContent: () => "",
        getLedState: () => 0,
    };
    global.DwengoUI = { t: (id) => id };
    const simulation = new DwenguinoBoardSimulation(null);
    simulation.initSimulationDisplay('sim_container');
    return { simulation, board, buttons };
}

const pointer = (id, type) => document.getElementById(id).dispatchEvent(new Event(type, { bubbles: true }));

test("a board button is pressed while the pointer is down, also when no program runs", () => {
    const { simulation, board, buttons } = boardPicture();
    pointer("sim_button_N", "pointerdown");
    simulation.updateScenarioState(board);
    expect(buttons[0]).toBe(0);
    expect(document.getElementById("sim_button_N").className).toContain("sim_button_pushed");

    pointer("sim_button_N", "pointerup");
    simulation.updateScenarioState(board);
    expect(buttons[0]).toBe(1);
    expect(document.getElementById("sim_button_N").className).not.toContain("sim_button_pushed");
});

test("a board button is released when the pointer is cancelled", () => {
    const { simulation, board, buttons } = boardPicture();
    simulation.setIsSimulationRunning(true);
    pointer("sim_button_C", "pointerdown");
    pointer("sim_button_C", "pointercancel");
    simulation.updateScenarioState(board);
    expect(buttons[2]).toBe(1);
});

test("while paused or stepping a click switches a board button, and it stays that way", () => {
    const { simulation, board, buttons } = boardPicture();
    simulation.setIsSimulationPaused(true);
    pointer("sim_button_S", "pointerdown");
    pointer("sim_button_S", "pointerup");
    simulation.updateScenarioState(board);
    expect(buttons[4]).toBe(0);

    pointer("sim_button_S", "pointerdown");
    pointer("sim_button_S", "pointerup");
    simulation.updateScenarioState(board);
    expect(buttons[4]).toBe(1);
});

test("the sonar slider's distance goes to the board, free of pins, and is kept over a reset", () => {
    const { simulation, board } = boardPicture();
    simulation.sonarSlider.oncommit(120);
    simulation.updateScenarioState(board);
    expect(board.sonar).toBe(120);

    simulation.resetScenario();
    board.sonar = 0; // what a reset of the board does
    simulation.updateScenarioDisplay(board);
    simulation.updateScenarioState(board);
    expect(board.sonar).toBe(120);
});

test("the sonar is shown while a program was started: running and paused, not stopped", () => {
    const { simulation } = boardPicture();
    const shown = () => document.getElementById("sim_sonar").style.display !== "none";
    expect(shown()).toBe(false);
    simulation.setIsSimulationRunning(true);
    expect(shown()).toBe(true);
    simulation.setIsSimulationPaused(true);
    simulation.setIsSimulationRunning(false);
    expect(shown()).toBe(true);
    simulation.setIsSimulationPaused(false);
    expect(shown()).toBe(false);
});

/** A stand-in for the browser's sound: counts the tones that sound. */
function fakeAudio() {
    const audio = { sounding: [], destination: {}, currentTime: 0 };
    audio.createOscillator = () => {
        const oscillator = {
            frequency: { value: 0 },
            connect() {},
            disconnect() {},
            start() { audio.sounding.push(oscillator); },
            stop() { audio.sounding = audio.sounding.filter((other) => other !== oscillator); },
        };
        return oscillator;
    };
    return audio;
}

test("a tone sounds when the sound is on, stops on pause and comes back after it", () => {
    const { simulation, board } = boardPicture();
    const audio = fakeAudio();
    simulation.audiocontext = audio;
    simulation.setIsSimulationRunning(true);
    board.tone = 440;

    simulation.updateScenarioDisplay(board);
    expect(audio.sounding.length).toBe(0); // the sound is off at first

    simulation.muteClickHandler();
    expect(audio.sounding.map((oscillator) => oscillator.frequency.value)).toEqual([440]);

    simulation.setIsSimulationRunning(false); // Pause
    expect(audio.sounding.length).toBe(0);

    simulation.setIsSimulationRunning(true);
    simulation.updateScenarioDisplay(board);
    expect(audio.sounding.length).toBe(1);

    board.tone = 880;
    simulation.updateScenarioDisplay(board);
    expect(audio.sounding.map((oscillator) => oscillator.frequency.value)).toEqual([880]);
});

test("Stop leaves the sound as the user set it", () => {
    const { simulation, board } = boardPicture();
    simulation.audiocontext = fakeAudio();
    simulation.muteClickHandler();
    expect(simulation.muted).toBe(false);
    simulation.setIsSimulationRunning(false);
    simulation.resetScenario();
    expect(simulation.muted).toBe(false);
    expect(simulation.audiocontext.sounding.length).toBe(0);
});
