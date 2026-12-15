/**
 * The circuit while a program runs (REFACTORING_PLAN.md A12.9): from what the board's pins do
 * to what the user sees and what the program reads.
 *
 * A pin that is high a share of the time (PWM, or a program that switches faster than the
 * screen) is not solved as a lower voltage: an LED would then stay dark below its own voltage,
 * and too much current would go unseen. The step is cut in phases instead. All pins start high
 * together, as the timers of the board make them, and each goes low after its share; every
 * phase is solved with its pins high or low, and currents and voltages are the average over
 * the phases. Too much current in one phase is too much.
 */
import type { BoardKey } from "../../../../../../shared/types/boards.ts";
import { BOARD_PINS } from "../../../../../../shared/types/board_pins.ts";
import type { Circuit } from "./circuit";
import { partDescription } from "./parts/index";
import type { PartInputs } from "./parts/part";
import type { LiveProblem, LiveView, PartView } from "./live_view";
import { boardConditions, type PinState } from "./solver/board_conditions";
import { netOfSocket } from "./solver/netlist";
import { solveCircuit, type Solution } from "./solver/solve";

export interface LiveConditions {
    board: BoardKey;
    /** The pins the program drives, by their net (D13): the share of the time each is high, 0 to 1. */
    duties: Record<string, number>;
    /** The pins with a pull-up resistor on the board (those of its own buttons). */
    pullups: readonly string[];
    /** The pins the program reads. */
    read: ReadonlySet<string>;
    /** What the user does to the parts now. */
    inputs: Record<string, PartInputs>;
    /** The LEDs that broke earlier in this run. */
    broken: ReadonlySet<string>;
}

export interface LiveResult {
    view: LiveView;
    /** For every pin of the shield: its voltage, or null when nothing decides it; `loose` when something is in its socket all the same. */
    pins: Record<string, { volt: number | null; loose: boolean }>;
    /** The broken LEDs after this step: those of before and the new ones. */
    broken: Set<string>;
}

/** A share of the time is counted in steps of this size, so that a fading LED needs few different answers. */
const DUTY_STEPS = 20;
/** Below this current an LED gives no light one can see, in ampere. */
const DARK_AMP = 0.00002;

interface Phase {
    weight: number;
    solution: Solution;
}

/** Solves a circuit step after step, and keeps the answers of a step for the next one. */
export class LiveSolver {
    private cache = new Map<string, Solution>();
    private cachedFor = "";
    private cachedCircuit: Circuit | null = null;

    solve(circuit: Circuit, conditions: LiveConditions): LiveResult {
        const broken = new Set(conditions.broken);
        // An LED that breaks changes the circuit: solve again without it, until no more break.
        for (;;) {
            const phases = this.phases(circuit, conditions, broken);
            const newlyBroken = new Set<string>();
            for (const { solution } of phases) {
                for (const problem of solution.problems) {
                    if (problem.kind === "ledCurrent") {
                        newlyBroken.add(problem.part);
                    }
                }
            }
            if (newlyBroken.size === 0) {
                return { ...this.result(circuit, conditions, broken, phases), broken };
            }
            newlyBroken.forEach((part) => broken.add(part));
        }
    }

    private phases(circuit: Circuit, conditions: LiveConditions, broken: ReadonlySet<string>): Phase[] {
        const working: Circuit = broken.size === 0 ? circuit : { parts: circuit.parts.filter((part) => !broken.has(part.id)), wires: circuit.wires };
        const key = conditions.board + JSON.stringify([conditions.inputs, [...broken].sort(), conditions.pullups]);
        if (circuit !== this.cachedCircuit || key !== this.cachedFor || this.cache.size > 200) {
            this.cache.clear();
            this.cachedCircuit = circuit;
            this.cachedFor = key;
        }
        const high = BOARD_PINS[conditions.board].voltage;
        const duties = Object.entries(conditions.duties).map(([pin, duty]) => [pin, Math.round(Math.max(0, Math.min(1, duty)) * DUTY_STEPS) / DUTY_STEPS] as const);
        const ends = [...new Set(duties.map(([, duty]) => duty).filter((duty) => duty > 0 && duty < 1)), 1].sort((a, b) => a - b);
        const phases: Phase[] = [];
        let start = 0;
        for (const end of ends) {
            const pins: Record<string, PinState> = {};
            for (const pin of conditions.pullups) {
                pins[pin] = { mode: "input", pullup: true };
            }
            for (const [pin, duty] of duties) {
                pins[pin] = { mode: "output", volt: duty >= end ? high : 0 };
            }
            const phaseKey = JSON.stringify(pins);
            let solution = this.cache.get(phaseKey);
            if (!solution) {
                solution = solveCircuit(working, boardConditions(conditions.board, pins), conditions.inputs);
                this.cache.set(phaseKey, solution);
            }
            phases.push({ weight: end - start, solution });
            start = end;
        }
        return phases;
    }

