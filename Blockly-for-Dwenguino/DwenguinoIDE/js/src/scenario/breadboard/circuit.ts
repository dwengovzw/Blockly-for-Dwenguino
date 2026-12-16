/**
 * A circuit on the breadboard (REFACTORING_PLAN.md A12.7): the parts, where their legs are, and
 * the wires. It is the scenario's document, saved with the project as plain JSON:
 *
 *   { parts: [{ id: "p1", type: "led", at: ["c5", "c6"], props: { color: "red" } }],
 *     wires: [{ id: "w1", from: "xr5", to: "a5", color: "red" },
 *             { id: "w2", from: "a1", to: "f6", color: "blue", route: "straight", via: [[9, 3.5], [9, 8.5]] }] }
 *
 * `at` has the socket of every terminal, in the order of the part's description. A socket holds
 * one leg or one end of a wire, as a real hole does.
 *
 * A circuit is never changed: every change gives a new one, so that undo is a list of circuits.
 * Knows nothing of the page; also read by the dashboards bundle (imports without ".ts").
 */
import { SHIELD, distance, socket, socketAt, type Socket } from "./expansion_board";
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

/** A place on the shield, in pitches: [x, y]. */
export type Point = [number, number];

/** How a wire lies: hanging in a curve from end to end, or flat in straight pieces with square corners. */
export type WireRoute = "hanging" | "straight";

export interface Wire {
    id: string;
    from: string;
    to: string;
    color: WireColor;
    /** Only on a straight wire; a hanging wire has no `route`. */
    route?: "straight";
    /** The corners of a straight wire, from `from` to `to`, on half pitches; left out when it has none. */
    via?: Point[];
}

/** The most corners a wire keeps. */
export const MAX_CORNERS = 16;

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
export function addWire(circuit: Circuit, from: string, to: string, color: WireColor, route: WireRoute = "hanging"): Placed {
    if (!socket(from) || !socket(to)) {
        return { ok: false, problem: "noFit" };
    }
    const problem = socketsProblem(circuit, [from, to], null);
    if (problem) {
        return { ok: false, problem };
    }
    const id = nextId("w", circuit.wires);
    return { ok: true, id, circuit: { parts: circuit.parts, wires: [...circuit.wires, route === "straight" ? { id, from, to, color, route } : { id, from, to, color }] } };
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
    return putItem(circuit, id, terminalMoved(circuit, id, terminal, to));
}

/**
 * The sockets an item would be in after moveTerminal, whether it can be there or not: for the
 * picture of a move that is going on. null when a leg would be where there is no hole.
 */
export function terminalMoved(circuit: Circuit, id: string, terminal: number, to: string): string[] | null {
    const item = findItem(circuit, id);
    const target = socket(to);
    if (!item || !target) {
        return null;
    }
    if ("wire" in item) {
        return terminal === 0 ? [to, item.wire.to] : [item.wire.from, to];
    }
    const description = partDescription(item.part.type);
    if (!description) {
        return null;
    }
    return description.placement.kind === "legs"
        ? item.part.at.map((socketId, index) => (index === terminal ? to : socketId))
        : footprintSockets(description, target, rotationOf(item.part), terminal);
}

/**
 * The sockets an item would be in when it is shifted as a whole, by pitches; null when one of
 * its ends would be where there is no hole.
 */
export function itemShifted(circuit: Circuit, id: string, dx: number, dy: number): string[] | null {
    const result: string[] = [];
    for (const from of socketsOf(circuit, id)) {
        const at = socket(from);
        const found = at && socketAt(at.x + dx, at.y + dy);
        if (!found) {
            return null;
        }
        result.push(found.id);
    }
    return result.length > 0 ? result : null;
}

/** Shifts a part or a wire as a whole, by pitches; the corners of a wire go along. */
export function moveItem(circuit: Circuit, id: string, dx: number, dy: number): Placed {
    const placed = putItem(circuit, id, itemShifted(circuit, id, dx, dy));
    if (!placed.ok) {
        return placed;
    }
    const wires = placed.circuit.wires.map((wire) => (wire.id === id && wire.via ? withCorners(wire, wire.via.map(([x, y]): Point => [x + dx, y + dy])) : wire));
    return { ...placed, circuit: { parts: placed.circuit.parts, wires } };
}

