/**
 * A circuit on the breadboard (REFACTORING_PLAN.md A12.7): the parts, where their legs are, and
 * the wires. It is the scenario's document, saved with the project as plain JSON:
 *
 *   { parts: [{ id: "p1", type: "led", at: ["c5", "c6"], props: { color: "red" } }],
 *     wires: [{ id: "w1", from: "xr5", to: "a5", color: "red" }] }
 *
 * `at` has the socket of every terminal, in the order of the part's description. A socket holds
 * one leg or one end of a wire, as a real hole does.
 *
 * A circuit is never changed: every change gives a new one, so that undo is a list of circuits.
 * Knows nothing of the page; also read by the dashboards bundle (imports without ".ts").
 */
import { distance, socket, socketAt, type Socket } from "./expansion_board";
import { partDescription } from "./parts/index";
import { defaultProperties, validProperties, type PartDescription, type PartProperties, type PropertyValue } from "./parts/part";

export const DOCUMENT_VERSION = 1;

export const WIRE_COLORS = ["red", "black", "yellow", "green", "blue", "orange", "white"] as const;
export type WireColor = (typeof WIRE_COLORS)[number];

export interface PlacedPart {
    id: string;
    type: string;
    at: string[];
    props: PartProperties;
}

export interface Wire {
    id: string;
    from: string;
    to: string;
    color: WireColor;
}

export interface Circuit {
    parts: readonly PlacedPart[];
    wires: readonly Wire[];
}

export const EMPTY_CIRCUIT: Circuit = { parts: [], wires: [] };

/** Why something cannot be placed. */
export type PlaceProblem =
    | "taken" // a socket already holds a leg or a wire
    | "same" // both ends in one socket
    | "tooFar" // the legs do not reach
    | "tooClose" // the legs cannot be that close
    | "noFit"; // a stiff part with a leg where there is no hole

export type Placed = { ok: true; circuit: Circuit; id: string } | { ok: false; problem: PlaceProblem };

export function isEmpty(circuit: Circuit): boolean {
    return circuit.parts.length === 0 && circuit.wires.length === 0;
}

/** Which part or wire is in each socket: socket id → item id. */
export function occupied(circuit: Circuit, except: string | null = null): Map<string, string> {
    const result = new Map<string, string>();
    for (const part of circuit.parts) {
        if (part.id !== except) {
            part.at.forEach((id) => result.set(id, part.id));
        }
    }
    for (const wire of circuit.wires) {
        if (wire.id !== except) {
            result.set(wire.from, wire.id);
            result.set(wire.to, wire.id);
        }
    }
    return result;
}

/** The part or wire with this id, or null. */
export function findItem(circuit: Circuit, id: string | null): { part: PlacedPart } | { wire: Wire } | null {
    const part = circuit.parts.find((candidate) => candidate.id === id);
    if (part) {
        return { part };
    }
    const wire = circuit.wires.find((candidate) => candidate.id === id);
    return wire ? { wire } : null;
}

/** The sockets an item is in: of a part its terminals in order, of a wire its two ends. */
export function socketsOf(circuit: Circuit, id: string | null): string[] {
    const item = findItem(circuit, id);
    if (!item) {
        return [];
    }
    return "part" in item ? [...item.part.at] : [item.wire.from, item.wire.to];
}

function nextId(prefix: string, items: readonly { id: string }[]): string {
    let highest = 0;
    for (const item of items) {
        const match = new RegExp(`^${prefix}(\\d+)$`).exec(item.id);
        if (match) {
            highest = Math.max(highest, Number(match[1]));
        }
    }
    return prefix + (highest + 1);
}

/** The first problem of these sockets for one item: a double, or one that is taken. */
function socketsProblem(circuit: Circuit, ids: string[], except: string | null): PlaceProblem | null {
    if (new Set(ids).size !== ids.length) {
        return "same";
    }
    const taken = occupied(circuit, except);
    return ids.some((id) => taken.has(id)) ? "taken" : null;
}

/** The problem of two bendable legs in these sockets, or null. */
function legsProblem(description: PartDescription, a: Socket, b: Socket): PlaceProblem | null {
    if (description.placement.kind !== "legs") {
        return null;
    }
    const length = distance(a, b);
    if (length < description.placement.min - 0.01) {
        return a.id === b.id ? "same" : "tooClose";
    }
    return length > description.placement.max + 0.01 ? "tooFar" : null;
}

/**
 * The sockets of a stiff part whose terminal `terminal` is in `anchor`, in a quarter turn
 * (clockwise); null when a leg is where there is no hole.
 */
export function footprintSockets(description: PartDescription, anchor: Socket, rotation: number, terminal = 0): string[] | null {
    if (description.placement.kind !== "footprint") {
        return null;
    }
    const turn = (x: number, y: number): [number, number] => {
        switch (((rotation % 4) + 4) % 4) {
            case 1: return [-y, x];
            case 2: return [-x, -y];
            case 3: return [y, -x];
            default: return [x, y];
        }
    };
    const offsets = description.placement.offsets.map(([x, y]) => turn(x, y));
    const [ax, ay] = offsets[terminal] ?? offsets[0];
    const ids: string[] = [];
    for (const [x, y] of offsets) {
        const found = socketAt(anchor.x + x - ax, anchor.y + y - ay);
        if (!found) {
            return null;
        }
        ids.push(found.id);
    }
    return ids;
}

