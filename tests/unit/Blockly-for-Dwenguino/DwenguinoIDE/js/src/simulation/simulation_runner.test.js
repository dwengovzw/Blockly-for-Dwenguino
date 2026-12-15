import { afterAll, afterEach, beforeAll, describe, expect, test } from "@jest/globals";
import SimulationRunner from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/simulation_runner.ts";
import { ProgramSyntaxError } from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/program_runner.ts";
import BoardState from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/board_state.ts";

/**
 * The runner with a workspace that holds its program as text, a scenario that writes down what it
 * is told, and a clock the test moves: `clock.frame(ms)` is one frame of the browser, `ms` later.
 * `computing` is the real time each look at the clock takes; 0 is a computer that is fast enough.
 */
function setup(code, { computing = 0 } = {}) {
    let time = 0;
    let queue = [];
    const clock = {
        now: () => { time += computing; return time; },
        request: (callback) => { queue.push(callback); },
        frame(ms = 16) {
            time += ms;
            const asked = queue;
            queue = [];
            asked.forEach((callback) => callback());
        },
        play(ms) {
            for (let t = 0; t < ms; t += 16) {
                this.frame(16);
            }
        },
        asked: () => queue.length,
    };
    const marked = [];
    const workspace = { code, highlightBlock: (id) => { marked.push(id); } };
    const told = [];
    // A scenario as the runner knows it: the contract of scenario/scenario.ts.
    const scenario = () => ({
        steps: 0,
        states: [],
        init(board, containerId) { told.push("init"); this.board = board.boardKey; this.container = containerId; },
        update(dt) { this.steps++; this.dt = dt; },
        render() { this.shown = (this.shown || 0) + 1; },
        reset() { told.push("reset"); },
        destroy() { told.push("destroy"); },
        setRunState(state) { this.states.push(state); },
    });
    const runner = new SimulationRunner({ recordEvent() {} }, workspace, clock);
    const first = scenario();
    runner.setCurrentScenario(first);
    const ended = [];
    runner.onRunEnded = (error) => { ended.push(error); };
    const slow = [];
    runner.onSlowMotion = (isSlow) => { slow.push(isSlow); };
    const notes = [];
    runner.onNotes = (list) => { notes.push(list); };
    return { runner, clock, workspace, marked, told, ended, slow, notes, scenario: first, newScenario: scenario };
}

const B = (id) => `highlightBlock('${id}');\n`;
const lcd = (text, row = 0) => `DwenguinoSimulation.writeLcd('${text}', ${row}, 0);\n`;
const wait = (ms) => `DwenguinoSimulation.sleep(${ms});\n`;
const motor3 = "DwenguinoSimulation.startDcMotor(3, 100);\n"; // the board has motor 1 and 2: an error of the program
const row0 = (runner) => runner.board.getLcdContent(0).trim();

let blocklyBefore;
beforeAll(() => {
    // The generator of the blocks is not part of this test: the workspace holds its program as text.
    blocklyBefore = globalThis.Blockly;
    globalThis.Blockly = {
        JavaScript: { STATEMENT_PREFIX: null, addReservedWords() {}, workspaceToCode: (workspace) => workspace.code },
    };
});
afterAll(() => {
    globalThis.Blockly = blocklyBefore;
});

