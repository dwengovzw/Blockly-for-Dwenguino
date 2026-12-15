/**
 * The circuit solver of the breadboard (REFACTORING_PLAN.md A12.8): the voltage of every net
 * and the current through every part, for the steady state. No capacitors, no coils, nothing
 * over time.
 *
 * Method: nodal analysis. The supply sockets are nodes of a known voltage. A pin that gives a
 * voltage is that voltage behind a small resistance, so the current it gives has a limit, as
 * on the real chip. An LED is a diode (Shockley's equation) with a small resistance in series;
 * the equations are then not linear and are solved by Newton's method, with the usual limit on
 * the step of a diode's voltage.
 */
import type { Circuit } from "../circuit";
import type { PartInputs } from "../parts/part";
import type { BoardConditions } from "./board_conditions";
import { makeNetlist, netOfSocket, type NetDiode, type Netlist } from "./netlist";

/** What is wrong in a circuit. Currents in ampere, voltages in volt. */
export type CircuitProblem =
    /** Two supply sockets of a different voltage are joined by metal only, or over 1 A flows. */
    | { kind: "short"; nets: string[] }
    /** More current through an LED than it is made for. */
    | { kind: "ledCurrent"; part: string; amp: number; maxAmp: number }
    /** More current out of or into a pin than it is made for. */
    | { kind: "pinCurrent"; pin: string; amp: number; maxAmp: number }
    /** A pin that measures and has something in its socket, but no path to any voltage. */
    | { kind: "looseInput"; pin: string }
    /** A higher voltage on a pin than the board works at. */
    | { kind: "pinVoltage"; pin: string; volt: number; maxVolt: number }
    /** The solver found no answer. */
    | { kind: "unsolved" };

export interface PinResult {
    /** The voltage on the pin; null when nothing decides it. */
    volt: number | null;
    /** The current the pin gives (positive) or takes (negative). */
    amp: number;
}

export interface Solution {
    /** False for a short or when no answer was found: then there are no voltages or currents. */
    solved: boolean;
    /** The voltage of every net of the shield (expansion_board.ts); null when nothing decides it. */
    volts: Record<string, number | null>;
    /**
     * The current through each element of a part, in the order of its `electrical()`: from its
     * `a` to its `b`. null for a link (the contacts of a button).
     */
    amps: Record<string, (number | null)[]>;
    /** Every pin of the board that is on the shield, by its net. */
    pins: Record<string, PinResult>;
    problems: CircuitProblem[];
}

/** The thermal voltage times the ideality factor of an LED, and the resistance of its leads and chip. */
const DIODE_NVT = 0.05;
const DIODE_OHM = 8;
/** The current at which `forward` of a diode is given. */
const FORWARD_AMP = 0.02;
/** A very small conductance from every node to ground, so that a loose node has an answer. */
const GMIN = 1e-12;
/** A path counts as one that decides a voltage when more than this flows through its diode. */
const LEAK_AMP = 1e-9;
/** More than this from a supply socket is a short. */
const SHORT_AMP = 1;
const MAX_STEPS = 200;
const PIN_NET = /^(D|A)\d+$/;

interface Diode {
    element: NetDiode;
    /** Its node between the resistance and the junction: an unknown of its own. */
    inner: number;
    saturation: number;
    /** Above this voltage the curve goes on as a straight line, so that exp() stays small. */
    knee: number;
    critical: number;
    volt: number;
}

function diodeCurrent(diode: Diode, volt: number): { amp: number; conductance: number } {
    const v = Math.min(volt, diode.knee);
    const e = Math.exp(v / DIODE_NVT);
    const conductance = (diode.saturation / DIODE_NVT) * e;
    const amp = diode.saturation * (e - 1) + (volt - v) * conductance;
    return { amp, conductance: conductance + GMIN };
}

/** The new voltage of a diode in Newton's method, held back where the curve is steep (as SPICE does). */
function limited(diode: Diode, next: number, previous: number): number {
    if (next > diode.critical && Math.abs(next - previous) > 2 * DIODE_NVT) {
        if (previous > 0) {
            const argument = 1 + (next - previous) / DIODE_NVT;
            return argument > 0 ? previous + DIODE_NVT * Math.log(argument) : diode.critical;
        }
        return DIODE_NVT * Math.log(next / DIODE_NVT);
    }
    return next;
}

