// What the user's actions do to a circuit (A12.7): tools, two taps, selecting, moving, undo.
import { describe, expect, test } from "@jest/globals";
import {
    bendSelected, cancel, changeProperty, chooseTool, chooseWireColor, chooseWireRoute, clear, needsTwoSockets, pieces, redo, removeSelected, selectItem,
    shiftSelected, startEditing, takePiece, tapSocket, turn, undo,
} from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/breadboard/editing.ts";

/** Runs actions one after the other; returns the last editing and every message key. */
const run = (editing, ...actions) => {
    const messages = [];
    for (const action of actions) {
        const outcome = action(editing);
        editing = outcome.editing ?? outcome;
        if (outcome.message) messages.push(outcome.message.key);
    }
    return { editing, messages };
};
const tool = (name) => (editing) => chooseTool(editing, name);
const tap = (id) => (editing) => tapSocket(editing, id);

describe("placing", () => {
    test("a wire: the tool, a first socket, a second socket; the tool stays for the next wire", () => {
        const { editing, messages } = run(startEditing(), tool("wire"), tap("xr5"), tap("a5"), tap("b5"), tap("b9"));
        expect(messages).toEqual(["first", "second", "placed", "second", "placed"]);
        expect(editing.circuit.wires.map((w) => [w.from, w.to, w.color])).toEqual([["xr5", "a5", "red"], ["b5", "b9", "red"]]);
        expect(editing.tool).toBe("wire");
        expect(editing.selected).toBe("w2");
        expect(editing.pending).toBeNull();
    });

    test("a first socket that is taken is refused; the same socket twice drops it; a wrong second one keeps the first", () => {
        let { editing, messages } = run(startEditing(), tool("wire"), tap("a1"), tap("a2"), tap("a1"));
        expect(messages[3]).toBe("taken");
        ({ editing, messages } = run(editing, tap("c1"), tap("c1")));
        expect(messages).toEqual(["second", "cancelled"]);
        ({ editing, messages } = run(editing, tool("resistor"), tap("c5"), tap("c6")));
        expect(messages).toEqual(["first", "second", "tooClose"]);
        expect(editing.pending).toBe("c5");
        expect(run(editing, tap("c8")).messages).toEqual(["placed"]);
    });

    test("a stiff part needs one socket, and takes the first of its turns that fits there", () => {
        expect(needsTwoSockets("wire")).toBe(true);
        expect(needsTwoSockets("led")).toBe(true);
        expect(needsTwoSockets("button")).toBe(false);
        let { editing, messages } = run(startEditing(), tool("button"), tap("e5"));
        expect(messages).toEqual(["first", "placed"]);
        expect(editing.circuit.parts[0].at).toEqual(["e5", "f5", "e7", "f7"]);
        // A potentiometer stands first; turned once it lies.
        ({ editing } = run(editing, tool("potentiometer"), tap("b10"), turn, selectItem.bind(null), tool("potentiometer")));
        expect(editing.circuit.parts[1].at).toEqual(["b10", "c10", "d10"]);
        ({ editing, messages } = run(startEditing(), tool("potentiometer"), turn, tap("b10")));
        expect(editing.circuit.parts[0].at).toEqual(["b10", "c10", "d10"]);
        // In the last row it cannot stand, so it lies.
        ({ editing, messages } = run(startEditing(), tool("potentiometer"), tap("b17")));
        expect(editing.circuit.parts[0].at).toEqual(["b17", "c17", "d17"]);
        expect(run(startEditing(), tool("button"), tap("xl1")).messages).toEqual(["first", "noFit"]);
    });

    test("the colour that is chosen is the colour of the next wires, and of the selected wire", () => {
        let editing = chooseWireColor(startEditing(), "blue");
        ({ editing } = run(editing, tool("wire"), tap("a1"), tap("a2")));
        expect(editing.circuit.wires[0].color).toBe("blue");
        editing = chooseWireColor(editing, "black");
        expect(editing.circuit.wires[0].color).toBe("black");
        expect(editing.wireColor).toBe("black");
    });
});

describe("selecting and moving", () => {
    const withWire = () => run(startEditing(), tool("wire"), tap("xr5"), tap("a5"), tool("select")).editing;

    test("the select tool keeps the selection; a socket that holds something selects it, an empty one deselects", () => {
        let editing = withWire();
        expect(editing.selected).toBe("w1");
        let messages;
        ({ editing, messages } = run(editing, tap("c9")));
        expect(editing.selected).toBeNull();
        // An end is selected and taken up at once; the same socket again puts it back, still selected.
        ({ editing, messages } = run(editing, tap("a5"), tap("a5")));
        expect(messages).toEqual(["takenUp", "cancelled"]);
        expect([editing.selected, editing.moving]).toEqual(["w1", null]);
    });

    test("a socket of an item takes that end up, and the next socket puts it down", () => {
        let { editing, messages } = run(withWire(), tap("a5"), tap("c9"));
        expect(messages).toEqual(["takenUp", "moved"]);
        expect(editing.circuit.wires[0]).toMatchObject({ from: "xr5", to: "c9" });
        expect(editing.moving).toBeNull();
        // Put down where it was: nothing moves, and there is nothing to undo for it.
        const before = editing.past.length;
        ({ editing, messages } = run(editing, tap("c9"), tap("c9")));
        expect(messages).toEqual(["takenUp", "cancelled"]);
        expect(editing.past.length).toBe(before);
        // On a socket that is taken it stays up.
        ({ editing } = run(editing, tool("wire"), tap("d1"), tap("d2"), tool("select")));
        ({ editing, messages } = run(editing, (e) => selectItem(e, "w1"), tap("c9"), tap("d1")));
        expect(messages).toEqual(["selected", "takenUp", "taken"]);
        expect(editing.moving).toBe(1);
    });

    test("choosing an item itself selects it and goes to the select tool; Delete takes it away", () => {
        let { editing, messages } = run(startEditing(), tool("led"), tap("d4"), tap("d5"), tool("wire"), (e) => selectItem(e, "p1"));
        expect(editing.tool).toBe("select");
        expect(editing.selected).toBe("p1");
        editing = changeProperty(editing, "color", "blue");
        expect(editing.circuit.parts[0].props.color).toBe("blue");
        ({ editing, messages } = run(editing, removeSelected));
        expect(messages).toEqual(["removed"]);
        expect(editing.circuit.parts).toHaveLength(0);
        expect(run(editing, removeSelected).messages).toEqual(["none"]);
    });

    test("Escape drops what is half done, then the selection, then the tool", () => {
        let { editing } = run(startEditing(), tool("wire"), tap("a1"), tap("a2"), tap("b1"));
        expect(editing.pending).toBe("b1");
        ({ editing } = run(editing, cancel));
        expect([editing.pending, editing.selected, editing.tool]).toEqual([null, null, "wire"]);
        ({ editing } = run(editing, cancel));
        expect(editing.tool).toBe("select");
    });
});