describe("a run", () => {
    const program = `${B("a")}${lcd("one")}${B("w")}${wait(1000)}while (true) {\n${B("b")}${lcd("two")}${B("w2")}${wait(1000)}}`;

    test("Start runs the program, steps the scenario and marks the block the program is at", () => {
        const { runner, clock, marked, scenario } = setup(program);
        expect(runner.start()).toBe(true);
        expect(runner.isSimulationRunning).toBe(true);
        clock.play(500);
        expect(row0(runner)).toBe("one");
        expect(marked.at(-1)).toBe("w"); // the wait is the block that runs
        expect(scenario.steps).toBeGreaterThanOrEqual(30);
        expect(scenario.steps).toBeLessThanOrEqual(32);
        clock.play(600);
        expect(row0(runner)).toBe("two");
        expect(marked.at(-1)).toBe("w2");
    });

    test("Pause holds the program and the scenario; Resume goes on with what was left of a wait", () => {
        const { runner, clock, scenario } = setup(program);
        runner.start();
        clock.play(500);
        runner.pause();
        expect(runner.isSimulationRunning).toBe(false);
        expect(runner.isSimulationPaused).toBe(true);
        const steps = scenario.steps;
        clock.play(2000);
        expect(scenario.steps).toBe(steps);
        expect(row0(runner)).toBe("one");
        runner.resume();
        expect(runner.isSimulationRunning).toBe(true);
        clock.play(400);
        expect(row0(runner)).toBe("one"); // 900 ms of the wait have passed
        clock.play(200);
        expect(row0(runner)).toBe("two");
    });

    test("Stop clears the board, the scenario and the marked block, and a frame that was asked for does nothing", () => {
        const { runner, clock, marked, told, scenario } = setup(program);
        runner.start();
        clock.play(500);
        runner.stop();
        expect(runner.isSimulationRunning).toBe(false);
        expect(runner.isSimulationPaused).toBe(false);
        expect(row0(runner)).toBe("");
        expect(marked.at(-1)).toBe(null);
        expect(told.at(-1)).toBe("reset");
        const steps = scenario.steps;
        clock.play(2000);
        expect(scenario.steps).toBe(steps);
        expect(clock.asked()).toBe(0);
    });

    test("a second Start begins the program again", () => {
        const { runner, clock } = setup(program);
        runner.start();
        clock.play(1200);
        expect(row0(runner)).toBe("two");
        runner.stop();
        runner.start();
        clock.play(500);
        expect(row0(runner)).toBe("one");
    });

    test("the block that is marked is told to the workspace once, not every frame", () => {
        const { runner, clock, marked } = setup(program);
        runner.start();
        clock.play(900);
        expect(marked.filter((id) => id === "w")).toHaveLength(1);
    });

    test("a new scenario ends the old one and stops its frames", () => {
        const { runner, clock, told, scenario, newScenario } = setup(program);
        runner.start();
        clock.play(100);
        const next = newScenario();
        runner.setCurrentScenario(next);
        expect(told).toContain("destroy");
        const steps = scenario.steps;
        clock.play(500);
        expect(scenario.steps).toBe(steps);
        expect(next.steps).toBe(0);
    });
});

describe("a run that ends by itself", () => {
    test("a program that ends: the controls hear it, and the board keeps what the program did", () => {
        const { runner, clock, ended, scenario, marked } = setup(`${B("a")}${lcd("done")}${B("w")}${wait(100)}`);
        runner.start();
        clock.play(50);
        expect(marked.at(-1)).toBe("w");
        expect(ended).toEqual([]);
        clock.play(100);
        expect(ended).toEqual([null]);
        expect(runner.isSimulationRunning).toBe(false);
        expect(runner.endedByItself).toBe(true);
        expect(row0(runner)).toBe("done");
        expect(scenario.steps).toBeGreaterThanOrEqual(1); // the board is drawn once more
        expect(clock.asked()).toBe(0);
        expect(marked.at(-1)).toBe(null); // no block runs anymore
    });

    test("a program that ends within its first frame is drawn too", () => {
        const { runner, clock, ended, scenario } = setup(`${B("a")}${lcd("done")}`);
        runner.start();
        clock.frame();
        expect(ended).toEqual([null]);
        expect(row0(runner)).toBe("done");
        expect(scenario.steps).toBe(1);
    });

    test("an error of the program: the controls get it, the block stays marked and the board stays as it was", () => {
        const { runner, clock, ended, marked } = setup(`${B("a")}${lcd("before")}${B("bad")}${motor3}${B("c")}${lcd("after")}`);
        runner.start();
        clock.frame();
        expect(ended).toHaveLength(1);
        expect(ended[0].message).toBe(BoardState.errors.motorNumber);
        expect(runner.isSimulationRunning).toBe(false);
        expect(row0(runner)).toBe("before");
        expect(marked.at(-1)).toBe("bad");
        expect(clock.asked()).toBe(0);
    });

    test("the next Start clears what the run left, the scenario too", () => {
        const { runner, clock, told } = setup(`${B("a")}${lcd("before")}${B("bad")}${motor3}`);
        runner.start();
        clock.frame();
        const resets = told.filter((t) => t === "reset").length;
        runner.workspace.code = `${B("w")}${wait(1000)}`;
        runner.start();
        expect(told.filter((t) => t === "reset").length).toBe(resets + 1);
        expect(row0(runner)).toBe("");
        expect(runner.endedByItself).toBe(false);
    });

    test("a program that cannot be read does not start: the controls get the cause and the block is marked", () => {
        const { runner, clock, ended, marked } = setup(`${B("a")}${lcd("one")}${B("empty")}DwenguinoSimulation.digitalWrite(, 1);\n`);
        expect(runner.start()).toBe(false);
        expect(ended).toHaveLength(1);
        expect(ended[0]).toBeInstanceOf(ProgramSyntaxError);
        expect(marked.at(-1)).toBe("empty");
        expect(runner.isSimulationRunning).toBe(false);
        expect(clock.asked()).toBe(0);
        expect(row0(runner)).toBe("");
    });
});

