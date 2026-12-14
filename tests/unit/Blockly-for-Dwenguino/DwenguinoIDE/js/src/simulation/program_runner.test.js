import { describe, expect, test } from "@jest/globals";
import {
    ProgramRunner, ProgramSyntaxError, PROGRAM_ERRORS, STEP_COST_MS, SCENARIO_STEP_MS, MAX_FRAME_MS,
} from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/program_runner.ts";

/**
 * A runner with functions that write down when they were called (in simulated time), and a clock
 * the test sets. `computing` is the real time each look at the clock takes: 0 is a computer that
 * is fast enough.
 */
function setup(code, { computing = 0, functions = {} } = {}) {
    const calls = [];
    let clock = 0;
    let scenarioSteps = 0;
    const host = {
        functions: {
            led: (value) => { calls.push(["led", value, Math.round(runner.simTime)]); },
            read: () => 7,
            fail: () => { throw new Error("LCD row does not exist"); },
            colours: (pins, colour) => { calls.push(["colours", pins, colour]); },
            ...functions,
        },
        constants: { LED0: 32, SW_N: 16 },
        scenarioStep: () => { scenarioSteps++; },
        now: () => { clock += computing; return clock; },
    };
    const runner = new ProgramRunner(host);
    runner.load(code);
    /** Frames of 16 ms until `ms` of real time has passed. */
    const play = (ms, pace = "realtime") => {
        for (let t = 0; t < ms; t += 16) {
            runner.frame(Math.min(16, ms - t), pace);
        }
    };
    return { runner, calls, play, steps: () => scenarioSteps };
}

const B = (id) => `highlightBlock('${id}');\n`;
const blink = `while (true) {\n${B("on")}DwenguinoSimulation.led(1);\n${B("w1")}DwenguinoSimulation.sleep(1000);\n${B("off")}DwenguinoSimulation.led(0);\n${B("w2")}DwenguinoSimulation.sleep(1000);\n}`;

describe("a program in real time", () => {
    test("a wait of 1 s takes 1 s, within a frame", () => {
        const { runner, calls, play } = setup(blink);
        play(992);
        expect(calls).toEqual([["led", 1, 0]]);
        play(16);
        expect(calls.length).toBe(2);
        expect(calls[1][0]).toBe("led");
        expect(calls[1][1]).toBe(0);
        expect(calls[1][2]).toBe(1000);
        expect(runner.simTime).toBeCloseTo(1008, 2);
    });

    test("a wait with a calculation, a decimal wait and a wait in a function with a parameter are done", () => {
        const code = `function pause(ms) {\n  DwenguinoSimulation.sleep(ms);\n}\nDwenguinoSimulation.led(1);\nDwenguinoSimulation.sleep((50 * 2));\nDwenguinoSimulation.led(2);\nDwenguinoSimulation.sleep(0.5);\nDwenguinoSimulation.led(3);\npause(300);\nDwenguinoSimulation.led(4);`;
        const { calls, play } = setup(code);
        play(500);
        expect(calls.map((c) => c[1])).toEqual([1, 2, 3, 4]);
        expect(calls[1][2]).toBe(100);
        expect(calls[2][2]).toBe(101); // 100.5 and a few steps, rounded
        expect(calls[3][2]).toBe(401);
    });

    test("a wait that is not a positive number is no wait", () => {
        const { calls, play } = setup(`DwenguinoSimulation.sleep(-5);\nDwenguinoSimulation.sleep("abc");\nDwenguinoSimulation.sleep(0);\nDwenguinoSimulation.led(1);`);
        play(16);
        expect(calls).toEqual([["led", 1, 0]]);
    });

    test("the scenario gets one step per 16 ms, with or without extra blocks in the loop", () => {
        const plain = setup(`while (true) {\n${B("a")}DwenguinoSimulation.led(1);\n}`);
        const busy = setup(`var i;\nwhile (true) {\n${B("a")}DwenguinoSimulation.led(1);\n${B("b")}i = DwenguinoSimulation.read() * 3;\n${B("c")}if (i > 2) {\n${B("d")}DwenguinoSimulation.led(0);\n}\n}`);
        const waiting = setup(blink);
        for (const run of [plain, busy, waiting]) {
            run.play(1608); // the 100th step is due at 1600 ms, the next at 1616 ms
            expect(run.steps()).toBe(100);
        }
    });

    test("a block costs about 50 µs of simulated time", () => {
        const { calls, play } = setup(`while (true) {\n${B("a")}DwenguinoSimulation.led(1);\n}`);
        play(160);
        const blocksPerMs = calls.length / 160;
        expect(1000 / blocksPerMs).toBeGreaterThan(25);
        expect(1000 / blocksPerMs).toBeLessThan(75);
    });

    test("a computer that cannot keep up gives slow motion with the same result", () => {
        const counting = `var n = 0;\nwhile (true) {\n${B("a")}DwenguinoSimulation.led(n);\n${B("b")}n = n + 1;\n}`;
        const fast = setup(counting);
        const slow = setup(counting, { computing: 6 }); // two looks at the clock fill a frame's budget
        fast.play(320);
        expect(fast.runner.simTime).toBeCloseTo(320, 2);
        slow.play(320);
        expect(slow.runner.simTime).toBeLessThan(160);
        expect(slow.runner.lastFrame.simulated).toBeLessThan(slow.runner.lastFrame.real);
        // What the slow one has done so far is exactly what the fast one did up to that time.
        expect(slow.calls.length).toBeGreaterThan(10);
        expect(slow.calls).toEqual(fast.calls.slice(0, slow.calls.length));
    });

    test("a wait costs no computing: a slow computer keeps up with a program that waits", () => {
        const slow = setup(blink.replace(/1000/g, "20"), { computing: 6 });
        slow.play(320);
        expect(slow.runner.simTime).toBeCloseTo(320, 2);
    });

    test("an endless loop without a block does not hold the frame, and time goes on", () => {
        const { runner, play, steps } = setup("while (true) {}");
        play(168);
        expect(runner.simTime).toBeCloseTo(168, 2);
        expect(steps()).toBe(10);
        expect(runner.ended).toBe(false);
    });

    test("a tab that was hidden does not catch up", () => {
        const { runner } = setup(blink);
        runner.frame(60000, "realtime");
        expect(runner.simTime).toBeCloseTo(MAX_FRAME_MS, 2);
    });

    test("no frames is a pause: the rest of the wait is done afterwards", () => {
        const { calls, play } = setup(blink);
        play(400);
        // ... paused: no frames ...
        play(592);
        expect(calls.length).toBe(1);
        play(16);
        expect(calls.length).toBe(2);
    });
});

