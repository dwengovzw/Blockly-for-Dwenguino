/**
 * What is wrong in a circuit as it is built, without a program (REFACTORING_PLAN.md A15.13): for
 * the teacher's overview of handed-in work. live.ts tells what goes wrong while a program runs;
 * here the circuit is tried instead: at rest, with everything that can be held down held, and
 * with every pin that has something in its socket made high and low in turn.
 *
 * Only what is wrong whatever the program does is reported. A pin is tried one at a time, with
 * the others measuring, and with the buttons released: a button from a pin to − is how a button
 * is wired, and is no fault. Of a pin that is tried, only an LED that breaks is counted: too
 * much current through a pin alone can also be a potentiometer at its end or a sensor that
 * answers, on a pin the program only reads.
 */
import type { BoardKey } from "../../../../../../shared/types/boards";
import { socketsOf, type Circuit } from "./circuit";
import { partDescription } from "./parts/index";
import type { PartInputs } from "./parts/part";
import { LiveSolver, type LiveConditions } from "./live";
import { makeNetlist, netOfSocket } from "./solver/netlist";

export type ReportProblem =
    /** + and − are joined by metal only; `held`: only while a button is held down. */
    | { kind: "short"; held: boolean }
    /** An LED gets more current than it is made for when this pin is switched: it has no resistor. */
    | { kind: "ledBreaks"; part: string; pin: string }
    /** A pin is joined to a supply socket by metal only: switching it the other way is a short through the pin. */
    | { kind: "pinOnSupply"; pin: string; supply: string }
    /** A pin gets a higher voltage than the board works at. */
    | { kind: "pinVoltage"; pin: string; volt: number; maxVolt: number }
    /** A module that is connected to a pin has no supply. */
    | { kind: "noSupply"; part: string }
    | { kind: "unsolved" };

export interface CircuitReport {
    parts: number;
    wires: number;
    problems: ReportProblem[];
}

const PIN_NET = /^(D|A)\d+$/;
/** The nets that supply; "GND" is the −. */
const SUPPLY_NETS = ["GND", "VCC", "IOREF", "5V", "3V3"];

/** The report of a circuit on a board; null for an empty breadboard. */
export function circuitReport(circuit: Circuit, board: BoardKey): CircuitReport | null {
    if (circuit.parts.length === 0 && circuit.wires.length === 0) {
        return null;
    }
    const problems: ReportProblem[] = [];
    const seen = new Set<string>();
    const add = (key: string, problem: ReportProblem): void => {
        if (!seen.has(key)) {
            seen.add(key);
            problems.push(problem);
        }
    };
    const solver = new LiveSolver();
    const conditions = (duties: Record<string, number>, inputs: Record<string, PartInputs> = {}): LiveConditions =>
        ({ board, duties, pullups: [], read: new Set(), signals: {}, inputs, broken: new Set() });

    // At rest: every pin measures.
    const rest = solver.solve(circuit, conditions({}));
    for (const problem of rest.view.problems) {
        if (problem.kind === "short") {
            add("short", { kind: "short", held: false });
        } else if (problem.kind === "pinVoltage" || problem.kind === "noSupply" || problem.kind === "unsolved") {
            add(problem.kind + ("part" in problem ? problem.part : "pin" in problem ? problem.pin : ""), problem);
        }
    }
    rest.broken.forEach((part) => add("ledBreaks" + part, { kind: "ledBreaks", part, pin: "" }));
    if (seen.has("short") || seen.has("unsolved")) {
        return { parts: circuit.parts.length, wires: circuit.wires.length, problems };
    }

    // With everything held that can be held: a button that joins + and −.
    const held: Record<string, PartInputs> = {};
    for (const part of circuit.parts) {
        if (partDescription(part.type)?.hold) {
            held[part.id] = { pressed: true };
        }
    }
    if (Object.keys(held).length > 0 && solver.solve(circuit, conditions({}, held)).view.problems.some((problem) => problem.kind === "short")) {
        add("shortHeld", { kind: "short", held: true });
    }

    // The pins with something in their socket, each in turn.
    const netlist = makeNetlist(circuit);
    const used = new Set<string>();
    for (const item of [...circuit.parts, ...circuit.wires]) {
        for (const socketId of socketsOf(circuit, item.id)) {
            const net = netOfSocket(socketId);
            if (net && PIN_NET.test(net)) {
                used.add(net);
            }
        }
    }
    for (const pin of [...used].sort()) {
        const node = netlist.nodeOfNet.get(pin);
        const supply = node === undefined ? undefined : netlist.nodes[node].find((net) => SUPPLY_NETS.includes(net));
        if (supply) {
            add("pinOnSupply" + pin, { kind: "pinOnSupply", pin, supply });
            continue;
        }
        for (const duty of [1, 0]) {
            solver.solve(circuit, conditions({ [pin]: duty })).broken.forEach((part) => add("ledBreaks" + part, { kind: "ledBreaks", part, pin }));
        }
    }
    return { parts: circuit.parts.length, wires: circuit.wires.length, problems };
}