describe("Step", () => {
    const program = `${B("a")}${lcd("one")}${B("w")}${wait(1000)}${B("b")}${lcd("two")}`;

    test("from stopped it pauses before the first block; each step runs the marked block", () => {
        const { runner, clock, marked } = setup(program);
        runner.stepOnce();
        expect(runner.isSimulationPaused).toBe(true);
        expect(marked.at(-1)).toBe("a");
        expect(row0(runner)).toBe("");
        expect(clock.asked()).toBe(0);
        runner.stepOnce();
        expect(row0(runner)).toBe("one");
        expect(marked.at(-1)).toBe("w");
    });

    test("a step on a wait plays the wait and then pauses before the next block", () => {
        const { runner, clock, marked } = setup(program);
        runner.stepOnce();
        runner.stepOnce();
        runner.stepOnce(); // the wait
        expect(clock.asked()).toBe(1);
        clock.play(900);
        expect(marked.at(-1)).toBe("w");
        clock.play(200);
        expect(marked.at(-1)).toBe("b");
        expect(row0(runner)).toBe("one");
        expect(clock.asked()).toBe(0);
        expect(runner.isSimulationPaused).toBe(true);
    });

    test("a second step during the wait cuts it short", () => {
        const { runner, clock, marked } = setup(program);
        runner.stepOnce();
        runner.stepOnce();
        runner.stepOnce();
        clock.play(100);
        runner.stepOnce();
        expect(marked.at(-1)).toBe("b");
        expect(row0(runner)).toBe("one");
    });

    test("Step in a run pauses it at the next block, and Resume goes on from there", () => {
        const { runner, clock, marked } = setup(program);
        runner.start();
        clock.play(100);
        runner.stepOnce();
        expect(runner.isSimulationRunning).toBe(false);
        expect(runner.isSimulationPaused).toBe(true);
        expect(marked.at(-1)).toBe("b");
        runner.resume();
        clock.frame();
        expect(row0(runner)).toBe("two");
    });

    test("the step that ends the program ends the run", () => {
        const { runner, ended } = setup(`${B("a")}${lcd("one")}`);
        runner.stepOnce();
        expect(ended).toEqual([]);
        runner.stepOnce();
        expect(ended).toEqual([null]);
        expect(runner.isSimulationPaused).toBe(false);
        expect(row0(runner)).toBe("one");
    });
});

