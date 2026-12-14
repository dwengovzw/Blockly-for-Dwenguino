/**
 * Runs the program of the blocks in simulated time (REFACTORING_PLAN.md, A12.2).
 *
 * The program is JavaScript that the blocks generate. JS-Interpreter runs it in small steps, with
 * no access to the page: it can only call the functions it is given. This class owns the simulated
 * clock. It knows nothing of the page, of Blockly or of a scenario: the simulation runner
 * (simulation_runner.ts) calls it once per frame and shows what it reports.
 *
 * Time:
 * - In real time one step of the interpreter costs STEP_COST_MS of simulated time, which makes a
 *   block cost about 50 µs. A frame advances the simulated clock by the time that passed on the
 *   real clock. A wait moves the simulated clock and costs no computing.
 * - When the computer cannot run the steps of a frame within COMPUTE_BUDGET_MS, the frame ends
 *   early: simulated time then runs slower than the clock. The result of the program stays the
 *   same, because it depends on simulated time only.
 * - At a block pace, and for the Step button, a block takes one step of the scenario
 *   (SCENARIO_STEP_MS), as in the simulator before A12.2. A wait is played in real time.
 * - The scenario gets one step for every SCENARIO_STEP_MS of simulated time, however many blocks
 *   ran in between.
 */
import Interpreter from "./js_interpreter.js";

/** Simulated time of one step of the interpreter. A simple block is about 20 steps. */
export const STEP_COST_MS = 0.0025;
/** Simulated time between two steps of the scenario. */
export const SCENARIO_STEP_MS = 16;
/**
 * The most real time one frame makes up for. A computer that draws ten frames per second still
 * keeps real time; a tab that was hidden does not catch up.
 */
export const MAX_FRAME_MS = 100;
/** The computing one frame may take before it ends early. */
export const COMPUTE_BUDGET_MS = 10;
/** Steps of the interpreter between two looks at the clock. */
const CHUNK_STEPS = 250;
/** The most steps spent looking for the next block in one go; the search goes on in the next frame. */
const BLOCK_SEARCH_STEPS = 50000;
/** The sum of many step costs can end a hair below a whole step of the scenario. */
const TIME_EPSILON_MS = 1e-9;
/** A program that calls itself without end is stopped here, before the page runs out of memory. */
const MAX_STACK_DEPTH = 5000;

/** The name of the function the generated code calls before each block (Blockly's statement prefix). */
export const BLOCK_MARKER = "highlightBlock";
/** The name of the function a wait block calls, as DwenguinoSimulation.sleep(ms). */
const WAIT_FUNCTION = "sleep";

/** The speeds the user can choose. */
export type Pace = "realtime" | "blocks10" | "blocks2";
/** Real time between two blocks at a block pace, in ms. */
export const BLOCK_INTERVAL_MS: Record<Exclude<Pace, "realtime">, number> = { blocks10: 100, blocks2: 500 };

export const PROGRAM_ERRORS = {
    tooDeep: "The program calls itself without end",
};

export interface RunnerHost {
    /** The functions of the program: it calls them as DwenguinoSimulation.name(...). */
    functions: Record<string, (...args: unknown[]) => unknown>;
    /** Names the program reads as values: the pin names of the board. */
    constants: Record<string, number | string>;
    /** SCENARIO_STEP_MS of simulated time has passed. */
    scenarioStep(): void;
    /** The real time in ms, to keep a frame within its computing budget. */
    now(): number;
}

type StopReason = "block" | "wait" | "end" | "steps";

/** A program that cannot be read, with the block the fault is in when that is known. */
export class ProgramSyntaxError extends Error {
    blockId: string | null;
    constructor(message: string, blockId: string | null) {
        super(message);
        this.name = "ProgramSyntaxError";
        this.blockId = blockId;
    }
}

export class ProgramRunner {
    /** Simulated time since the start of the program, in ms. */
    simTime = 0;
    /**
     * The block the program is at: the one that runs next, or the wait it is in. After an error
     * the block that gave it; null when the program ended by itself.
     */
    currentBlock: string | null = null;
    /** True when the program has ended, by itself or with an error. */
    ended = false;
    /** The error that ended the program, or null. */
    error: Error | null = null;
    /** True while a step of the Step button is not complete: its block started a wait. */
    stepping = false;
    /** What the last frame did: the real time it stood for and the simulated time it made. */
    lastFrame = { real: 0, simulated: 0 };

