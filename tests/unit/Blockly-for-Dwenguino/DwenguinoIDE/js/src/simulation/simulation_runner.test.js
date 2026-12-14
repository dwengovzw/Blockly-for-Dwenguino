import { afterAll, beforeAll, describe, expect, test } from "@jest/globals";
import SimulationRunner from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/simulation_runner.ts";
import { ProgramSyntaxError } from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/program_runner.ts";
import BoardState from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/board_state.js";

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
    const scenario = () => ({
        steps: 0,
        initSimulationState() { told.push("state"); },
        initSimulationDisplay() { told.push("display"); },
        updateScenario() { this.steps++; },
        updateScenarioDisplay() {},
        resetScenario() { told.push("reset"); },
        destroy() { told.push("destroy"); },
        setIsSimulationRunning() {},
        setIsSimulationPaused() {},
    });
    const runner = new SimulationRunner({ recordEvent() {} }, workspace, clock);
    const first = scenario();
    runner.setCurrentScenario(first);
    const ended = [];
    runner.onRunEnded = (error) => { ended.push(error); };
    const slow = [];
    runner.onSlowMotion = (isSlow) => { slow.push(isSlow); };
    return { runner, clock, workspace, marked, told, ended, slow, scenario: first, newScenario: scenario };
}

const B = (id) => `highlightBlock('${id}');\n`;
const lcd = (text, row = 0) => `DwenguinoSimulation.writeLcd('${text}', ${row}, 0);\n`;
const wait = (ms) => `DwenguinoSimulation.sleep(${ms});\n`;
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
        const { runner, clock, ended, marked } = setup(`${B("a")}${lcd("before")}${B("bad")}${lcd("x", 2)}${B("c")}${lcd("after")}`);
        runner.start();
        clock.frame();
        expect(ended).toHaveLength(1);
        expect(ended[0].message).toBe(BoardState.errors.lcdRow);
        expect(runner.isSimulationRunning).toBe(false);
        expect(row0(runner)).toBe("before");
        expect(marked.at(-1)).toBe("bad");
        expect(clock.asked()).toBe(0);
    });

    test("the next Start clears what the run left, the scenario too", () => {
        const { runner, clock, told } = setup(`${B("a")}${lcd("before")}${B("bad")}${lcd("x", 2)}`);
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