describe("the speed", () => {
    const count = `var n = 0;\nwhile (true) {\n${B("a")}n = n + 1;\n}`;

    test("at ten blocks per second the program does ten blocks in a second", () => {
        const { runner, clock, marked } = setup(`while (true) {\n${B("a")}${lcd("x")}${B("b")}${lcd("y")}}`);
        runner.setPace("blocks10");
        runner.start();
        clock.play(1000);
        expect(marked.length).toBeGreaterThanOrEqual(9);
        expect(marked.length).toBeLessThanOrEqual(12);
    });

    test("a computer that is too slow: the controls hear that time runs slower, once", () => {
        const { runner, clock, slow } = setup(count, { computing: 4 });
        runner.start();
        clock.play(2000);
        expect(slow).toEqual([true]);
        runner.stop();
        expect(slow).toEqual([true, false]);
    });

    test("a computer that keeps up is not reported", () => {
        const { runner, clock, slow } = setup(count);
        runner.start();
        clock.play(2000);
        expect(slow).toEqual([]);
    });

    test("frames that are too long to make up for are reported too, also when the program only waits", () => {
        const { runner, clock, slow } = setup(`while (true) {\n${B("w")}${wait(1000)}}`);
        runner.start();
        for (let i = 0; i < 10; i++) {
            clock.frame(150); // a frame makes up for 100 ms
        }
        expect(slow).toEqual([true]);
        clock.play(1500);
        expect(slow).toEqual([true, false]);
    });

    test("one frame that hangs is not reported", () => {
        const { runner, clock, slow } = setup(count);
        runner.start();
        clock.play(700);
        clock.frame(400);
        clock.play(2000);
        expect(slow).toEqual([]);
    });

    test("a tab that was hidden is not a slow computer", () => {
        const { runner, clock, slow } = setup(count);
        runner.start();
        clock.play(300);
        clock.frame(60000);
        clock.play(1000);
        expect(slow).toEqual([]);
    });

    test("at a block pace slow motion is not reported", () => {
        const { runner, clock, slow } = setup(count, { computing: 4 });
        runner.setPace("blocks2");
        runner.start();
        clock.play(2000);
        expect(slow).toEqual([]);
    });
});

