/**
 * What the user's actions do to a circuit (REFACTORING_PLAN.md A12.7), apart from the page: the
 * editor (<dwengo-breadboard-editor>) shows an Editing and calls these functions; they are
 * tested without a browser.
 *
 * Everything is placed in two steps that work the same with a mouse, a finger and the keyboard:
 * choose a tool, then choose a socket, and for a wire or a part with two legs a second socket.
 * With the tool "select", a socket that holds something selects it and takes that end up; the
 * next socket puts it down there (the same socket: it stays where it was). A straight wire is
 * bent by taking up one of its pieces and choosing where it goes.
 */
import {
    EMPTY_CIRCUIT, addFootprintPart, addPart, addWire, bendWire, findItem, moveItem, moveTerminal, occupied, removeItem, rotatePart, setProperty,
    setWireColor, setWireRoute, socketsOf, wirePath, type Circuit, type Placed, type PlaceProblem, type WireColor, type WireRoute,
} from "./circuit";
import { socket } from "./expansion_board";
import { partDescription } from "./parts/index";
import type { PropertyValue } from "./parts/part";

/** "select", "wire", or the type of a part. */
export type Tool = string;

/** What the editor tells the user after an action: a text id of the editor, with values. */
export interface Message {
    key:
        | "none" | "first" | "second" | "placed" | "removed" | "selected" | "takenUp" | "moved" | "cancelled" | "turned"
        | "undone" | "redone" | "nothingToUndo" | "nothingToRedo" | "bendWhere" | "bent" | "noBend" | PlaceProblem;
    /** The id of the item it is about, when there is one. */
    item?: string;
}

export interface Editing {
    circuit: Circuit;
    tool: Tool;
    wireColor: WireColor;
    /** How the next wires lie. */
    wireRoute: WireRoute;
    /** The first socket of a wire or a part with two legs that is being placed. */
    pending: string | null;
    /** The id of the selected part or wire. */
    selected: string | null;
    /** The terminal of the selected item that was taken up, to be put in another socket. */
    moving: number | null;
    /** The piece of the selected straight wire that was taken up, to be shifted sideways: its index in wirePath(). */
    bending: number | null;
    /** The quarter turn for the next stiff part: an index in the part's own list of turns. */
    turn: number;
    /** The circuits before this one, the last one last, and the ones that were undone. */
    past: readonly Circuit[];
    future: readonly Circuit[];
}

export interface Outcome {
    editing: Editing;
    message: Message;
}

const HISTORY = 100;

export function startEditing(circuit: Circuit = EMPTY_CIRCUIT): Editing {
    return { circuit, tool: "select", wireColor: "red", wireRoute: "hanging", pending: null, selected: null, moving: null, bending: null, turn: 0, past: [], future: [] };
}

/** The same editing with another circuit, which can be undone. */
function change(editing: Editing, circuit: Circuit): Editing {
    if (circuit === editing.circuit) {
        return editing;
    }
    return { ...editing, circuit, past: [...editing.past, editing.circuit].slice(-HISTORY), future: [] };
}

/** True when the tool places a part with two bendable legs or a wire: two sockets. */
export function needsTwoSockets(tool: Tool): boolean {
    return tool === "wire" || partDescription(tool)?.placement.kind === "legs";
}

/** Chooses a tool; what was half done is dropped. */
export function chooseTool(editing: Editing, tool: Tool): Outcome {
    const known = tool === "select" || tool === "wire" || partDescription(tool) !== null;
    const next: Editing = { ...editing, tool: known ? tool : "select", pending: null, moving: null, bending: null, selected: tool === "select" ? editing.selected : null, turn: 0 };
    return { editing: next, message: { key: next.tool === "select" ? "none" : "first" } };
}

function placed(editing: Editing, result: Placed, key: Message["key"]): Outcome {
    if (!result.ok) {
        return { editing, message: { key: result.problem } };
    }
    return { editing: { ...change(editing, result.circuit), pending: null, moving: null, bending: null, selected: result.id }, message: { key, item: result.id } };
}