/** The quarter turn a stiff part is in, from where its first two terminals are. */
export function rotationOf(part: PlacedPart): number {
    const a = socket(part.at[0]);
    const b = socket(part.at[1]);
    if (!a || !b) {
        return 0;
    }
    if (Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)) {
        return b.x >= a.x ? 0 : 2;
    }
    return b.y >= a.y ? 1 : 3;
}

/** The problem of a part of this type in these sockets, or null when it can be there. */
function partProblem(circuit: Circuit, description: PartDescription, at: string[], except: string | null): PlaceProblem | null {
    const sockets = at.map((id) => socket(id));
    if (sockets.length !== description.terminals.length || sockets.some((found) => !found)) {
        return "noFit";
    }
    if (description.placement.kind === "legs") {
        const problem = legsProblem(description, sockets[0] as Socket, sockets[1] as Socket);
        if (problem) {
            return problem;
        }
    } else {
        // Stiff: the sockets must be the footprint in one of its turns.
        const fits = [0, 1, 2, 3].some((rotation) => footprintSockets(description, sockets[0] as Socket, rotation)?.join() === at.join());
        if (!fits) {
            return "noFit";
        }
    }
    return socketsProblem(circuit, at, except);
}

/** Adds a wire between two sockets. */
export function addWire(circuit: Circuit, from: string, to: string, color: WireColor): Placed {
    if (!socket(from) || !socket(to)) {
        return { ok: false, problem: "noFit" };
    }
    const problem = socketsProblem(circuit, [from, to], null);
    if (problem) {
        return { ok: false, problem };
    }
    const id = nextId("w", circuit.wires);
    return { ok: true, id, circuit: { parts: circuit.parts, wires: [...circuit.wires, { id, from, to, color }] } };
}

/** Adds a part with its terminals in these sockets. */
export function addPart(circuit: Circuit, type: string, at: string[], props?: PartProperties): Placed {
    const description = partDescription(type);
    if (!description) {
        return { ok: false, problem: "noFit" };
    }
    const problem = partProblem(circuit, description, at, null);
    if (problem) {
        return { ok: false, problem };
    }
    const id = nextId("p", circuit.parts);
    const part: PlacedPart = { id, type, at: [...at], props: validProperties(description, props ?? defaultProperties(description)) };
    return { ok: true, id, circuit: { parts: [...circuit.parts, part], wires: circuit.wires } };
}

/**
 * Adds a stiff part with its first terminal in `anchor`, in the first of its turns, from
 * `rotation` on, that fits there.
 */
export function addFootprintPart(circuit: Circuit, type: string, anchor: string, rotation: number): Placed {
    const description = partDescription(type);
    const at = socket(anchor);
    if (!description || description.placement.kind !== "footprint" || !at) {
        return { ok: false, problem: "noFit" };
    }
    const sockets = footprintSockets(description, at, rotation);
    return sockets ? addPart(circuit, type, sockets) : { ok: false, problem: "noFit" };
}

/** Takes a part or a wire away. */
export function removeItem(circuit: Circuit, id: string): Circuit {
    return { parts: circuit.parts.filter((part) => part.id !== id), wires: circuit.wires.filter((wire) => wire.id !== id) };
}

/**
 * Moves one end of an item to another socket: the end of a wire, a leg of a part with bendable
 * legs, or a stiff part as a whole, so that this terminal lands in the socket.
 * @param terminal the index of the terminal; of a wire 0 is `from` and 1 is `to`
 */
export function moveTerminal(circuit: Circuit, id: string, terminal: number, to: string): Placed {
    const item = findItem(circuit, id);
    const target = socket(to);
    if (!item || !target) {
        return { ok: false, problem: "noFit" };
    }
    if ("wire" in item) {
        const ends = terminal === 0 ? [to, item.wire.to] : [item.wire.from, to];
        const problem = socketsProblem(circuit, ends, id);
        if (problem) {
            return { ok: false, problem };
        }
        const moved: Wire = { ...item.wire, from: ends[0], to: ends[1] };
        return { ok: true, id, circuit: { parts: circuit.parts, wires: circuit.wires.map((wire) => (wire.id === id ? moved : wire)) } };
    }
    const description = partDescription(item.part.type);
    if (!description) {
        return { ok: false, problem: "noFit" };
    }
    let at: string[] | null;
    if (description.placement.kind === "legs") {
        at = item.part.at.map((socketId, index) => (index === terminal ? to : socketId));
    } else {
        at = footprintSockets(description, target, rotationOf(item.part), terminal);
    }
    if (!at) {
        return { ok: false, problem: "noFit" };
    }
    const problem = partProblem(circuit, description, at, id);
    if (problem) {
        return { ok: false, problem };
    }
    const moved: PlacedPart = { ...item.part, at };
    return { ok: true, id, circuit: { parts: circuit.parts.map((part) => (part.id === id ? moved : part)), wires: circuit.wires } };
}