describe("the board the runner simulates", () => {
    const led = (name, state) => `DwenguinoSimulation.digitalWrite(${name}, ${state});\n`;

    test("is the board that is selected in the IDE when the runner is made", () => {
        const before = globalThis.DwenguinoPins;
        globalThis.DwenguinoPins = { getBoardKey: () => "halberd" };
        try {
            expect(setup("").runner.board.boardKey).toBe("halberd");
            globalThis.DwenguinoPins = { getBoardKey: () => "no board" };
            expect(setup("").runner.board.boardKey).toBe("dwenguino");
        } finally {
            globalThis.DwenguinoPins = before;
        }
        expect(setup("").runner.board.boardKey).toBe("dwenguino");
    });

    test("another board: the run stops, and the scenario is shown again with that board", () => {
        const { runner, clock, told, notes, marked } = setup(`${B("a")}${lcd("x", 2)}${B("w")}${wait(5000)}`);
        runner.start();
        clock.play(100);
        expect(notes.at(-1)).toEqual([{ id: "lcdRow", row: 2, rows: 2 }]);
        told.length = 0;

        runner.setBoard("halberd");
        expect(runner.board.boardKey).toBe("halberd");
        expect(runner.isSimulationRunning).toBe(false);
        expect(runner.isSimulationPaused).toBe(false);
        expect(clock.asked()).toBe(1); // the frame that was asked for does nothing anymore:
        clock.frame();
        expect(clock.asked()).toBe(0);
        expect(told).toEqual(["destroy", "init"]);
        expect(notes.at(-1)).toEqual([]);
        expect(marked.at(-1)).toBe(null);
    });

    test("the same board again changes nothing", () => {
        const { runner, clock, told } = setup(`${B("w")}${wait(5000)}`);
        runner.start();
        clock.play(100);
        told.length = 0;
        runner.setBoard("dwenguino");
        expect(runner.isSimulationRunning).toBe(true);
        expect(told).toEqual([]);
    });

    test("a program runs on the board that was chosen: the Halberd has no LCD", () => {
        const { runner, clock, notes, ended } = setup(`${B("a")}${lcd("hello")}`);
        runner.setBoard("halberd");
        runner.start();
        clock.frame();
        expect(ended).toEqual([null]);
        expect(notes.at(-1)).toEqual([{ id: "missingPart", part: "lcd" }]);
    });

    test("the notes of the board go to the controls when there are new ones, and go away at Stop and at the next Start", () => {
        const { runner, clock, notes } = setup(`${B("a")}${lcd("x", 2)}${B("w")}${wait(100)}${B("b")}${lcd("y", 3)}${B("w2")}${wait(100)}${B("c")}${lcd("z", 2)}`);
        runner.start();
        clock.play(50);
        expect(notes).toEqual([[{ id: "lcdRow", row: 2, rows: 2 }]]);
        clock.play(400);
        expect(notes).toHaveLength(2); // row 3 is a new note, row 2 again is not
        expect(notes.at(-1)).toEqual([{ id: "lcdRow", row: 2, rows: 2 }, { id: "lcdRow", row: 3, rows: 2 }]);
        expect(runner.endedByItself).toBe(true); // the notes stay after the end, for the user to read

        runner.start();
        expect(notes).toHaveLength(3);
        expect(notes.at(-1)).toEqual([]);
        clock.play(50);
        expect(notes.at(-1)).toEqual([{ id: "lcdRow", row: 2, rows: 2 }]);
        runner.stop();
        expect(notes.at(-1)).toEqual([]);
    });

    test("a program can count with pin words, as on the board", () => {
        const { runner, clock } = setup(`for (var i = LED0; i <= LED7; i += 2) {\n${led("i", 1)}}\n${led("SW_N", 1)}${B("w")}${wait(1000)}`);
        runner.start();
        clock.play(100);
        expect([0, 1, 2, 3, 4, 5, 6, 7].map((i) => runner.board.getLedState(i))).toEqual([1, 0, 1, 0, 1, 0, 1, 0]);
        expect(runner.board.signalOn("D16", "level")).toBe(1); // SW_N is D16 on the Dwenguino
    });

    test("an LED that blinks faster than the eye is dim while the program runs, and has its level when the run stands still", () => {
        // On for a quarter of the time, in a loop of 4 ms.
        const { runner, clock, scenario } = setup(`while (true) {\n${led("LED0", 1)}${wait(1)}${led("LED0", 0)}${wait(3)}}`);
        runner.start();
        clock.play(200);
        expect(runner.board.getLedBrightness(0)).toBeGreaterThan(0.15);
        expect(runner.board.getLedBrightness(0)).toBeLessThan(0.4);

        const shown = scenario.shown || 0;
        runner.pause();
        expect(scenario.shown).toBe(shown + 1); // the scenario shows the board as it stands still
        expect([0, 1]).toContain(runner.board.getLedBrightness(0));
        expect(runner.board.getLedBrightness(0)).toBe(runner.board.getLedState(0));
    });

    test("an LED that is on shows fully on in every step of the scenario", () => {
        const { runner, clock } = setup(`${led("LED3", 1)}${B("w")}${wait(1000)}`);
        runner.start();
        clock.play(100);
        expect(runner.board.getLedBrightness(3)).toBe(1);
        clock.play(100);
        expect(runner.board.getLedBrightness(3)).toBe(1);
    });

    test("after a step the board shows its level of that moment", () => {
        const { runner, scenario } = setup(`${B("a")}${led("LED2", 1)}${B("b")}${led("LED2", 0)}${B("c")}${led("LED2", 1)}`);
        runner.stepOnce(); // to block a
        runner.stepOnce(); // a ran: the LED is on
        expect(runner.board.getLedBrightness(2)).toBe(1);
        const shown = scenario.shown;
        runner.stepOnce(); // b ran: off
        expect(runner.board.getLedBrightness(2)).toBe(0);
        expect(scenario.shown).toBeGreaterThan(shown);
    });
});