describe("undo", () => {
    test("every change can be undone and done again; a new change ends what could be done again", () => {
        let { editing, messages } = run(startEditing(), tool("wire"), tap("a1"), tap("a2"), tap("b1"), tap("b2"));
        expect(editing.circuit.wires).toHaveLength(2);
        ({ editing, messages } = run(editing, undo));
        expect(messages).toEqual(["undone"]);
        expect(editing.circuit.wires).toHaveLength(1);
        expect(editing.selected).toBeNull(); // w2 is gone
        ({ editing } = run(editing, undo));
        expect(editing.circuit.wires).toHaveLength(0);
        expect(run(editing, undo).messages).toEqual(["nothingToUndo"]);
        ({ editing } = run(editing, redo, redo));
        expect(editing.circuit.wires).toHaveLength(2);
        expect(run(editing, redo).messages).toEqual(["nothingToRedo"]);
        ({ editing } = run(editing, undo, tap("c1"), tap("c2")));
        expect(editing.circuit.wires.map((w) => w.from)).toEqual(["a1", "c1"]);
        expect(editing.future).toHaveLength(0);
    });

    test("properties, a removal and emptying the breadboard are changes too; selecting is not", () => {
        let { editing } = run(startEditing(), tool("resistor"), tap("c5"), tap("c9"));
        editing = changeProperty(editing, "ohm", 10000);
        editing = changeProperty(editing, "ohm", 10000); // the same value again: no change
        expect(editing.past).toHaveLength(2);
        ({ editing } = run(editing, tool("select"), tap("j1"), tap("c5")));
        expect(editing.past).toHaveLength(2);
        editing = clear(editing);
        expect(editing.circuit.parts).toHaveLength(0);
        ({ editing } = run(editing, undo));
        expect(editing.circuit.parts[0].props.ohm).toBe(10000);
        ({ editing } = run(editing, undo));
        expect(editing.circuit.parts[0].props.ohm).toBe(220);
    });
});

describe("straight wires and whole moves", () => {
    const straight = () => run(startEditing(), tool("wire"), (e) => chooseWireRoute(e, "straight"), tap("a1"), tap("c5"), tool("select")).editing;

    test("the way a wire lies is that of the next wires, and of the selected wire", () => {
        let editing = straight();
        expect(editing.circuit.wires[0].route).toBe("straight");
        expect(pieces(editing)).toBe(2);
        editing = chooseWireRoute(editing, "hanging");
        expect(editing.circuit.wires[0].route).toBeUndefined();
        expect(pieces(editing)).toBe(0);
        expect(undo(editing).editing.circuit.wires[0].route).toBe("straight");
    });

    test("a piece that is taken up goes where the user says; it can be undone", () => {
        let { editing, messages } = run(straight(), (e) => takePiece(e, 0), (e) => bendSelected(e, 2));
        expect(messages).toEqual(["bendWhere", "bent"]);
        expect(editing.bending).toBeNull();
        expect(editing.circuit.wires[0].via).toEqual([[7, 2], [9, 2]]);
        // The arrow keys keep the piece up, wherever it is in the line now.
        ({ editing } = run(editing, (e) => takePiece(e, 1), (e) => bendSelected(e, 1.5, e.bending, true)));
        expect(editing.bending).toBe(1);
        expect(editing.circuit.wires[0].via).toEqual([[7, 1.5], [9, 1.5]]);
        expect(run(editing, undo, undo).editing.circuit.wires[0].via).toBeUndefined();
        // A hanging wire and a part have no pieces.
        expect(takePiece(chooseWireRoute(editing, "hanging"), 0).editing.bending).toBeNull();
    });

    test("the selected item is shifted as a whole, when its ends find free holes", () => {
        let { editing, messages } = run(straight(), (e) => shiftSelected(e, 1, 2));
        expect(messages).toEqual(["moved"]);
        expect(editing.circuit.wires[0]).toMatchObject({ from: "b3", to: "d7" });
        ({ messages } = run(editing, (e) => shiftSelected(e, -3, 0)));
        expect(messages).toEqual(["noFit"]);
    });
});