    private host: RunnerHost;
    private interpreter: any = null;
    /** The simulated time at which the wait the program is in ends. */
    private waitUntil = 0;
    private scenarioSteps = 0;
    /** Real time since the last block, at a block pace. */
    private sinceBlock = 0;
    private waitRequested = 0;
    private blockReached = false;
    /** Real time of the last frame that was less than one step of the interpreter. */
    private carry = 0;
    /** The simulated time at which the next step of the scenario is due. */
    private nextScenarioStep = SCENARIO_STEP_MS - TIME_EPSILON_MS;

    constructor(host: RunnerHost) {
        this.host = host;
    }

    /**
     * Reads a program and puts it at its start.
     * @throws {ProgramSyntaxError} when the code cannot be read, for instance because a block has
     *   an empty input
     */
    load(code: string): void {
        this.simTime = 0;
        this.currentBlock = null;
        this.ended = false;
        this.error = null;
        this.stepping = false;
        this.lastFrame = { real: 0, simulated: 0 };
        this.waitUntil = 0;
        this.scenarioSteps = 0;
        this.carry = 0;
        this.nextScenarioStep = SCENARIO_STEP_MS - TIME_EPSILON_MS;
        this.sinceBlock = Infinity; // the first block is shown at once (see frameAtBlockPace)
        this.waitRequested = 0;
        this.blockReached = false;
        this.interpreter = null;
        try {
            this.interpreter = new Interpreter(code, (interpreter: any, globalObject: any) => this.define(interpreter, globalObject));
        } catch (e) {
            this.ended = true;
            throw new ProgramSyntaxError(e instanceof Error ? e.message : String(e), blockBefore(code, e));
        }
    }

    /** True while the program is in a wait that is not over. */
    get waiting(): boolean {
        return this.waitUntil > this.simTime;
    }

    /**
     * Advances the simulation by the real time that passed since the last frame.
     * @param realDtMs the real time since the last frame
     * @param pace the speed the user chose
     */
    frame(realDtMs: number, pace: Pace): void {
        const real = Math.min(Math.max(realDtMs, 0), MAX_FRAME_MS);
        const start = this.simTime;
        if (this.interpreter && !this.ended) {
            if (this.stepping) {
                this.frameOfStep(real);
            } else if (pace === "realtime") {
                this.frameInRealTime(real);
            } else {
                this.frameAtBlockPace(real, BLOCK_INTERVAL_MS[pace]);
            }
        }
        // The real time as it passed, not as it was made up for: a frame that was too long counts
        // as time the simulation fell behind.
        this.lastFrame = { real: Math.max(realDtMs, 0), simulated: this.simTime - start };
    }

    /**
     * Runs one block, for the Step button, and stops before the next one. A wait the program is
     * in is cut short. When the block itself starts a wait, `stepping` stays true: frame() then
     * plays the wait and goes to the next block.
     */
    step(): void {
        if (!this.interpreter || this.ended) {
            return;
        }
        this.waitUntil = this.simTime;
        this.stepping = true;
        this.runBlock();
        this.stepping = this.waiting && !this.ended;
    }

    private frameInRealTime(real: number): void {
        // What was left of the last frame, less than one step, is added to this one: the simulated
        // clock does not drift from the real one.
        const target = this.simTime + real + this.carry;
        this.carry = 0;
        const deadline = this.host.now() + COMPUTE_BUDGET_MS;
        while (this.simTime < target && !this.ended) {
            if (this.waiting) {
                this.advanceTo(Math.min(this.waitUntil, target));
                continue;
            }
            const stepsLeft = Math.floor((target - this.simTime) / STEP_COST_MS + TIME_EPSILON_MS);
            if (stepsLeft < 1) {
                this.carry = target - this.simTime;
                break;
            }
            this.settle(this.run(Math.min(CHUNK_STEPS, stepsLeft), false, STEP_COST_MS));
            if (this.host.now() >= deadline) {
                break; // the computer cannot keep up: the rest of this frame's time is not simulated
            }
        }
    }

    private frameAtBlockPace(real: number, interval: number): void {
        if (this.waiting) {
            this.advanceTo(Math.min(this.waitUntil, this.simTime + real));
            if (this.waiting) {
                return;
            }
            this.sinceBlock = interval; // the wait was this block's time: the next block is due
        } else if (this.sinceBlock === Infinity) {
            this.sinceBlock = interval;
        } else {
            this.sinceBlock += real;
        }
        if (this.sinceBlock >= interval) {
            // What is over stays: the pace is exact, whatever the length of a frame.
            this.sinceBlock = Math.min(this.sinceBlock - interval, interval);
            this.runBlock();
        }
    }

    private frameOfStep(real: number): void {
        this.advanceTo(Math.min(this.waitUntil, this.simTime + real));
        if (!this.waiting) {
            this.runBlock();
            this.stepping = this.waiting && !this.ended;
        }
    }