describe("the end of a program", () => {
    test("a program without a loop ends", () => {
        const { runner, calls, play } = setup(`${B("a")}DwenguinoSimulation.led(1);`);
        play(32);
        expect(calls.length).toBe(1);
        expect(runner.ended).toBe(true);
        expect(runner.error).toBe(null);
    });

    test("an error of a function ends the program at the block that called it", () => {
        const { runner, calls, play } = setup(`${B("a")}DwenguinoSimulation.led(1);\n${B("bad")}DwenguinoSimulation.fail();\n${B("c")}DwenguinoSimulation.led(2);`);
        play(32);
        expect(runner.ended).toBe(true);
        expect(runner.error.message).toBe("LCD row does not exist");
        expect(runner.currentBlock).toBe("bad");
        expect(calls.map((c) => c[1])).toEqual([1]);
        const time = runner.simTime;
        play(160);
        expect(runner.simTime).toBe(time); // an ended program does nothing more
    });

    test("an error of the program itself ends it with the error", () => {
        const { runner, play } = setup(`${B("a")}unknownName();`);
        play(16);
        expect(runner.ended).toBe(true);
        expect(runner.error.message).toMatch(/unknownName/);
    });

    test("a program that calls itself without end is stopped", () => {
        const { runner, play } = setup(`function again() {\n  again();\n}\n${B("a")}again();`);
        play(1600);
        expect(runner.ended).toBe(true);
        expect(runner.error.message).toBe(PROGRAM_ERRORS.tooDeep);
    });

    test("code that cannot be read names the block with the fault", () => {
        const runner = new ProgramRunner({ functions: {}, constants: {}, scenarioStep() {}, now: () => 0 });
        let error = null;
        try {
            runner.load(`while (true) {\n${B("good")}DwenguinoSimulation.led(1);\n${B("empty")}DwenguinoSimulation.led(, 1);\n${B("later")}DwenguinoSimulation.led(0);\n}`);
        } catch (e) {
            error = e;
        }
        expect(error).toBeInstanceOf(ProgramSyntaxError);
        expect(error.blockId).toBe("empty");
        runner.frame(16, "realtime"); // nothing to run, and no error
        expect(runner.ended).toBe(true);
    });
});

