/**
 * What the breadboard editor shows of a circuit that works (REFACTORING_PLAN.md A12.9): how
 * bright each LED is, the values the user can read, and what is wrong. live.ts makes it from
 * the solver's answers; the editor (dashboards bundle) only reads it, so this file imports
 * nothing but the parts' types.
 */
import type { PartInputs } from "./parts/part";

/** What is wrong, for the user. Currents in ampere, voltages in volt; a pin by its net (D13, A0). */
export type LiveProblem =
    | { kind: "short" }
    /** More current went through this LED than it is made for: it is dark until Stop or a change of the circuit. */
    | { kind: "ledBroken"; part: string }
    | { kind: "pinCurrent"; pin: string; amp: number; maxAmp: number }
    /** The program reads this pin, and nothing decides its voltage. */
    | { kind: "looseInput"; pin: string }
    | { kind: "pinVoltage"; pin: string; volt: number; maxVolt: number }
    /** A module that is connected to a pin of the board has no supply. */
    | { kind: "noSupply"; part: string }
    | { kind: "unsolved" };

export interface PartView {
    /** The current through the part (its first resistor or LED), averaged over time; null when there is none to give. */
    amp: number | null;
    /** The voltage from its first to its second terminal; null when nothing decides it. */
    volt: number | null;
    /** How bright it is, from 0 to 1; 0 for a part that gives no light. */
    light: number;
    /** How bright each of its elements is, in the order of the part's `electrical()`. */
    lights: number[];
    /** The program's signal the part acts on (a servo's angle, a buzzer's frequency); null when it has none or cannot act. */
    signal: number | null;
    broken: boolean;
}

export interface LiveView {
    parts: Record<string, PartView>;
    /** The voltage of every net of the shield (expansion_board.ts); null when nothing decides it. */
    volts: Record<string, number | null>;
    /** What the user does to the parts now: `{ p3: { pressed: true } }`. */
    inputs: Record<string, PartInputs>;
    problems: LiveProblem[];
}
