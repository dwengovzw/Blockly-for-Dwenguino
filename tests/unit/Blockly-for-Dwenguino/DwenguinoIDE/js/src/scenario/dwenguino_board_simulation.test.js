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
    global.DwengoUI = { t: (id) => id };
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
    // The states of the five buttons as the board has them, by index: N, W, C, E, S.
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
    expect(board.getScenarioSonarDistance()).toBe(120);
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


describe("the board by keyboard and for a screen reader (A12.5)", () => {
    const key = (id, type, name, more = {}) => {
        const event = new KeyboardEvent(type, { key: name, bubbles: true, cancelable: true, ...more });
        document.getElementById(id).dispatchEvent(event);
        return event;
    };

    test("the five buttons are buttons, in the order north, west, centre, east, south, each with its name", () => {
        boardPicture();
        const buttons = [...document.querySelectorAll("#sim_buttons button")];
        expect(buttons.map((button) => button.id)).toEqual(["sim_button_N", "sim_button_W", "sim_button_C", "sim_button_E", "sim_button_S"]);
        expect(buttons.map((button) => button.getAttribute("aria-label"))).toEqual(["N", "W", "C", "E", "S"].map((letter) => "simulator.button " + letter));
        expect(buttons.every((button) => button.getAttribute("aria-pressed") === "false" && button.type === "button")).toBe(true);
        // The reset button does nothing: it is not there for the keyboard or a screen reader.
        expect(document.getElementById("sim_button_reset").tagName).toBe("DIV");
        expect(document.getElementById("sim_button_reset").getAttribute("aria-hidden")).toBe("true");
    });

    test.each([" ", "Enter"])("the key '%s' holds a button down as long as the key is down", (name) => {
        const { simulation, board, buttons } = boardPicture();
        simulation.setIsSimulationRunning(true);
        const down = key("sim_button_E", "keydown", name);
        expect(down.defaultPrevented).toBe(true); // no scroll and no click
        simulation.updateScenarioState(board);
        expect(buttons[3]).toBe(0);
        expect(document.getElementById("sim_button_E").getAttribute("aria-pressed")).toBe("true");

        key("sim_button_E", "keydown", name, { repeat: true }); // the key repeats while it is held
        simulation.updateScenarioState(board);
        expect(buttons[3]).toBe(0);

        key("sim_button_E", "keyup", name);
        simulation.updateScenarioState(board);
        expect(buttons[3]).toBe(1);
        expect(document.getElementById("sim_button_E").getAttribute("aria-pressed")).toBe("false");
    });

    test("another key does not press a button, and is left to the page", () => {
        const { simulation, board, buttons } = boardPicture();
        expect(key("sim_button_N", "keydown", "Tab").defaultPrevented).toBe(false);
        expect(key("sim_button_N", "keydown", "a").defaultPrevented).toBe(false);
        simulation.updateScenarioState(board);
        expect(buttons[0]).toBe(1);
    });

    test("a button a key holds is released when the focus leaves it", () => {
        const { simulation, board, buttons } = boardPicture();
        key("sim_button_W", "keydown", " ");
        simulation.updateScenarioState(board);
        expect(buttons[1]).toBe(0);
        document.getElementById("sim_button_W").dispatchEvent(new FocusEvent("blur"));
        simulation.updateScenarioState(board);
        expect(buttons[1]).toBe(1);
        // the key that comes up later changes nothing
        key("sim_button_W", "keyup", " ");
        expect(document.getElementById("sim_button_W").getAttribute("aria-pressed")).toBe("false");
    });

    test("while paused a key switches a button, and it stays that way", () => {
        const { simulation, board, buttons } = boardPicture();
        simulation.setIsSimulationPaused(true);
        key("sim_button_C", "keydown", "Enter");
        key("sim_button_C", "keyup", "Enter");
        simulation.updateScenarioState(board);
        expect(buttons[2]).toBe(0);
        expect(document.getElementById("sim_button_C").getAttribute("aria-pressed")).toBe("true");
        key("sim_button_C", "keydown", "Enter");
        key("sim_button_C", "keyup", "Enter");
        simulation.updateScenarioState(board);
        expect(buttons[2]).toBe(1);
    });

    test("every light says which it is and whether it is on", () => {
        const { simulation, board } = boardPicture();
        const label = (id) => document.getElementById(id).getAttribute("aria-label");
        expect(document.getElementById("sim_light_5").getAttribute("role")).toBe("img");
        expect(label("sim_light_5")).toBe("simulator.led 5: simulator.lightOff");
        expect(label("sim_light_13")).toBe("simulator.led 13: simulator.lightOff");
        board.setLedState(5, 1);
        board.settle();
        simulation.updateScenarioDisplay(board);
        expect(label("sim_light_5")).toBe("simulator.led 5: simulator.lightOn");
        expect(label("sim_light_4")).toBe("simulator.led 4: simulator.lightOff");
        simulation.resetScenario();
        expect(label("sim_light_5")).toBe("simulator.led 5: simulator.lightOff");
    });

    test("the RGB LED of the Halberd says whether it is on", () => {
        const { simulation, board } = boardPicture("halberd");
        const led = document.getElementById("sim_rgb_led");
        expect(led.getAttribute("aria-label")).toBe("simulator.rgbled: simulator.lightOff");
        board.output("RGB_1_R", "pwm", 255);
        board.settle();
        simulation.updateScenarioDisplay(board);
        expect(led.getAttribute("aria-label")).toBe("simulator.rgbled: simulator.lightOn");
    });

    test("the picture and its screen are named groups", () => {
        boardPicture("dwenguino_v3");
        const picture = document.getElementById("sim_board");
        expect(picture.getAttribute("role")).toBe("group");
        expect(picture.getAttribute("aria-label")).toBeTruthy();
        expect(document.getElementById("sim_lcds").getAttribute("role")).toBe("group");
        expect(document.getElementById("sim_lcds").getAttribute("aria-label")).toBe("simulator.lcd");
    });

    test("the sound button is a button that says whether the buzzer is heard", () => {
        const { simulation } = boardPicture();
        simulation.audiocontext = fakeAudio();
        const button = document.getElementById("db_simulator_mute");
        expect(button.tagName).toBe("BUTTON");
        expect(button.getAttribute("aria-label")).toBe("simulator.buzzerSound");
        expect(button.getAttribute("aria-pressed")).toBe("false");
        button.click();
        expect(button.getAttribute("aria-pressed")).toBe("true");
        expect(button.className).toBe("fas fa-volume-up");
        button.click();
        expect(button.getAttribute("aria-pressed")).toBe("false");
        expect(button.className).toBe("fas fa-volume-mute");
    });

    test("the slider of the sonar has its text as its name", () => {
        boardPicture();
        for (const input of document.querySelectorAll("#sim_sonar_input input")) {
            const label = document.getElementById(input.getAttribute("aria-labelledby"));
            expect(label.textContent).toContain("simulator.distance");
        }
        expect(document.querySelectorAll("#sim_sonar_input input").length).toBe(2);
    });
});