/** The problem of an item in other sockets, or null when it can be there. */
export function putProblem(circuit: Circuit, id: string, at: string[] | null): PlaceProblem | null {
    const item = findItem(circuit, id);
    if (!item || !at) {
        return "noFit";
    }
    if ("wire" in item) {
        return at.length === 2 && at.every((each) => socket(each)) ? socketsProblem(circuit, at, id) : "noFit";
    }
    const description = partDescription(item.part.type);
    return description ? partProblem(circuit, description, at, id) : "noFit";
}

/** Puts an item in other sockets. */
function putItem(circuit: Circuit, id: string, at: string[] | null): Placed {
    const item = findItem(circuit, id);
    const problem = putProblem(circuit, id, at);
    if (!item || !at || problem) {
        return { ok: false, problem: problem ?? "noFit" };
    }
    if ("wire" in item) {
        const moved: Wire = { ...item.wire, from: at[0], to: at[1] };
        return { ok: true, id, circuit: { parts: circuit.parts, wires: circuit.wires.map((wire) => (wire.id === id ? moved : wire)) } };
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
// Straight wires
// ----------------------------------------------------------------------------------------------

const half = (value: number): number => Math.round(value * 2) / 2;
const same = (a: Point, b: Point): boolean => Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01;

/** A place on the shield, on half pitches; null for what is no place. */
function corner(value: unknown): Point | null {
    if (!Array.isArray(value) || value.length !== 2 || !value.every((each) => typeof each === "number" && Number.isFinite(each))) {
        return null;
    }
    return [Math.min(SHIELD.width - 0.5, Math.max(0.5, half(value[0]))), Math.min(SHIELD.height - 0.5, Math.max(0.5, half(value[1])))];
}

/** Takes out the points that do nothing: one that is its neighbour, one in line between its neighbours. The ends stay. */
function tidy(points: Point[]): Point[] {
    const result = points.slice();
    const inLine = (a: Point, b: Point, c: Point): boolean =>
        (Math.abs(a[0] - b[0]) < 0.01 && Math.abs(b[0] - c[0]) < 0.01) || (Math.abs(a[1] - b[1]) < 0.01 && Math.abs(b[1] - c[1]) < 0.01);
    for (let again = true; again; ) {
        again = false;
        for (let index = 0; index + 1 < result.length && result.length > 2 && !again; index++) {
            if (same(result[index], result[index + 1])) {
                result.splice(index === 0 ? 1 : index, 1);
                again = true;
            }
        }
        for (let index = 1; index + 1 < result.length && !again; index++) {
            if (inLine(result[index - 1], result[index], result[index + 1])) {
                result.splice(index, 1);
                again = true;
            }
        }
    }
    return result;
}

/**
 * The line of a straight wire: from its first end over its corners to its last end, every piece
 * horizontal or vertical. Where two points in a row are not in line, the wire goes sideways
 * first and then up or down. null for a hanging wire.
 */
export function wirePath(wire: Wire): Point[] | null {
    const a = socket(wire.from);
    const b = socket(wire.to);
    if (wire.route !== "straight" || !a || !b) {
        return null;
    }
    const given: Point[] = [[a.x, a.y], ...(wire.via ?? []), [b.x, b.y]];
    const path: Point[] = [given[0]];
    for (let index = 1; index < given.length; index++) {
        const from = path[path.length - 1];
        const to = given[index];
        if (Math.abs(from[0] - to[0]) > 0.01 && Math.abs(from[1] - to[1]) > 0.01) {
            path.push([to[0], from[1]]);
        }
        path.push(to);
    }
    const tidied = tidy(path);
    return tidied.length >= 2 ? tidied : [given[0], given[given.length - 1]];
}

function withCorners(wire: Wire, via: Point[]): Wire {
    const { via: _old, ...rest } = wire;
    return via.length > 0 ? { ...rest, via } : rest;
}

/** Lets a wire hang or lays it straight. A wire that hangs again loses its corners. */
export function setWireRoute(circuit: Circuit, id: string, route: WireRoute): Circuit {
    const wire = circuit.wires.find((candidate) => candidate.id === id);
    if (!wire || (wire.route ?? "hanging") === route) {
        return circuit;
    }
    const { route: _route, via: _via, ...plain } = wire;
    const next: Wire = route === "straight" ? { ...plain, route } : plain;
    return { parts: circuit.parts, wires: circuit.wires.map((each) => (each.id === id ? next : each)) };
}

export type Bent = { ok: true; circuit: Circuit; piece: number } | { ok: false };

/**
 * Shifts one piece of a straight wire sideways: a horizontal piece to the height `to`, a
 * vertical one to the x `to` (pitches, taken to the nearest half). The pieces next to it grow
 * or shrink; at an end of the wire a new piece appears, as the end stays in its hole. A corner
 * that comes in line with its neighbours is gone.
 * @param piece the index of the piece in wirePath(): 0 is the piece at `from`
 * @returns the circuit, and the index the piece has now
 */
export function bendWire(circuit: Circuit, id: string, piece: number, to: number): Bent {
    const wire = circuit.wires.find((candidate) => candidate.id === id);
    const path = wire ? wirePath(wire) : null;
    if (!wire || !path || !Number.isInteger(piece) || piece < 0 || piece >= path.length - 1 || !Number.isFinite(to)) {
        return { ok: false };
    }
    const horizontal = Math.abs(path[piece][1] - path[piece + 1][1]) < 0.01;
    const axis = horizontal ? 1 : 0;
    const limit = horizontal ? SHIELD.height : SHIELD.width;
    const value = Math.min(limit - 0.5, Math.max(0.5, half(to)));
    const points = path.map((point): Point => [point[0], point[1]]);
    let index = piece;
    // An end stays in its hole: the piece gets a corner of its own there.
    if (index === 0) {
        points.splice(0, 0, [points[0][0], points[0][1]]);
        index = 1;
    }
    if (index === points.length - 2) {
        points.push([points[points.length - 1][0], points[points.length - 1][1]]);
    }
    const middle = (points[index][1 - axis] + points[index + 1][1 - axis]) / 2;
    points[index][axis] = value;
    points[index + 1][axis] = value;
    const tidied = tidy(points);
    const via = tidied.slice(1, -1);
    if (via.length > MAX_CORNERS) {
        return { ok: false };
    }
    const next = withCorners(wire, via);
    const after = wirePath(next) ?? [];
    let now = after.findIndex((point, at) => {
        const other = after[at + 1];
        return !!other && Math.abs(point[axis] - value) < 0.01 && Math.abs(other[axis] - value) < 0.01
            && Math.min(point[1 - axis], other[1 - axis]) - 0.01 <= middle && middle <= Math.max(point[1 - axis], other[1 - axis]) + 0.01;
    });
    now = now === -1 ? Math.min(piece, after.length - 2) : now;
    if (JSON.stringify(next.via ?? []) === JSON.stringify(wire.via ?? [])) {
        return { ok: true, circuit, piece: now };
    }
    return { ok: true, piece: now, circuit: { parts: circuit.parts, wires: circuit.wires.map((each) => (each.id === id ? next : each)) } };
}

// ----------------------------------------------------------------------------------------------
// The document
// ----------------------------------------------------------------------------------------------

/** The circuit as the data of the scenario's document. */
export function toDocument(circuit: Circuit): { parts: PlacedPart[]; wires: Wire[] } {
    return {
        parts: circuit.parts.map((part) => ({ id: part.id, type: part.type, at: [...part.at], props: { ...part.props } })),
        wires: circuit.wires.map((wire) => ({
            id: wire.id, from: wire.from, to: wire.to, color: wire.color,
            ...(wire.route === "straight" ? { route: wire.route } : {}),
            ...(wire.route === "straight" && wire.via?.length ? { via: wire.via.map(([x, y]): Point => [x, y]) } : {}),
        })),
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
        const added = addWire(circuit, wire.from, wire.to, color, wire.route === "straight" ? "straight" : "hanging");
        if (added.ok) {
            ids.add(wire.id);
            const id = wire.id;
            // Corners that are no places are left out; too many are cut off.
            const via = wire.route === "straight" && Array.isArray(wire.via)
                ? wire.via.slice(0, MAX_CORNERS).map(corner).filter((each): each is Point => each !== null)
                : [];
            circuit = { parts: added.circuit.parts, wires: added.circuit.wires.map((placed) => (placed.id === added.id ? withCorners({ ...placed, id }, via) : placed)) };
        }
    }
    return circuit;
}