/** Solves A x = b in place (Gauss with pivoting); null when A has no inverse. */
function solveLinear(a: Float64Array[], b: Float64Array): Float64Array | null {
    const n = b.length;
    for (let column = 0; column < n; column++) {
        let pivot = column;
        for (let row = column + 1; row < n; row++) {
            if (Math.abs(a[row][column]) > Math.abs(a[pivot][column])) {
                pivot = row;
            }
        }
        if (Math.abs(a[pivot][column]) < 1e-300) {
            return null;
        }
        [a[column], a[pivot]] = [a[pivot], a[column]];
        [b[column], b[pivot]] = [b[pivot], b[column]];
        for (let row = column + 1; row < n; row++) {
            const factor = a[row][column] / a[column][column];
            if (factor !== 0) {
                for (let k = column; k < n; k++) {
                    a[row][k] -= factor * a[column][k];
                }
                b[row] -= factor * b[column];
            }
        }
    }
    for (let row = n - 1; row >= 0; row--) {
        let sum = b[row];
        for (let k = row + 1; k < n; k++) {
            sum -= a[row][k] * b[k];
        }
        b[row] = sum / a[row][row];
    }
    return b;
}

function unsolved(netlist: Netlist, problems: CircuitProblem[]): Solution {
    const volts: Record<string, number | null> = {};
    const pins: Record<string, PinResult> = {};
    for (const net of netlist.nodeOfNet.keys()) {
        volts[net] = null;
        if (PIN_NET.test(net)) {
            pins[net] = { volt: null, amp: 0 };
        }
    }
    const amps: Record<string, (number | null)[]> = {};
    netlist.elementCount.forEach((count, part) => { amps[part] = new Array(count).fill(null); });
    return { solved: false, volts, amps, pins, problems };
}

/**
 * Solves a circuit on a board.
 * @param inputs what the user does to the parts now, by part id: `{ p3: { pressed: true } }`
 * @param supplies the supply voltage of each module, by part id; a module without one gives no output
 */