describe("the text on the screen of the board", () => {
    test("is the board's two rows of sixteen places, and is written only when it changes", () => {
        const { simulation, board } = boardPicture();
        simulation.setIsSimulationRunning(true);
        board.setLcdContent(0, "Hello");
        simulation.updateScenarioDisplay(board);
        const row = document.getElementById("sim_lcd_row0");
        expect(row.textContent.replace(/\u2007/g, " ").trimEnd()).toBe("Hello");
        const node = row.firstChild;
        simulation.updateScenarioDisplay(board);
        expect(row.firstChild).toBe(node); // not written again
    });
});

describe("the size of the picture (A12.5)", () => {
    /** Stands in for the browser's ResizeObserver: keeps who watches, and can tell them of a change. */
    let observers;
    class FakeObserver {
        constructor(callback) { this.callback = callback; }
        observe(element) { this.element = element; observers.add(this); }
        disconnect() { observers.delete(this); }
    }
    beforeEach(() => { observers = new Set(); globalThis.ResizeObserver = FakeObserver; });
    afterEach(() => { delete globalThis.ResizeObserver; });

    /** Gives the pane of the picture a size (jsdom lays nothing out) and tells the picture of it. */
    const resize = (width, height) => {
        const view = document.getElementById("db_simulator_pane");
        Object.defineProperty(view, "clientWidth", { value: width, configurable: true });
        Object.defineProperty(view, "clientHeight", { value: height, configurable: true });
        observers.forEach((observer) => observer.callback());
        return { view, frame: view.querySelector(".sim_board_frame") };
    };

    test("the picture watches its pane, once, and stops when its scenario is left", () => {
        const { simulation } = boardPicture();
        expect(observers.size).toBe(1);
        expect([...observers][0].element.id).toBe("db_simulator_pane");
        document.getElementById("sim_container").innerHTML = "";
        simulation.initSimulationDisplay("sim_container");
        expect(observers.size).toBe(1);
        simulation.destroy();
        expect(observers.size).toBe(0);
        simulation.destroy(); // a second time does no harm
    });

    test("in a wide, low pane the sonar is next to the picture, which is as high as the pane", () => {
        boardPicture();
        const { view, frame } = resize(700, 220);
        expect(view.classList.contains("sim_board_beside")).toBe(true);
        expect(frame.style.width).toBe(Math.round((220 - 20) * 2358 / 1887) + "px");
        expect(frame.style.getPropertyValue("--sim-board-width")).toBe(frame.style.width);
    });

    test("in a narrow, high pane the sonar is under the picture, which is as wide as the pane", () => {
        boardPicture();
        const { view, frame } = resize(360, 640);
        expect(view.classList.contains("sim_board_beside")).toBe(false);
        expect(frame.style.width).toBe("340px");
    });

    test("the picture is never wider than 520 px or narrower than 120 px", () => {
        boardPicture();
        expect(resize(2000, 1500).frame.style.width).toBe("520px");
        expect(resize(90, 60).frame.style.width).toBe("120px");
    });

    test("a pane that is not laid out leaves the picture as it is", () => {
        boardPicture();
        resize(360, 640);
        expect(resize(0, 0).frame.style.width).toBe("340px");
    });

    test("without a sonar the picture has the whole pane", () => {
        document.body.innerHTML = '<div id="sim_container"></div>';
        const simulation = new DwenguinoBoardSimulation(null);
        simulation.setShowsSonar(false);
        simulation.initSimulationState(new BoardState("dwenguino"));
        simulation.initSimulationDisplay("sim_container");
        const { view, frame } = resize(360, 300);
        expect(view.classList.contains("sim_board_no_sonar")).toBe(true);
        // 340 wide would be 272 high: it fits, and nothing is kept free for the sonar
        expect(frame.style.width).toBe("340px");
    });
});