/** The user chose a socket: with the pointer, or with Enter on the keyboard's place. */
export function tapSocket(editing: Editing, id: string): Outcome {
    if (!socket(id)) {
        return { editing, message: { key: "none" } };
    }
    const holder = occupied(editing.circuit).get(id) ?? null;

    if (editing.tool === "select") {
        if (editing.selected !== null && editing.moving !== null) {
            // Putting an end down where it was is no move.
            if (socketsOf(editing.circuit, editing.selected)[editing.moving] === id) {
                return { editing: { ...editing, moving: null }, message: { key: "cancelled" } };
            }
            return placed(editing, moveTerminal(editing.circuit, editing.selected, editing.moving, id), "moved");
        }
        if (holder === null) {
            return { editing: { ...editing, selected: null, bending: null }, message: { key: "none" } };
        }
        // An end is selected and taken up at once: the next socket is where it goes.
        return { editing: { ...editing, selected: holder, bending: null, moving: socketsOf(editing.circuit, holder).indexOf(id) }, message: { key: "takenUp", item: holder } };
    }

    if (needsTwoSockets(editing.tool)) {
        if (editing.pending === null) {
            if (holder !== null) {
                return { editing, message: { key: "taken" } };
            }
            return { editing: { ...editing, pending: id, selected: null }, message: { key: "second" } };
        }
        if (editing.pending === id) {
            return { editing: { ...editing, pending: null }, message: { key: "cancelled" } };
        }
        const result = editing.tool === "wire"
            ? addWire(editing.circuit, editing.pending, id, editing.wireColor, editing.wireRoute)
            : addPart(editing.circuit, editing.tool, [editing.pending, id]);
        return placed(editing, result, "placed");
    }

    // A stiff part: one socket for its first leg, in the first turn from the chosen one that fits.
    const description = partDescription(editing.tool);
    if (!description || description.placement.kind !== "footprint") {
        return { editing, message: { key: "none" } };
    }
    const turns = description.placement.rotations;
    let result: Placed = { ok: false, problem: "noFit" };
    for (let step = 0; step < turns.length && !result.ok; step++) {
        const attempt = addFootprintPart(editing.circuit, editing.tool, id, turns[(editing.turn + step) % turns.length]);
        // The first problem is the one to tell: it is about the turn the user sees.
        result = attempt.ok || step === 0 ? attempt : result;
    }
    return placed(editing, result, "placed");
}

/** The user chose a part or a wire itself, not one of its sockets. */
export function selectItem(editing: Editing, id: string | null): Outcome {
    if (id === null || !findItem(editing.circuit, id)) {
        return { editing: { ...editing, selected: null, moving: null, bending: null }, message: { key: "none" } };
    }
    return { editing: { ...editing, tool: "select", pending: null, moving: null, bending: null, selected: id }, message: { key: "selected", item: id } };
}

/** Escape: drops what is half done, then the selection, then the tool. */
export function cancel(editing: Editing): Outcome {
    if (editing.pending !== null || editing.moving !== null || editing.bending !== null) {
        return { editing: { ...editing, pending: null, moving: null, bending: null }, message: { key: "cancelled" } };
    }
    if (editing.selected !== null) {
        return { editing: { ...editing, selected: null }, message: { key: "none" } };
    }
    return { editing: { ...editing, tool: "select" }, message: { key: "none" } };
}

/** Takes the selected item away. */
export function removeSelected(editing: Editing): Outcome {
    if (editing.selected === null || !findItem(editing.circuit, editing.selected)) {
        return { editing, message: { key: "none" } };
    }
    const item = editing.selected;
    return { editing: { ...change(editing, removeItem(editing.circuit, item)), selected: null, moving: null, bending: null }, message: { key: "removed", item } };
}

/** Turns the selected stiff part; without a selection, the turn of the next stiff part. */
export function turn(editing: Editing): Outcome {
    if (editing.selected !== null) {
        const result = rotatePart(editing.circuit, editing.selected);
        return result.ok ? placed(editing, result, "turned") : { editing, message: { key: "noFit" } };
    }
    return { editing: { ...editing, turn: editing.turn + 1 }, message: { key: "none" } };
}