describe("the scenario the runner shows (A12.4)", () => {
    // A test that needs a site with the conveyor offered sets this.
    afterEach(() => { delete globalThis.globalSettings; });

    test("is shown in the simulator's pane with the board, and hears whether a program runs", () => {
        const { runner, clock, scenario } = setup(`${B("a")}${wait(1000)}`);
        expect(scenario.container).toBe("db_simulator_panes");
        expect(scenario.board).toBe("dwenguino");
        expect(scenario.states).toEqual(["stopped"]);
        runner.start();
        clock.play(100);
        runner.pause();
        runner.resume();
        runner.stop();
        runner.stepOnce();
        runner.stop();
        expect(scenario.states).toEqual(["stopped", "running", "paused", "running", "stopped", "paused", "stopped"]);
        expect(runner.runState()).toBe("stopped");
    });

    test("gets a step of 16 ms of simulated time", () => {
        const { runner, clock, scenario } = setup(wait(1000));
        runner.start();
        clock.play(100);
        expect(scenario.dt).toBe(16);
    });

    test("a program that ends tells the scenario that it stopped", () => {
        const { runner, clock, scenario } = setup(B("a"));
        runner.start();
        clock.frame();
        expect(scenario.states.at(-1)).toBe("stopped");
    });

    test("the program calls the functions the scenario adds", () => {
        const { runner, clock, newScenario, notes } = setup("DwenguinoSimulation.writeLcd(String(DwenguinoSimulation.rgbColorSensor('A3')), 0, 0);\n");
        const seen = [];
        runner.setCurrentScenario(newScenario(), { rgbColorSensor: (pin) => { seen.push(pin); return 255; }, ledStrip() {}, areColorsSimilar() {} });
        runner.start();
        clock.frame();
        expect(seen).toEqual(["A3"]);
        expect(row0(runner)).toBe("255");
        expect(notes.at(-1) ?? []).toEqual([]);
    });

    test("in another scenario such a call does nothing, the run goes on, and the controls get a note", () => {
        globalThis.globalSettings = { extraScenarios: ["conveyor"] }; // a site that offers the conveyor
        const { runner, clock, ended, notes } = setup(
            "DwenguinoSimulation.ledStrip([1, 2, 3, 4, 5]);\n" + "DwenguinoSimulation.writeLcd(String(DwenguinoSimulation.rgbColorSensor('A3')), 0, 0);\n");
        runner.start();
        clock.frame();
        expect(row0(runner)).toBe("0");
        expect(ended).toEqual([null]); // the program ended by itself, without an error
        expect(notes.at(-1)).toEqual([{ id: "otherScenario", scenario: "conveyor" }]);
    });

    test("where its scenario is hidden (A12.6) the call does nothing too, and the note names no scenario", () => {
        const { runner, clock, ended, notes } = setup(
            "DwenguinoSimulation.ledStrip([1, 2, 3, 4, 5]);\n" + "DwenguinoSimulation.writeLcd(String(DwenguinoSimulation.rgbColorSensor('A3')), 0, 0);\n");
        runner.start();
        clock.frame();
        expect(row0(runner)).toBe("0");
        expect(ended).toEqual([null]);
        expect(notes.at(-1)).toEqual([{ id: "otherScenario", scenario: null }]);
    });

    test("the functions of the scenario before are gone when another scenario is shown", () => {
        globalThis.globalSettings = { extraScenarios: ["conveyor"] };
        const { runner, clock, newScenario, notes } = setup("DwenguinoSimulation.writeLcd(String(DwenguinoSimulation.rgbColorSensor('A3')), 0, 0);\n");
        runner.setCurrentScenario(newScenario(), { rgbColorSensor: () => 255, ledStrip() {}, areColorsSimilar() {} });
        runner.setCurrentScenario(newScenario());
        runner.start();
        clock.frame();
        expect(row0(runner)).toBe("0");
        expect(notes.at(-1)).toEqual([{ id: "otherScenario", scenario: "conveyor" }]);
    });

    test("another board shows the same scenario again, with its functions", () => {
        const { runner, clock, newScenario, told } = setup("DwenguinoSimulation.digitalWrite(LED0, DwenguinoSimulation.rgbColorSensor('A3'));\n");
        const shown = newScenario();
        runner.setCurrentScenario(shown, { rgbColorSensor: () => 1, ledStrip() {}, areColorsSimilar() {} });
        told.length = 0;
        runner.setBoard("dwenguino_v3");
        expect(told).toEqual(["destroy", "init"]);
        expect(shown.board).toBe("dwenguino_v3");
        runner.start();
        clock.frame();
        expect(runner.board.getLedState(0)).toBe(1);
    });
});