    private result(circuit: Circuit, conditions: LiveConditions, broken: ReadonlySet<string>, phases: Phase[]): Omit<LiveResult, "broken"> {
        const problems: LiveProblem[] = [];
        const seen = new Map<string, LiveProblem>();
        const add = (key: string, problem: LiveProblem): void => {
            const before = seen.get(key);
            if (!before) {
                seen.set(key, problem);
                problems.push(problem);
            } else if ("amp" in before && "amp" in problem && Math.abs(problem.amp) > Math.abs(before.amp)) {
                before.amp = problem.amp;
            } else if ("volt" in before && "volt" in problem && problem.volt > before.volt) {
                before.volt = problem.volt;
            }
        };
        broken.forEach((part) => add("ledBroken" + part, { kind: "ledBroken", part }));
        const loose = new Set<string>();
        for (const { solution } of phases) {
            for (const problem of solution.problems) {
                if (problem.kind === "short" || problem.kind === "unsolved") {
                    add(problem.kind, { kind: problem.kind });
                } else if (problem.kind === "looseInput") {
                    loose.add(problem.pin);
                    if (conditions.read.has(problem.pin)) {
                        add("looseInput" + problem.pin, { kind: "looseInput", pin: problem.pin });
                    }
                } else if (problem.kind === "pinCurrent" || problem.kind === "pinVoltage") {
                    add(problem.kind + problem.pin, { ...problem });
                }
            }
        }

        const solved = phases.every((phase) => phase.solution.solved);
        /** The average over the phases; null when a phase has no value. */
        const mean = (value: (solution: Solution) => number | null | undefined): number | null => {
            let sum = 0;
            for (const { weight, solution } of phases) {
                const one = value(solution);
                if (one === null || one === undefined) {
                    return null;
                }
                sum += weight * one;
            }
            return sum;
        };

        const volts: Record<string, number | null> = {};
        const pins: LiveResult["pins"] = {};
        for (const net of Object.keys(phases[0].solution.volts)) {
            volts[net] = solved ? mean((solution) => solution.volts[net]) : null;
        }
        for (const pin of Object.keys(phases[0].solution.pins)) {
            pins[pin] = { volt: volts[pin], loose: solved && loose.has(pin) };
        }

        const parts: Record<string, PartView> = {};
        for (const part of circuit.parts) {
            const description = partDescription(part.type);
            if (!description) {
                continue;
            }
            const isBroken = broken.has(part.id);
            const elements = description.electrical(part.props, conditions.inputs[part.id] ?? {});
            const index = elements.findIndex((element) => element.kind !== "link");
            const amp = solved && !isBroken && index >= 0 ? mean((solution) => solution.amps[part.id]?.[index]) : null;
            const [from, to] = [netOfSocket(part.at[0]), netOfSocket(part.at[1])];
            const volt = solved && from && to
                ? mean((solution) => (solution.volts[from] === null || solution.volts[to] === null ? null : (solution.volts[from] as number) - (solution.volts[to] as number)))
                : null;
            const element = elements[index];
            // The eye sees a little current well: the square root makes 1 mA a quarter as bright as 20 mA.
            const light = element && element.kind === "diode" && amp !== null && amp > DARK_AMP ? Math.sqrt(Math.min(1, amp / element.maxAmp)) : 0;
            parts[part.id] = { amp, volt, light, broken: isBroken };
        }
        return { view: { parts, volts, inputs: conditions.inputs, problems }, pins };
    }
}
