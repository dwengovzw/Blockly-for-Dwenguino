/**
 * @jest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, jest, test } from "@jest/globals";
import BaseSimulationRunner from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/base_simulation_runner.js";

/** A scenario that only counts what the runner asks of it. */
function fakeScenario() {
    return {
        updates: 0,
        running: false,
        paused: false,
        initSimulationState() {},
        initSimulationDisplay() {},
        resetScenario() {},
        destroy() {},
        updateScenario() { this.updates++; },
        updateScenarioDisplay() {},
        setIsSimulationRunning(value) { this.running = value; },
        setIsSimulationPaused(value) { this.paused = value; },
    };
}

/**
 * A runner whose program is a list of functions: each step of the machine runs the next one,
 * and after the last one the list starts again (as the loop of a real program does).
 */
class TestRunner extends BaseSimulationRunner {
    program = [];
    position = 0;
    machine = null;

    createDebugger() {
        const listeners = {};
        this.position = 0;
        this.machine = {
            halted: false,
            on: (name, listener) => { listeners[name] = listener; },
            emit: (name, value) => listeners[name] && listeners[name](value),
            step: () => {
                const statement = this.program[this.position % this.program.length];
                this.position++;
                statement();
            },
            getCurrentLoc: () => ({ start: { line: 1 } }),
        };
        return { machine: this.machine, load() {} };
    }

    /** What the Start button does. The first statement is the one initDebugger() steps over. */
    start(program) {
        this.program = [() => {}, ...program];
        this.setIsSimulationRunning(true);
        this.initDebugger("");
        this.step();
    }

    /** What the Pause button does. */
    pause() {
        this.setIsSimulationPaused(true);
        this.setIsSimulationRunning(false);
    }

    /** What the Start button does after a pause. */
    continue() {
        this.setIsSimulationRunning(true);
        this.setIsSimulationPaused(false);
        this.resume();
    }
}

let runner;
let scenario;
let log;

beforeEach(() => {
    jest.useFakeTimers();
    runner = new TestRunner();
    scenario = fakeScenario();
    runner.setCurrentScenario(scenario);
    log = [];
});

afterEach(() => {
    runner.cancelLoop();
    jest.useRealTimers();
});

const sleep = (time) => () => runner.simulationSandbox.sleep(time);
const mark = (name) => () => log.push(name);
const forever = () => () => runner.simulationSandbox.sleep(1e9);

describe("a wait", () => {
    test.each([
        ["a calculation", 50 * 2],
        ["a decimal number", 99.5],
        ["a text with a number", "100"],
    ])("takes the time the program gave: %s", (_, time) => {
        runner.start([sleep(time), mark("after"), forever()]);
        jest.advanceTimersByTime(80);
        expect(log).toEqual([]);
        jest.advanceTimersByTime(60);
        expect(log).toEqual(["after"]);
    });

    test("is found wherever the program calls it, also inside a function with a parameter", () => {
        const wait = (time) => runner.simulationSandbox.sleep(time);
        runner.start([() => wait(500), mark("after"), forever()]);
        jest.advanceTimersByTime(450);
        expect(log).toEqual([]);
        jest.advanceTimersByTime(100);
        expect(log).toEqual(["after"]);
    });

    test("of 1 second takes 1 second, within a timer tick", () => {
        runner.start([sleep(1000), mark("after"), forever()]);
        jest.advanceTimersByTime(990);
        expect(log).toEqual([]);
        jest.advanceTimersByTime(20);
        expect(log).toEqual(["after"]);
    });

    test("lets the scenario go on: one update per 16 ms", () => {
        runner.start([sleep(160), forever()]);
        const before = scenario.updates;
        jest.advanceTimersByTime(159);
        expect(scenario.updates - before).toBe(9);
        jest.advanceTimersByTime(2);
        // the tenth update of the wait, and the update after the next step
        expect(scenario.updates - before).toBe(11);
    });

    test("that is zero, negative or not a number is no wait", () => {
        runner.start([sleep(0), sleep(-5), sleep("abc"), mark("after"), forever()]);
        jest.advanceTimersByTime(16 * 4 + 1);
        expect(log).toEqual(["after"]);
    });
});