    /** Runs up to the next block, or to a wait or the end, and counts it as one step of the scenario. */
    private runBlock(): void {
        const reason = this.run(BLOCK_SEARCH_STEPS, true, 0);
        if (this.ended) {
            return;
        }
        this.advanceTo(this.simTime + SCENARIO_STEP_MS);
        this.settle(reason);
    }

    private settle(reason: StopReason): void {
        if (this.ended) {
            return;
        }
        if (reason === "wait") {
            this.waitUntil = this.simTime + this.waitRequested;
            this.waitRequested = 0;
        } else if (reason === "end") {
            this.ended = true;
            this.currentBlock = null; // no block runs anymore (after an error the block stays)
        }
    }

    /**
     * Runs steps of the interpreter until one of the reasons to stop. An error ends the program.
     * @param cost the simulated time of each step. The clock moves with every step, so that the
     *   moment of each thing the program does, and of each step of the scenario, does not depend
     *   on where a frame happened to end.
     */
    private run(maxSteps: number, stopAtBlock: boolean, cost: number): StopReason {
        this.blockReached = false;
        let steps = 0;
        try {
            while (steps < maxSteps) {
                const more = this.interpreter.step();
                steps++;
                if (cost > 0) {
                    this.simTime += cost;
                    if (this.simTime >= this.nextScenarioStep) {
                        this.advanceTo(this.simTime);
                    }
                }
                if (this.waitRequested > 0) {
                    return "wait";
                }
                if (!more) {
                    return "end";
                }
                if (stopAtBlock && this.blockReached) {
                    return "block";
                }
                if (this.interpreter.getStateStack().length > MAX_STACK_DEPTH) {
                    throw new Error(PROGRAM_ERRORS.tooDeep);
                }
            }
        } catch (e) {
            this.error = e instanceof Error ? e : new Error(String(e));
            this.ended = true;
        }
        return "steps";
    }

    /** Moves the simulated clock, and gives the scenario the steps that are due. */
    private advanceTo(time: number): void {
        this.simTime = Math.max(this.simTime, time);
        while (this.simTime >= this.nextScenarioStep) {
            this.scenarioSteps++;
            this.nextScenarioStep = (this.scenarioSteps + 1) * SCENARIO_STEP_MS - TIME_EPSILON_MS;
            this.host.scenarioStep();
        }
    }

    /** Gives the program its functions and the names it may read. It gets nothing else. */
    private define(interpreter: any, globalObject: any): void {
        const api = interpreter.nativeToPseudo({});
        interpreter.setProperty(globalObject, "DwenguinoSimulation", api);
        for (const name of Object.keys(this.host.functions)) {
            const fn = this.host.functions[name];
            interpreter.setProperty(api, name, interpreter.createNativeFunction((...args: unknown[]) =>
                interpreter.nativeToPseudo(fn(...args.map((arg) => interpreter.pseudoToNative(arg))))));
        }
        interpreter.setProperty(api, WAIT_FUNCTION, interpreter.createNativeFunction((ms: unknown) => {
            const time = Number(ms);
            if (Number.isFinite(time) && time > 0) {
                this.waitRequested += time;
            }
        }));
        interpreter.setProperty(globalObject, BLOCK_MARKER, interpreter.createNativeFunction((id: unknown) => {
            this.currentBlock = typeof id === "string" ? id : null;
            this.blockReached = true;
        }));
        for (const name of Object.keys(this.host.constants)) {
            interpreter.setProperty(globalObject, name, this.host.constants[name]);
        }
    }
}

/**
 * The block a syntax error is in: the last block marker before the place of the error.
 * @param code the generated program
 * @param error the parser's error; it has the place as `pos`, or as "(line:column)" in its message
 */
function blockBefore(code: string, error: unknown): string | null {
    let position: number | null = null;
    const e = error as { pos?: unknown; message?: unknown };
    if (e && typeof e.pos === "number") {
        position = e.pos;
    } else {
        const place = /\((\d+):(\d+)\)\s*$/.exec(String(e && e.message));
        if (place) {
            const lines = code.split("\n").slice(0, Number(place[1]) - 1);
            position = lines.reduce((sum, line) => sum + line.length + 1, 0) + Number(place[2]);
        }
    }
    if (position === null) {
        return null;
    }
    const markers = code.slice(0, position).match(new RegExp(BLOCK_MARKER + "\\('([^']*)'\\)", "g"));
    if (!markers) {
        return null;
    }
    const last = markers[markers.length - 1];
    return last.slice(BLOCK_MARKER.length + 2, -2);
}