export function solveCircuit(circuit: Circuit, board: BoardConditions, inputs: Record<string, PartInputs> = {}, supplies: Record<string, number> = {}): Solution {
    const netlist = makeNetlist(circuit, inputs, supplies);
    const nodeCount = netlist.nodes.length;

    // The nodes of a known voltage: ground and the supply sockets.
    const fixed: (number | null)[] = new Array(nodeCount).fill(null);
    const rails: Record<string, number> = { ...board.rails, GND: 0 };
    for (let node = 0; node < nodeCount; node++) {
        const supplies = netlist.nodes[node].filter((net) => net in rails);
        if (supplies.length > 0) {
            fixed[node] = rails[supplies[0]];
            const other = supplies.find((net) => Math.abs(rails[net] - rails[supplies[0]]) > 1e-9);
            if (other) {
                return unsolved(netlist, [{ kind: "short", nets: [supplies[0], other] }]);
            }
        }
    }

    // The pins that give a voltage or pull up: the voltage behind the pin and the conductance to it.
    const sources: { pin: string; node: number; volt: number; conductance: number }[] = [];
    const pinNets = [...netlist.nodeOfNet.keys()].filter((net) => PIN_NET.test(net));
    for (const pin of pinNets) {
        const state = board.pins[pin] ?? { mode: "input" };
        const node = netlist.nodeOfNet.get(pin) as number;
        if (state.mode === "output") {
            sources.push({ pin, node, volt: state.volt, conductance: 1 / board.pinOhm });
        } else if (state.pullup) {
            sources.push({ pin, node, volt: board.pinVolt, conductance: 1 / board.pullupOhm });
        }
    }
    // A node with nothing in its sockets needs no equation: it has the voltage of its pin, if any.
    for (const source of sources) {
        if (fixed[source.node] === null && !netlist.used.has(source.node)) {
            fixed[source.node] = source.volt;
        }
    }

    // The unknowns: first the nodes in use without a known voltage, then the inner node of every diode.
    const unknownOf: number[] = new Array(nodeCount).fill(-1);
    let size = 0;
    for (let node = 0; node < nodeCount; node++) {
        if (fixed[node] === null && netlist.used.has(node)) {
            unknownOf[node] = size++;
        }
    }
    const diodes: Diode[] = [];
    for (const element of netlist.elements) {
        if (element.kind === "diode") {
            const junctionVolt = element.forward - FORWARD_AMP * DIODE_OHM;
            const saturation = FORWARD_AMP / (Math.exp(junctionVolt / DIODE_NVT) - 1);
            diodes.push({
                element, inner: size++, saturation,
                knee: DIODE_NVT * Math.log(10 / saturation),
                critical: DIODE_NVT * Math.log(DIODE_NVT / (Math.SQRT2 * saturation)),
                volt: 0,
            });
        }
    }

    // What is the same in every step: resistors, pins, and the resistance of each diode.
    const baseMatrix: Float64Array[] = Array.from({ length: size }, () => new Float64Array(size));
    const baseRight = new Float64Array(size);
    /** A conductance between two places; a place is an unknown (index) or a known voltage. */
    type Place = { unknown: number } | { volt: number };
    const placeOf = (node: number): Place => (unknownOf[node] >= 0 ? { unknown: unknownOf[node] } : { volt: fixed[node] ?? 0 });
    const conduct = (matrix: Float64Array[], right: Float64Array, x: Place, y: Place, g: number): void => {
        if ("unknown" in x) {
            matrix[x.unknown][x.unknown] += g;
            if ("unknown" in y) {
                matrix[x.unknown][y.unknown] -= g;
            } else {
                right[x.unknown] += g * y.volt;
            }
        }
        if ("unknown" in y) {
            matrix[y.unknown][y.unknown] += g;
            if ("unknown" in x) {
                matrix[y.unknown][x.unknown] -= g;
            } else {
                right[y.unknown] += g * x.volt;
            }
        }
    };
    /** A current that flows from x to y through an element. */
    const flow = (right: Float64Array, x: Place, y: Place, amp: number): void => {
        if ("unknown" in x) right[x.unknown] -= amp;
        if ("unknown" in y) right[y.unknown] += amp;
    };

    for (let index = 0; index < size; index++) {
        baseMatrix[index][index] += GMIN;
    }
    for (const element of netlist.elements) {
        if (element.kind === "resistor") {
            conduct(baseMatrix, baseRight, placeOf(element.a), placeOf(element.b), 1 / Math.max(element.ohm, 1e-3));
        } else if (element.kind === "source") {
            // A voltage behind a resistance is a conductance with a current beside it.
            const conductance = 1 / Math.max(element.ohm, 1e-3);
            conduct(baseMatrix, baseRight, placeOf(element.a), placeOf(element.b), conductance);
            flow(baseRight, placeOf(element.b), placeOf(element.a), element.volt * conductance);
        }
    }
    for (const diode of diodes) {
        conduct(baseMatrix, baseRight, placeOf(diode.element.a), { unknown: diode.inner }, 1 / DIODE_OHM);
    }
    for (const source of sources) {
        conduct(baseMatrix, baseRight, placeOf(source.node), { volt: source.volt }, source.conductance);
    }

    // Newton's method over the voltages of the diodes; without diodes one step is the answer.
    let x: Float64Array | null = null;
    let found = false;
    const voltOf = (place: Place, answer: Float64Array): number => ("unknown" in place ? answer[place.unknown] : place.volt);
    for (let step = 0; step < MAX_STEPS && !found; step++) {
        const matrix = baseMatrix.map((row) => row.slice());
        const right = baseRight.slice();
        for (const diode of diodes) {
            const { amp, conductance } = diodeCurrent(diode, diode.volt);
            const inner: Place = { unknown: diode.inner }, cathode = placeOf(diode.element.b);
            conduct(matrix, right, inner, cathode, conductance);
            flow(right, inner, cathode, amp - conductance * diode.volt);
        }
        x = solveLinear(matrix, right);
        if (!x || !x.every(Number.isFinite)) {
            return unsolved(netlist, [{ kind: "unsolved" }]);
        }
        found = true;
        for (const diode of diodes) {
            const next = x[diode.inner] - voltOf(placeOf(diode.element.b), x);
            if (Math.abs(next - diode.volt) > 1e-7) {
                found = false;
            }
            diode.volt = limited(diode, next, diode.volt);
        }
    }
    if (!x || !found) {
        return unsolved(netlist, [{ kind: "unsolved" }]);
    }
    const answer = x;
    const nodeVolt = (node: number): number => voltOf(placeOf(node), answer);

    // The currents.
    const amps: Record<string, (number | null)[]> = {};
    netlist.elementCount.forEach((count, part) => { amps[part] = new Array(count).fill(null); });
    const problems: CircuitProblem[] = [];
    const supplied = new Float64Array(nodeCount); // what leaves each node of a known voltage
    /** Which nodes are joined by something that lets current through. */
    const joined: [number, number][] = [];
    for (const element of netlist.elements) {
        let amp: number;
        if (element.kind === "resistor") {
            amp = (nodeVolt(element.a) - nodeVolt(element.b)) / Math.max(element.ohm, 1e-3);
            joined.push([element.a, element.b]);
        } else if (element.kind === "source") {
            amp = (nodeVolt(element.a) - nodeVolt(element.b) - element.volt) / Math.max(element.ohm, 1e-3);
            joined.push([element.a, element.b]);
        } else {
            const diode = diodes.find((each) => each.element === element) as Diode;
            amp = (nodeVolt(element.a) - answer[diode.inner]) / DIODE_OHM;
            if (Math.abs(amp) > LEAK_AMP) {
                joined.push([element.a, element.b]);
            }
            if (amp > element.maxAmp) {
                problems.push({ kind: "ledCurrent", part: element.part, amp, maxAmp: element.maxAmp });
            }
        }
        amps[element.part][element.index] = amp;
        supplied[element.a] += amp;
        supplied[element.b] -= amp;
    }
    const pinAmp = new Map<string, number>();
    for (const source of sources) {
        const amp = (source.volt - nodeVolt(source.node)) * source.conductance;
        pinAmp.set(source.pin, amp);
        supplied[source.node] -= amp;
    }

    // Which nodes have a voltage that something decides: those with a path to a supply or a pin that gives one.
    const decided: boolean[] = fixed.map((volt) => volt !== null);
    sources.forEach((source) => { decided[source.node] = true; });
    for (let changed = true; changed;) {
        changed = false;
        for (const [a, b] of joined) {
            if (decided[a] !== decided[b]) {
                decided[a] = decided[b] = true;
                changed = true;
            }
        }
    }

    const volts: Record<string, number | null> = {};
    netlist.nodeOfNet.forEach((node, net) => { volts[net] = decided[node] ? nodeVolt(node) : null; });
    const pins: Record<string, PinResult> = {};
    for (const pin of pinNets) {
        const node = netlist.nodeOfNet.get(pin) as number;
        const amp = pinAmp.get(pin) ?? 0;
        pins[pin] = { volt: volts[pin], amp };
        const state = board.pins[pin] ?? { mode: "input" };
        if (Math.abs(amp) > board.pinMaxAmp) {
            problems.push({ kind: "pinCurrent", pin, amp, maxAmp: board.pinMaxAmp });
        }
        if (state.mode === "input" && !decided[node] && netlist.used.has(node)) {
            problems.push({ kind: "looseInput", pin });
        }
        if (decided[node] && nodeVolt(node) > board.pinVolt + 0.3) {
            problems.push({ kind: "pinVoltage", pin, volt: nodeVolt(node), maxVolt: board.pinVolt });
        }
    }
    for (let node = 0; node < nodeCount; node++) {
        if (fixed[node] !== null && Math.abs(supplied[node]) > SHORT_AMP) {
            problems.push({ kind: "short", nets: netlist.nodes[node].filter((net) => net in rails) });
        }
    }
    return { solved: true, volts, amps, pins, problems };
}

/** The voltage at a socket in a solution; null when nothing decides it or the socket does not exist. */
export function voltAt(solution: Solution, socketId: string): number | null {
    const net = netOfSocket(socketId);
    return net ? solution.volts[net] ?? null : null;
}
