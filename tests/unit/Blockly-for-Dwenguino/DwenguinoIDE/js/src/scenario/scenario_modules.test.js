/**
 * @jest-environment jsdom
 */
// Every scenario folder gives what its manifest promises (A12.4), and the functions that left
// the simulator's sandbox for a folder still do what they did.
import { beforeAll, describe, expect, jest, test } from "@jest/globals";
import { SCENARIOS, findScenario } from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/scenario_registry.ts";
import { ScenarioStore } from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/scenario_store.ts";
import BoardState from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/board_state.ts";
import DwenguinoSimulationScenario from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/dwenguino_simulation_scenario.js";

beforeAll(() => {
    globalThis.DwengoUI = { t: (id) => id };
    globalThis.settings = { basepath: "/" };
    jest.spyOn(console, "log").mockImplementation(() => {});
});

/** The contract of scenario/scenario.ts. */
const CONTRACT = ["init", "update", "render", "reset", "setRunState", "destroy", "getSettings", "applySettings",
    "getDocument", "applyDocument", "addStateHasChangedListener"];

// The gripper's folder needs WebGL and its 3D model, which a test without a browser cannot load.
const LOADABLE = SCENARIOS.filter((manifest) => manifest.name !== "gripper");

describe("every scenario folder", () => {
    test.each(LOADABLE.map((manifest) => [manifest.name]))("%s: loads, makes a scenario of the contract, and gives its functions", async (name) => {
        const manifest = findScenario(name);
        const loaded = await new ScenarioStore({ recordEvent() {}, createEvent() {} }, SCENARIOS).load(name);
        expect(loaded.scenario.name).toBe(name);
        for (const method of CONTRACT) {
            expect(typeof loaded.scenario[method]).toBe("function");
        }
        const functions = loaded.functions(new BoardState());
        expect(Object.keys(functions).sort()).toEqual([...manifest.functions].sort());
        expect(loaded.scenario.getSettings()).toEqual(expect.any(Object));
        expect(loaded.scenario.getDocument()).toBeNull(); // no scenario keeps a document before the breadboard
    });
});

describe("a scenario of before A12.4", () => {
    test("answers the contract with its older methods", () => {
        const told = [];
        class Old extends DwenguinoSimulationScenario {
            initSimulationState(board) { told.push(["state", board]); }
            initSimulationDisplay(containerId) { told.push(["display", containerId]); }
            updateScenario(board) { told.push(["step", board]); }
            updateScenarioDisplay(board) { told.push(["show", board]); }
            updateBoardDisplay(board) { told.push(["board", board]); }
            resetScenario() { told.push(["reset"]); }
        }
        const scenario = new Old(null, "old");
        scenario.init("B", "pane");
        scenario.update(16, "B");
        scenario.render("B");
        scenario.reset("B");
        expect(told).toEqual([["state", "B"], ["display", "pane"], ["step", "B"], ["show", "B"], ["board", "B"], ["reset"]]);
        expect(scenario.name).toBe("old");
        expect(scenario.getDocument()).toBeNull();
    });

    test.each([
        ["running", true, false],
        ["paused", false, true],
        ["stopped", false, false],
    ])("is %s", (state, running, paused) => {
        const scenario = new DwenguinoSimulationScenario(null, "old");
        scenario.setRunState("running");
        scenario.setRunState(state);
        expect(scenario.getIsSimulationRunning()).toBe(running);
        expect(scenario.getIsSimulationPaused()).toBe(paused);
        expect(scenario.hasProgram()).toBe(running || paused);
    });
});

describe("the functions of the conveyor", () => {
    const color = (r, g, b) => r + 256 * g + 65536 * b;
    async function conveyor() {
        const module = (await findScenario("conveyor").load()).default;
        const scenario = {
            state: { leds: Array.from({ length: 5 }, () => ({ on: false, r: 0, g: 0, b: 0 })) },
            getColorSensorOnPin: (pin) => (pin === "A3" ? [10, 20, 30] : [-1, -1, -1]),
        };
        return { scenario, functions: module.functions(scenario, new BoardState()) };
    }

    test("the LED strip takes a colour per LED, and 0 turns one off", async () => {
        const { scenario, functions } = await conveyor();
        functions.ledStrip([color(255, 0, 0), 0, color(1, 2, 3), -5, color(0, 0, 255), color(9, 9, 9), color(9, 9, 9)]);
        expect(scenario.state.leds[0]).toEqual({ on: true, r: 255, g: 0, b: 0 });
        expect(scenario.state.leds[1].on).toBe(false);
        expect(scenario.state.leds[2]).toEqual({ on: true, r: 1, g: 2, b: 3 });
        expect(scenario.state.leds[3].on).toBe(false);
        expect(scenario.state.leds[4]).toEqual({ on: true, r: 0, g: 0, b: 255 });
        expect(scenario.state.leds).toHaveLength(5); // a colour too many is not an LED more
    });

    test("the colour sensor gives the colour on its pin as one number", async () => {
        const { functions } = await conveyor();
        expect(functions.rgbColorSensor("A3")).toBe(color(10, 20, 30));
        expect(functions.rgbColorSensor("A4")).toBe(color(-1, -1, -1));
    });

    test("two colours are alike when red, green and blue each differ little", async () => {
        const { functions } = await conveyor();
        expect(functions.areColorsSimilar(color(100, 100, 100), color(110, 95, 100), 10)).toBe(true);
        expect(functions.areColorsSimilar(color(100, 100, 100), color(111, 100, 100), 10)).toBe(false);
        expect(functions.areColorsSimilar(color(100, 100, 100), color(100, 100, 89), 10)).toBe(false);
        expect(functions.areColorsSimilar(color(7, 8, 9), color(7, 8, 9), 0)).toBe(true);
    });
});

describe("the functions of the social robot's LED matrix", () => {
    test("put what the program shows on the pin the matrix listens on", async () => {
        const module = (await findScenario("socialrobot").load()).default;
        const board = new BoardState();
        const functions = module.functions({}, board);
        functions.ledmatrixDisplaySegment([2, ["00000001"]]);
        expect(board.signalOn("MATRIX_1_D", "data")).toMatchObject({ data: [2, ["00000001"]] });
        functions.clearLedmatrixDisplaySegment(3);
        const segment = board.signalOn("MATRIX_1_D", "data");
        expect(segment.data[0]).toBe(3);
        expect(segment.dataType).toBe(board.signalOn("MATRIX_1_D", "data").dataType);
        functions.clearLedmatrixDisplay();
        const display = board.signalOn("MATRIX_1_D", "data");
        expect(display.dataType).not.toBe(segment.dataType);
        expect(Array.isArray(display.data)).toBe(true);
    });
});

describe("the functions of the drawing robot", () => {
    test("its motors are on no pin of the board", async () => {
        const module = (await findScenario("plotter").load()).default;
        const board = new BoardState();
        const functions = module.functions({ updateScenario() {} }, board);
        functions.stepperMotorStep(33, 1);
        functions.stepperMotorStep(33, 1);
        functions.stepperMotorStep(34, -1);
        functions.stepperMotorStep(35, 1); // no such motor
        expect(board.getScenarioValue("stepper0")).toBe(2);
        expect(board.getScenarioValue("stepper1")).toBe(-1);
        functions.drawRobotLowerStylus();
        expect(board.getScenarioValue("stylus")).toBe(0);
        functions.drawRobotLiftStylus();
        expect(board.getScenarioValue("stylus")).toBe(90);
        functions.changeColor("#00ff00");
        expect(board.getScenarioValue("color")).toBe("#00ff00");
        expect(board.getNotes()).toEqual([]);
    });
});