describe("pause", () => {
    test("keeps the rest of a wait", () => {
        runner.start([sleep(1000), mark("after"), forever()]);
        jest.advanceTimersByTime(300);
        runner.pause();
        jest.advanceTimersByTime(5000);
        expect(log).toEqual([]);

        runner.continue();
        jest.advanceTimersByTime(600);
        expect(log).toEqual([]);
        jest.advanceTimersByTime(150);
        expect(log).toEqual(["after"]);
    });

    test("stops the scenario's updates", () => {
        runner.start([sleep(1000), forever()]);
        jest.advanceTimersByTime(100);
        runner.pause();
        const updates = scenario.updates;
        jest.advanceTimersByTime(1000);
        expect(scenario.updates).toBe(updates);
        expect(scenario.paused).toBe(true);
    });

    test("and a quick resume do not make the program run twice as fast", () => {
        let steps = 0;
        runner.start([() => steps++]);
        jest.advanceTimersByTime(8);
        runner.pause();
        runner.continue(); // the timer from before the pause is still to come
        const before = steps;
        jest.advanceTimersByTime(320);
        // the program is two statements long: 20 timer ticks run it 10 times, not 20 times
        expect(steps - before).toBeGreaterThanOrEqual(9);
        expect(steps - before).toBeLessThanOrEqual(11);
    });

    test("a step skips the rest of a wait", () => {
        runner.start([sleep(60000), mark("after"), forever()]);
        jest.advanceTimersByTime(100);
        runner.pause();
        runner.setIsDebugging(true);
        runner.step(true);
        runner.setIsDebugging(false);
        expect(log).toEqual(["after"]);
        expect(runner.isSimulationPaused).toBe(true);
    });
});

describe("the end of a run", () => {
    test("an error of the program ends the run and is reported once", () => {
        const ended = jest.fn();
        runner.onRunEnded = ended;
        runner.start([mark("one"), () => { throw new Error("LCD row does not exist"); }, mark("never")]);
        jest.advanceTimersByTime(1000);

        expect(log).toEqual(["one"]);
        expect(ended).toHaveBeenCalledTimes(1);
        expect(ended.mock.calls[0][0].message).toBe("LCD row does not exist");
        expect(runner.isSimulationRunning).toBe(false);
        expect(runner.isSimulationPaused).toBe(false);
        expect(runner.endedByItself).toBe(true);
        expect(scenario.running).toBe(false);
    });

    test("an error the machine reports itself ends the run too", () => {
        const ended = jest.fn();
        runner.onRunEnded = ended;
        runner.start([() => runner.machine.emit("error", new Error("x is not defined")), mark("never")]);
        jest.advanceTimersByTime(1000);

        expect(log).toEqual([]);
        expect(ended).toHaveBeenCalledTimes(1);
        expect(ended.mock.calls[0][0].message).toBe("x is not defined");
    });

    test("a program that ends is reported without an error", () => {
        const ended = jest.fn();
        runner.onRunEnded = ended;
        runner.start([mark("one"), () => { runner.machine.halted = true; }, mark("never")]);
        jest.advanceTimersByTime(1000);

        expect(log).toEqual(["one"]);
        expect(ended).toHaveBeenCalledTimes(1);
        expect(ended.mock.calls[0][0]).toBeNull();
        expect(runner.isSimulationRunning).toBe(false);
    });

    test("Stop during a wait leaves no timer that updates the scenario", () => {
        runner.start([sleep(1000), mark("after"), forever()]);
        jest.advanceTimersByTime(100);
        runner.setIsSimulationRunning(false);
        runner.setIsSimulationPaused(false);
        runner.resetDwenguino();
        runner.resetScenario();
        const updates = scenario.updates;
        jest.advanceTimersByTime(5000);
        expect(scenario.updates).toBe(updates);
        expect(log).toEqual([]);
    });
});
