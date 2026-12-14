/**
 * @jest-environment jsdom
 */

import { describe, expect, jest, test } from "@jest/globals";
import DwenguinoBoardSimulation from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/dwenguino_board_simulation.js";
import BoardState from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/board_state.ts";
import { getAudioContext } from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/utilities/audio.js";

beforeAll(() => {
    global.DwenguinoBlocklyLanguageSettings = {
        translateFrom: () => "distance",
    };
});

test("Wall sonar value is rounded to no decimals", () => {
    document.body.innerHTML = '<div id="sim_container"></div>';

    const board = new BoardState();
    board.setScenarioSonarDistance(41.8);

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


/** The picture of a board on the page, with that board. */
function boardPicture(key = "dwenguino") {
    document.body.innerHTML = '<div id="sim_container"></div>';
    const board = new BoardState(key);
    const clock = { t: 0 };
    board.setClock(() => clock.t);
    // The states of the five buttons as the board has them: N, E, C, W, S... by index.
    const buttons = new Proxy([], { get: (target, index) => board.getButtonState(Number(index)) });
    global.DwengoUI = { t: (id) => id };
    const simulation = new DwenguinoBoardSimulation(null);
    simulation.initSimulationState(board);
    simulation.initSimulationDisplay('sim_container');
    return { simulation, board, buttons, clock };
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
    expect(board.getScenarioSonarDistance()).toBe(120);
    expect(board.getSonarDistance("A1", "A0")).toBe(120);

    simulation.resetScenario();
    board.resetBoard();
    expect(board.getScenarioSonarDistance()).toBe(0);
    simulation.updateScenarioDisplay(board);
    simulation.updateScenarioState(board);
    expect(board.getScenarioSonarDistance()).toBe(120);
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
    board.output("BUZZER", "tone", 440);

    simulation.updateScenarioDisplay(board);
    expect(audio.sounding.length).toBe(0); // the sound is off at first

    simulation.muteClickHandler();
    expect(audio.sounding.map((oscillator) => oscillator.frequency.value)).toEqual([440]);

    simulation.setIsSimulationRunning(false); // Pause
    expect(audio.sounding.length).toBe(0);

    simulation.setIsSimulationRunning(true);
    simulation.updateScenarioDisplay(board);
    expect(audio.sounding.length).toBe(1);

    board.output("BUZZER", "tone", 880);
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

describe("the picture is of the board that is selected", () => {
    const has = (id) => document.getElementById(id) !== null;

    test("the Dwenguino and the V3: an LCD of two rows, eight LEDs and LED 13, five buttons, a sound button", () => {
        for (const key of ["dwenguino", "dwenguino_v3"]) {
            boardPicture(key);
            expect(document.getElementById("sim_board").className).toBe("sim_board_" + key);
            expect(document.querySelectorAll(".sim_lcd").length).toBe(2);
            expect(document.querySelectorAll("#sim_lights .sim_light").length).toBe(8);
            // LED 0 is the one on the right
            expect(document.querySelector("#sim_lights .sim_light:last-child").id).toBe("sim_light_0");
            for (const id of ["sim_light_13", "sim_button_N", "sim_button_E", "sim_button_S", "sim_button_W", "sim_button_C", "db_simulator_mute"]) {
                expect(has(id)).toBe(true);
            }
            expect(has("sim_rgb_led")).toBe(false);
        }
    });

    test("the Halberd: one RGB LED, and no LCD, LEDs, buttons or sound button", () => {
        const { simulation, board } = boardPicture("halberd");
        expect(document.getElementById("sim_board").className).toBe("sim_board_halberd");
        expect(has("sim_rgb_led")).toBe(true);
        for (const id of ["sim_lcds", "sim_lights", "sim_light_13", "sim_buttons", "sim_button_N", "db_simulator_mute"]) {
            expect(has(id)).toBe(false);
        }
        // and it is drawn, reset and updated without the parts it lacks
        simulation.setIsSimulationRunning(true);
        simulation.updateScenario(board);
        simulation.resetScenario();
    });

    test("the RGB LED of the Halberd shows the colour its three pins give", () => {
        const { simulation, board } = boardPicture("halberd");
        const led = document.getElementById("sim_rgb_led");
        simulation.updateScenarioDisplay(board);
        expect(led.className).toBe("sim_rgb_led sim_rgb_led_off");

        board.output("RGB_1_R", "pwm", 255);
        board.output("LED3", "level", 1); // every LED name is the green of this LED
        board.settle();
        simulation.updateScenarioDisplay(board);
        expect(led.className).toBe("sim_rgb_led sim_rgb_led_on");
        expect(led.style.backgroundColor).toBe("rgb(255, 255, 0)");

        simulation.resetScenario();
        expect(led.className).toBe("sim_rgb_led sim_rgb_led_off");
    });

    test("a buzzer the board does not have makes no sound", () => {
        const { simulation, board } = boardPicture("halberd");
        const audio = fakeAudio();
        simulation.audiocontext = audio;
        simulation.muted = false;
        simulation.setIsSimulationRunning(true);
        board.output("BUZZER", "tone", 440); // on the Halberd this name is a spare pin
        simulation.updateScenarioDisplay(board);
        expect(audio.sounding.length).toBe(0);
    });
});

describe("the LEDs of the board", () => {
    test("are on or off as their pins are", () => {
        const { simulation, board } = boardPicture();
        board.setLedState(3, 1);
        board.output("D13", "level", 1);
        board.settle();
        simulation.updateScenarioDisplay(board);
        expect(document.getElementById("sim_light_3").className).toBe("sim_light sim_light_on");
        expect(document.getElementById("sim_light_3").style.backgroundColor).toBe("");
        expect(document.getElementById("sim_light_13").className).toBe("sim_light sim_light_on");
        expect(document.getElementById("sim_light_2").className).toBe("sim_light sim_light_off");
    });

    test("are dim when their pin is high for a part of the time", () => {
        const { simulation, board, clock } = boardPicture();
        board.tick();
        board.setLedState(0, 1);
        clock.t = 4;
        board.setLedState(0, 0);
        clock.t = 16;
        board.tick();
        simulation.updateScenarioDisplay(board);
        const led = document.getElementById("sim_light_0");
        expect(led.className).toBe("sim_light sim_light_on");
        // a quarter of the time: between the colour of off and that of on
        expect(led.style.backgroundColor).toBe("rgb(185, 34, 34)");

        clock.t = 32;
        board.tick();
        simulation.updateScenarioDisplay(board);
        expect(led.className).toBe("sim_light sim_light_off");
        expect(led.style.backgroundColor).toBe("");
    });
});

test("the board picture takes the audio context of the page, and the page has one", () => {
    let made = 0;
    globalThis.AudioContext = class {
        constructor() { made++; this.state = "running"; }
    };
    try {
        const first = boardPicture().simulation;
        const second = boardPicture().simulation;
        first.initAudioContext();
        second.initAudioContext();
        expect(first.audiocontext).toBe(second.audiocontext);
        expect(first.audiocontext).toBe(getAudioContext());
        expect(made).toBe(1);
    } finally {
        delete globalThis.AudioContext;
    }
});