describe("what the program can use", () => {
    test("lists arrive as lists, values come back, and the pin names are known", () => {
        const { calls, play } = setup(`DwenguinoSimulation.colours([LED0, SW_N, 3], [133, 196, 65]);\nDwenguinoSimulation.led(DwenguinoSimulation.read() + 1);`);
        play(16);
        expect(calls[0]).toEqual(["colours", [32, 16, 3], [133, 196, 65]]);
        expect(calls[1][1]).toBe(8);
    });

    test("it cannot reach the page", () => {
        const { calls, play } = setup(`DwenguinoSimulation.led(typeof document + typeof fetch + typeof setTimeout + typeof DwenguinoSimulation.boardState);`);
        play(16);
        expect(calls[0][1]).toBe("undefinedundefinedfunctionundefined");
    });
});

describe("a program at a block pace", () => {
    const three = `while (true) {\n${B("a")}DwenguinoSimulation.led(1);\n${B("b")}DwenguinoSimulation.led(2);\n${B("c")}DwenguinoSimulation.led(3);\n}`;

    test("runs one block per interval, and a block is one step of the scenario", () => {
        const { runner, calls, play, steps } = setup(three);
        play(16, "blocks10"); // the first block is shown at once; nothing ran yet
        expect(runner.currentBlock).toBe("a");
        expect(calls.length).toBe(0);
        play(1000, "blocks10");
        expect(calls.length).toBe(10);
        expect(steps()).toBe(11);
        expect(runner.simTime).toBeCloseTo(11 * SCENARIO_STEP_MS, 6);
    });

    test("at 2 blocks per second a block takes half a second", () => {
        const { calls, play } = setup(three);
        play(16, "blocks2");
        play(2000, "blocks2");
        expect(calls.length).toBe(4);
    });

    test("a wait is played in real time, with the wait block shown, and the next block follows at once", () => {
        const { runner, calls, play } = setup(blink);
        play(16, "blocks10");   // shows "on"
        play(112, "blocks10");  // runs "on", shows "w1"
        expect(calls.map((c) => c[1])).toEqual([1]);
        expect(runner.currentBlock).toBe("w1");
        play(112, "blocks10");  // runs the wait block: the wait starts
        expect(runner.waiting).toBe(true);
        play(900, "blocks10");
        expect(runner.currentBlock).toBe("w1");
        expect(runner.waiting).toBe(true);
        play(100, "blocks10");  // the wait is over: "off" is shown at once
        expect(runner.waiting).toBe(false);
        expect(runner.currentBlock).toBe("off");
        expect(calls.map((c) => c[1])).toEqual([1]);
    });
});

describe("the Step button", () => {
    test("runs one block per step and shows the block that is next", () => {
        const { runner, calls, steps } = setup(blink);
        runner.step();
        expect(runner.currentBlock).toBe("on");
        expect(calls.length).toBe(0);
        runner.step();
        expect(calls.map((c) => c[1])).toEqual([1]);
        expect(runner.currentBlock).toBe("w1");
        expect(runner.stepping).toBe(false);
        expect(steps()).toBe(2);
    });

    test("a step on a wait plays the wait, then shows the next block", () => {
        const { runner, calls, play } = setup(blink);
        runner.step();
        runner.step();
        runner.step(); // the wait block
        expect(runner.stepping).toBe(true);
        expect(runner.currentBlock).toBe("w1");
        play(900);
        expect(runner.stepping).toBe(true);
        let frames = 0;
        while (runner.stepping && frames++ < 100) { // the page stops its frames when the step is complete
            runner.frame(16, "realtime");
        }
        expect(frames).toBeGreaterThan(4);
        expect(frames).toBeLessThan(9);
        expect(runner.currentBlock).toBe("off");
        expect(calls.length).toBe(1); // "off" is shown, not yet run
    });

    test("a second step during the wait cuts it short", () => {
        const { runner, calls, play } = setup(blink);
        runner.step();
        runner.step();
        runner.step();
        play(100);
        expect(runner.stepping).toBe(true);
        runner.step();
        expect(runner.stepping).toBe(false);
        expect(runner.currentBlock).toBe("off");
        runner.step();
        expect(calls.map((c) => c[1])).toEqual([1, 0]);
    });

    test("stepping into an error ends the program", () => {
        const { runner } = setup(`${B("bad")}DwenguinoSimulation.fail();`);
        runner.step();
        expect(runner.ended).toBe(false);
        runner.step();
        expect(runner.ended).toBe(true);
        expect(runner.error.message).toBe("LCD row does not exist");
        expect(runner.stepping).toBe(false);
    });
});

test("the cost of a step is the one the plan decided", () => {
    expect(STEP_COST_MS).toBe(0.0025);
});