/** Turns a stiff part to its next turn that fits, around its first terminal. */
export function rotatePart(circuit: Circuit, id: string): Placed {
    const item = findItem(circuit, id);
    const description = item && "part" in item ? partDescription(item.part.type) : null;
    if (!item || !("part" in item) || !description || description.placement.kind !== "footprint") {
        return { ok: false, problem: "noFit" };
    }
    const anchor = socket(item.part.at[0]) as Socket;
    const turns = description.placement.rotations;
    const now = turns.indexOf(rotationOf(item.part));
    for (let step = 1; step < turns.length; step++) {
        const at = footprintSockets(description, anchor, turns[(now + step) % turns.length]);
        if (at && !partProblem(circuit, description, at, id)) {
            const moved: PlacedPart = { ...item.part, at };
            return { ok: true, id, circuit: { parts: circuit.parts.map((part) => (part.id === id ? moved : part)), wires: circuit.wires } };
        }
    }
    return { ok: false, problem: "noFit" };
}

/** Sets a property of a part; a value the part does not know changes nothing. */
export function setProperty(circuit: Circuit, id: string, name: string, value: PropertyValue): Circuit {
    const item = findItem(circuit, id);
    const description = item && "part" in item ? partDescription(item.part.type) : null;
    if (!item || !("part" in item) || !description) {
        return circuit;
    }
    const property = description.properties.find((candidate) => candidate.name === name);
    const valid = property?.kind === "choice"
        ? property.options.some((option) => option.value === value)
        : property?.kind === "range" && typeof value === "number" && Number.isFinite(value);
    if (!valid) {
        return circuit;
    }
    const props = validProperties(description, { ...item.part.props, [name]: value });
    if (JSON.stringify(props) === JSON.stringify(item.part.props)) {
        return circuit;
    }
    return { parts: circuit.parts.map((part) => (part.id === id ? { ...part, props } : part)), wires: circuit.wires };
}

/** Gives a wire another colour. */
export function setWireColor(circuit: Circuit, id: string, color: WireColor): Circuit {
    if (!WIRE_COLORS.includes(color) || !circuit.wires.some((wire) => wire.id === id && wire.color !== color)) {
        return circuit;
    }
    return { parts: circuit.parts, wires: circuit.wires.map((wire) => (wire.id === id ? { ...wire, color } : wire)) };
}

// ----------------------------------------------------------------------------------------------
// The document
// ----------------------------------------------------------------------------------------------

/** The circuit as the data of the scenario's document. */
export function toDocument(circuit: Circuit): { parts: PlacedPart[]; wires: Wire[] } {
    return {
        parts: circuit.parts.map((part) => ({ id: part.id, type: part.type, at: [...part.at], props: { ...part.props } })),
        wires: circuit.wires.map((wire) => ({ id: wire.id, from: wire.from, to: wire.to, color: wire.color })),
    };
}

const ITEM_ID = /^[pw][1-9]\d{0,5}$/;
const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);

/**
 * The circuit of a document. A document comes from a file or a server: what is in it is added
 * item by item, as a user would, and what cannot be there (an unknown part, a hole that does not
 * exist or is taken, a double id) is left out.
 */
export function fromDocument(data: unknown, version: number = DOCUMENT_VERSION): Circuit {
    if (!isObject(data) || version !== DOCUMENT_VERSION) {
        return EMPTY_CIRCUIT;
    }
    let circuit: Circuit = EMPTY_CIRCUIT;
    const ids = new Set<string>();
    const fresh = (id: unknown): id is string => typeof id === "string" && ITEM_ID.test(id) && !ids.has(id);
    for (const part of Array.isArray(data.parts) ? data.parts : []) {
        if (!isObject(part) || !fresh(part.id) || part.id[0] !== "p" || !Array.isArray(part.at) || !part.at.every((id) => typeof id === "string")) {
            continue;
        }
        const added = addPart(circuit, String(part.type), part.at as string[], isObject(part.props) ? (part.props as PartProperties) : undefined);
        if (added.ok) {
            ids.add(part.id);
            const id = part.id;
            circuit = { parts: added.circuit.parts.map((placed) => (placed.id === added.id ? { ...placed, id } : placed)), wires: added.circuit.wires };
        }
    }
    for (const wire of Array.isArray(data.wires) ? data.wires : []) {
        if (!isObject(wire) || !fresh(wire.id) || wire.id[0] !== "w" || typeof wire.from !== "string" || typeof wire.to !== "string") {
            continue;
        }
        const color = WIRE_COLORS.includes(wire.color as WireColor) ? (wire.color as WireColor) : WIRE_COLORS[0];
        const added = addWire(circuit, wire.from, wire.to, color);
        if (added.ok) {
            ids.add(wire.id);
            const id = wire.id;
            circuit = { parts: added.circuit.parts, wires: added.circuit.wires.map((placed) => (placed.id === added.id ? { ...placed, id } : placed)) };
        }
    }
    return circuit;
}