/** Sets a property of the selected part. */
export function changeProperty(editing: Editing, name: string, value: PropertyValue): Editing {
    return editing.selected === null ? editing : { ...change(editing, setProperty(editing.circuit, editing.selected, name, value)), moving: null };
}

/** The colour of the selected wire, and of the next wires. */
export function chooseWireColor(editing: Editing, color: WireColor): Editing {
    const next = { ...editing, wireColor: color, moving: null };
    return editing.selected === null ? next : change(next, setWireColor(editing.circuit, editing.selected, color));
}

/** How the selected wire lies, and the next wires: hanging or straight. */
export function chooseWireRoute(editing: Editing, route: WireRoute): Editing {
    const next = { ...editing, wireRoute: route, moving: null, bending: null };
    return editing.selected === null ? next : change(next, setWireRoute(editing.circuit, editing.selected, route));
}

/** The pieces of the selected wire that can be shifted: as many as its line has; 0 for a hanging wire or a part. */
export function pieces(editing: Editing): number {
    const item = findItem(editing.circuit, editing.selected);
    const path = item && "wire" in item ? wirePath(item.wire) : null;
    return path ? path.length - 1 : 0;
}

/** Takes a piece of the selected straight wire up; null lets it go. */
export function takePiece(editing: Editing, piece: number | null): Outcome {
    if (piece === null || !Number.isInteger(piece) || piece < 0 || piece >= pieces(editing)) {
        return { editing: { ...editing, bending: null }, message: { key: "none" } };
    }
    return { editing: { ...editing, tool: "select", moving: null, pending: null, bending: piece }, message: { key: "bendWhere", item: editing.selected ?? undefined } };
}

/**
 * Shifts a piece of the selected straight wire sideways to `to` (see bendWire): the piece that
 * was taken up, or `piece`.
 * @param keep true to keep the piece taken up (the arrow keys shift it step by step)
 */
export function bendSelected(editing: Editing, to: number, piece: number | null = editing.bending, keep = false): Outcome {
    const result = editing.selected !== null && piece !== null ? bendWire(editing.circuit, editing.selected, piece, to) : null;
    if (!result || !result.ok) {
        return { editing, message: { key: "noBend" } };
    }
    return { editing: { ...change(editing, result.circuit), moving: null, bending: keep ? result.piece : null }, message: { key: "bent", item: editing.selected ?? undefined } };
}

/** Shifts the selected part or wire as a whole, by pitches. */
export function shiftSelected(editing: Editing, dx: number, dy: number): Outcome {
    if (editing.selected === null) {
        return { editing, message: { key: "none" } };
    }
    return placed(editing, moveItem(editing.circuit, editing.selected, dx, dy), "moved");
}

export function undo(editing: Editing): Outcome {
    if (editing.past.length === 0) {
        return { editing, message: { key: "nothingToUndo" } };
    }
    const circuit = editing.past[editing.past.length - 1];
    const next: Editing = { ...editing, circuit, past: editing.past.slice(0, -1), future: [editing.circuit, ...editing.future], pending: null, moving: null, bending: null };
    return { editing: { ...next, selected: findItem(circuit, editing.selected) ? editing.selected : null }, message: { key: "undone" } };
}

export function redo(editing: Editing): Outcome {
    if (editing.future.length === 0) {
        return { editing, message: { key: "nothingToRedo" } };
    }
    const circuit = editing.future[0];
    const next: Editing = { ...editing, circuit, past: [...editing.past, editing.circuit], future: editing.future.slice(1), pending: null, moving: null, bending: null };
    return { editing: { ...next, selected: findItem(circuit, editing.selected) ? editing.selected : null }, message: { key: "redone" } };
}

/** Empties the breadboard; it can be undone. */
export function clear(editing: Editing): Editing {
    return { ...change(editing, EMPTY_CIRCUIT), pending: null, moving: null, bending: null, selected: null };
}
