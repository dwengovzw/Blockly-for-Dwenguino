// The circuit of the breadboard scenario (A12.7): placing, moving and removing parts and wires,
// and the document that is saved with the project.
import { describe, expect, test } from "@jest/globals";
import {
    EMPTY_CIRCUIT, MAX_CORNERS, addFootprintPart, addPart, addWire, bendWire, fromDocument, isEmpty, itemShifted, moveItem, moveTerminal, occupied,
    putProblem, removeItem, rotatePart, rotationOf, setProperty, setWireColor, setWireRoute, terminalMoved, toDocument, wirePath,
} from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/breadboard/circuit.ts";
import { PARTS, partDescription } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/breadboard/parts/index.ts";
import { defaultProperties, validProperties } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/breadboard/parts/part.ts";
import { bands, ohmText } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/breadboard/parts/resistor.ts";
import { isScenarioDocument } from "../../../../../../../../shared/types/scenario_document.ts";

const ok = (result) => {
    expect(result.ok).toBe(true);
    return result.circuit;
};
const problem = (result) => {
    expect(result.ok).toBe(false);
    return result.problem;
};

describe("wires", () => {
    test("a wire goes between any two free sockets", () => {
        const circuit = ok(addWire(EMPTY_CIRCUIT, "xr5", "a5", "red"));
        expect(circuit.wires).toEqual([{ id: "w1", from: "xr5", to: "a5", color: "red" }]);
        expect(EMPTY_CIRCUIT.wires).toHaveLength(0); // a circuit is never changed
        expect([...occupied(circuit)]).toEqual([["xr5", "w1"], ["a5", "w1"]]);
    });

    test("a socket holds one end: a second wire there is refused, and so is a wire to itself or to no socket", () => {
        const circuit = ok(addWire(EMPTY_CIRCUIT, "xr5", "a5", "red"));
        expect(problem(addWire(circuit, "a5", "a9", "blue"))).toBe("taken");
        expect(problem(addWire(circuit, "b5", "b5", "blue"))).toBe("same");
        expect(problem(addWire(circuit, "b5", "nowhere", "blue"))).toBe("noFit");
        expect(ok(addWire(circuit, "b5", "b9", "blue")).wires[1].id).toBe("w2"); // the same strip, another hole
    });

    test("an end is moved, the colour changed, and the wire removed", () => {
        let circuit = ok(addWire(EMPTY_CIRCUIT, "xr5", "a5", "red"));
        circuit = ok(moveTerminal(circuit, "w1", 1, "c7"));
        expect(circuit.wires[0]).toMatchObject({ from: "xr5", to: "c7" });
        expect(problem(moveTerminal(circuit, "w1", 0, "c7"))).toBe("same");
        circuit = setWireColor(circuit, "w1", "black");
        expect(circuit.wires[0].color).toBe("black");
        expect(setWireColor(circuit, "w1", "pink")).toBe(circuit);
        expect(isEmpty(removeItem(circuit, "w1"))).toBe(true);
    });
});

describe("parts with two legs", () => {
    test("a resistor reaches from 2 to 8 holes, in any direction, also to a socket of a connector", () => {
        expect(ok(addPart(EMPTY_CIRCUIT, "resistor", ["c5", "c9"])).parts[0]).toEqual({ id: "p1", type: "resistor", at: ["c5", "c9"], props: { ohm: 220 } });
        expect(problem(addPart(EMPTY_CIRCUIT, "resistor", ["c5", "c6"]))).toBe("tooClose");
        expect(problem(addPart(EMPTY_CIRCUIT, "resistor", ["c1", "c12"]))).toBe("tooFar");
        expect(problem(addPart(EMPTY_CIRCUIT, "resistor", ["c5", "c5"]))).toBe("same");
        ok(addPart(EMPTY_CIRCUIT, "resistor", ["e5", "f5"])); // over the gap
        ok(addPart(EMPTY_CIRCUIT, "resistor", ["j5", "ad10"])); // to an Arduino socket
    });

    test("an LED keeps which leg is the anode; a leg cannot go where something is", () => {
        let circuit = ok(addPart(EMPTY_CIRCUIT, "led", ["d4", "d5"], { color: "green" }));
        expect(circuit.parts[0]).toMatchObject({ at: ["d4", "d5"], props: { color: "green" } });
        expect(partDescription("led").terminals.map((t) => t.name)).toEqual(["anode", "cathode"]);
        expect(problem(addPart(circuit, "resistor", ["d5", "d9"]))).toBe("taken");
        expect(problem(addWire(circuit, "d4", "xr3", "red"))).toBe("taken");
        circuit = ok(moveTerminal(circuit, "p1", 1, "d6"));
        expect(circuit.parts[0].at).toEqual(["d4", "d6"]);
        expect(problem(moveTerminal(circuit, "p1", 1, "d16"))).toBe("tooFar");
    });

    test("a property takes only a value of the part's list", () => {
        let circuit = ok(addPart(EMPTY_CIRCUIT, "resistor", ["c5", "c9"]));
        circuit = setProperty(circuit, "p1", "ohm", 10000);
        expect(circuit.parts[0].props.ohm).toBe(10000);
        expect(setProperty(circuit, "p1", "ohm", 123)).toBe(circuit);
        expect(setProperty(circuit, "p1", "color", "red")).toBe(circuit);
        expect(setProperty(circuit, "w9", "ohm", 100)).toBe(circuit);
    });
});

describe("stiff parts", () => {
    test("a button sits over the gap with two legs on each side", () => {
        const circuit = ok(addFootprintPart(EMPTY_CIRCUIT, "button", "e5", 0));
        expect(circuit.parts[0].at).toEqual(["e5", "f5", "e7", "f7"]);
        expect(rotationOf(circuit.parts[0])).toBe(0);
        // Not where a leg would be between the holes, or off the breadboard.
        expect(problem(addFootprintPart(EMPTY_CIRCUIT, "button", "c5", 0))).toBe("noFit");
        expect(problem(addFootprintPart(EMPTY_CIRCUIT, "button", "e17", 0))).toBe("noFit");
    });

    test("a potentiometer stands in three rows of one column, or lies in one row", () => {
        const standing = ok(addFootprintPart(EMPTY_CIRCUIT, "potentiometer", "b3", 1));
        expect(standing.parts[0].at).toEqual(["b3", "b4", "b5"]);
        expect(standing.parts[0].props).toEqual({ ohm: 10000, position: 50 });
        const lying = ok(addFootprintPart(EMPTY_CIRCUIT, "potentiometer", "b3", 0));
        expect(lying.parts[0].at).toEqual(["b3", "c3", "d3"]);
        expect(setProperty(standing, "p1", "position", 250).parts[0].props.position).toBe(100);
        expect(setProperty(standing, "p1", "position", 33.4).parts[0].props.position).toBe(33);
    });

    test("a stiff part moves as a whole, keeps its turn, and is turned around its first leg", () => {
        let circuit = ok(addFootprintPart(EMPTY_CIRCUIT, "potentiometer", "b3", 1));
        circuit = ok(moveTerminal(circuit, "p1", 1, "h10")); // the wiper goes to h10
        expect(circuit.parts[0].at).toEqual(["h9", "h10", "h11"]);
        expect(problem(moveTerminal(circuit, "p1", 0, "h17"))).toBe("noFit");
        circuit = ok(rotatePart(circuit, "p1"));
        expect(circuit.parts[0].at).toEqual(["h9", "i9", "j9"]);
        circuit = ok(rotatePart(circuit, "p1"));
        expect(circuit.parts[0].at).toEqual(["h9", "h10", "h11"]);
        // It does not turn into something that is in the way.
        circuit = ok(addWire(circuit, "i9", "xl1", "black"));
        expect(problem(rotatePart(circuit, "p1"))).toBe("noFit");
        expect(problem(rotatePart(circuit, "w1"))).toBe("noFit");
    });
});

describe("the parts", () => {
    test("every part has a name, terminals that fit its placement, and a picture of plain SVG", () => {
        expect(PARTS.map((part) => part.type)).toEqual(["resistor", "button", "potentiometer", "led", "rgb_led", "buzzer",
            "light_sensor", "sound_sensor", "touch_sensor", "pir_sensor", "sonar", "servo"]);
        for (const part of PARTS) {
            expect(part.label).toMatch(/^breadboard\./);
            expect(part.terminals.length).toBe(part.placement.kind === "legs" ? 2 : part.placement.offsets.length);
            // At rest, and at work: lit, acting on a signal, held, and broken.
            for (const live of [undefined, { light: 1, lights: [1, 0.5, 0.2], signal: 120, broken: false, inputs: { pressed: true } }, { light: 0, lights: [], signal: null, broken: true, inputs: {} }]) {
                const picture = part.picture(defaultProperties(part), 3, live);
                expect(picture).toMatch(/^</);
                expect(picture).not.toMatch(/script|href|on\w+=|NaN|undefined/i);
            }
        }
    });

    test("the bands of a resistor are its two digits and its number of zeros", () => {
        expect(bands(220)).toEqual([2, 2, 1]);
        expect(bands(4700)).toEqual([4, 7, 2]);
        expect(bands(1000000)).toEqual([1, 0, 5]);
        expect([ohmText(220), ohmText(4700), ohmText(1000000)]).toEqual(["220 Ω", "4.7 kΩ", "1 MΩ"]);
    });

    test("properties from a document: the valid ones, defaults for the rest, nothing else", () => {
        const led = partDescription("led");
        expect(validProperties(led, { color: "blue", extra: 1 })).toEqual({ color: "blue" });
        expect(validProperties(led, { color: "<svg>" })).toEqual({ color: "red" });
        expect(validProperties(led, null)).toEqual({ color: "red" });
        expect(validProperties(partDescription("potentiometer"), { position: "50", ohm: 1000 })).toEqual({ ohm: 1000, position: 50 });
    });
});

describe("the document", () => {
    const build = () => {
        let circuit = ok(addPart(EMPTY_CIRCUIT, "resistor", ["c5", "c9"], { ohm: 330 }));
        circuit = ok(addPart(circuit, "led", ["d9", "d10"], { color: "yellow" }));
        circuit = ok(addFootprintPart(circuit, "button", "e12", 0));
        circuit = ok(addWire(circuit, "xr5", "a5", "red"));
        return ok(addWire(circuit, "e10", "xl1", "black"));
    };

    test("a circuit goes into a document that can be saved, and comes back the same", () => {
        const circuit = build();
        const data = toDocument(circuit);
        expect(isScenarioDocument({ version: 1, data })).toBe(true);
        expect(fromDocument(JSON.parse(JSON.stringify(data)), 1)).toEqual(circuit);
        // New items get ids after the ones of the document.
        const again = fromDocument(data, 1);
        expect(ok(addWire(again, "j1", "j2", "red")).wires[2].id).toBe("w3");
    });

    test("what cannot be in a circuit is left out of a document from elsewhere", () => {
        const circuit = fromDocument({
            parts: [
                { id: "p1", type: "led", at: ["d9", "d10"], props: { color: "purple" } },
                { id: "p1", type: "led", at: ["g9", "g10"] }, // a double id
                { id: "p3", type: "laser", at: ["a1", "a2"] }, // no such part
                { id: "p4", type: "resistor", at: ["d10", "d14"] }, // a hole that is taken
                { id: "p5", type: "resistor", at: ["a1", "zz"] }, // no such hole
                { id: "p6", type: "button", at: ["a1", "a2", "a3", "a4"] }, // not its footprint
                { id: "__proto__", type: "led", at: ["h1", "h2"] },
                "junk", null,
            ],
            wires: [
                { id: "w7", from: "xr5", to: "a5", color: "pink" },
                { id: "w8", from: "a5", to: "b7", color: "red" }, // a5 is taken
                { id: "w9", from: 3, to: "b7" },
            ],
        }, 1);
        expect(circuit.parts).toEqual([{ id: "p1", type: "led", at: ["d9", "d10"], props: { color: "red" } }]);
        expect(circuit.wires).toEqual([{ id: "w7", from: "xr5", to: "a5", color: "red" }]);
    });

    test("something that is no circuit, or of another version, gives an empty one", () => {
        for (const data of [null, 3, "x", [], { parts: "many" }]) {
            expect(isEmpty(fromDocument(data, 1))).toBe(true);
        }
        expect(isEmpty(fromDocument(toDocument(build()), 2))).toBe(true);
    });
});

describe("straight wires", () => {
    const wire = (from, to, via) => ({ id: "w1", from, to, color: "red", route: "straight", ...(via ? { via } : {}) });
    const one = (from, to) => addWire(EMPTY_CIRCUIT, from, to, "red", "straight").circuit;

    test("a straight wire runs horizontally and vertically: sideways first, then up or down", () => {
        expect(wirePath({ id: "w1", from: "a1", to: "c5", color: "red" })).toBeNull(); // hanging
        expect(wirePath(wire("a1", "a5"))).toEqual([[7, 3.5], [7, 7.5]]);
        expect(wirePath(wire("a1", "c5"))).toEqual([[7, 3.5], [9, 3.5], [9, 7.5]]);
        // Over its corners; a corner in line with its neighbours is not in the line.
        expect(wirePath(wire("a1", "c5", [[7, 5], [9, 5]]))).toEqual([[7, 3.5], [7, 5], [9, 5], [9, 7.5]]);
        expect(wirePath(wire("a1", "a5", [[7, 5]]))).toEqual([[7, 3.5], [7, 7.5]]);
        for (const path of [wirePath(wire("a1", "j17", [[10, 2], [3, 20], [3, 20]]))]) {
            for (let index = 1; index < path.length; index++) {
                expect(path[index][0] === path[index - 1][0] || path[index][1] === path[index - 1][1]).toBe(true);
            }
        }
    });

    test("a piece is shifted sideways: its neighbours follow, and at an end a new piece appears", () => {
        // a1 to a5 is one upright piece; shifted to x = 6 it gets two corners and is piece 1.
        let bent = bendWire(one("a1", "a5"), "w1", 0, 6.2);
        expect(bent).toMatchObject({ ok: true, piece: 1 });
        expect(bent.circuit.wires[0].via).toEqual([[6, 3.5], [6, 7.5]]);
        // Shifted back in line, the corners are gone.
        bent = bendWire(bent.circuit, "w1", 1, 7);
        expect(bent.circuit.wires[0].via).toBeUndefined();
        expect(wirePath(bent.circuit.wires[0])).toHaveLength(2);
        // The middle piece of a Z keeps its neighbours at their ends.
        const z = { parts: [], wires: [wire("a1", "c5", [[7, 5], [9, 5]])] };
        bent = bendWire(z, "w1", 1, 6);
        expect(bent.circuit.wires[0].via).toEqual([[7, 6], [9, 6]]);
        expect(bent.piece).toBe(1);
        // It stays on the shield, and a circuit that does not change is the same circuit.
        expect(bendWire(z, "w1", 1, -40).circuit.wires[0].via).toEqual([[7, 0.5], [9, 0.5]]);
        expect(bendWire(z, "w1", 1, 5).circuit).toBe(z);
        // No such piece, a hanging wire, a part.
        expect(bendWire(z, "w1", 3, 6).ok).toBe(false);
        expect(bendWire(addWire(EMPTY_CIRCUIT, "a1", "a5", "red").circuit, "w1", 0, 6).ok).toBe(false);
        expect(bendWire(z, "p1", 0, 6).ok).toBe(false);
    });

    test("a wire that hangs again loses its corners; its ends and its colour stay", () => {
        const z = { parts: [], wires: [wire("a1", "c5", [[7, 5], [9, 5]])] };
        expect(setWireRoute(z, "w1", "straight")).toBe(z);
        expect(setWireRoute(z, "w1", "hanging").wires[0]).toEqual({ id: "w1", from: "a1", to: "c5", color: "red" });
        expect(setWireRoute(setWireRoute(z, "w1", "hanging"), "w1", "straight").wires[0].via).toBeUndefined();
        // Moving an end keeps the corners; the line stays square.
        const moved = moveTerminal(z, "w1", 1, "j9").circuit.wires[0];
        expect(moved.via).toEqual([[7, 5], [9, 5]]);
        expect(wirePath(moved).at(-1)).toEqual([18, 11.5]);
    });

    test("the document keeps route and corners, and takes only corners that are places", () => {
        const z = { parts: [], wires: [wire("a1", "c5", [[7, 5], [9, 5]]), { id: "w2", from: "a2", to: "a3", color: "blue" }] };
        const document = toDocument(z);
        expect(document.wires[1]).toEqual({ id: "w2", from: "a2", to: "a3", color: "blue" });
        expect(fromDocument(JSON.parse(JSON.stringify(document)))).toEqual(z);
        expect(isScenarioDocument({ version: 1, data: document })).toBe(true);
        const odd = fromDocument({ parts: [], wires: [
            { id: "w1", from: "a1", to: "c5", color: "red", route: "straight", via: [[7.2, 5.1], "x", [1, 2, 3], [NaN, 1], [900, -4]] },
            { id: "w2", from: "a2", to: "a3", color: "red", route: "wavy", via: [[7, 5]] },
            { id: "w3", from: "b2", to: "b3", color: "red", route: "straight", via: Array.from({ length: 40 }, (_, index) => [index % 20, 3]) },
        ] });
        expect(odd.wires[0].via).toEqual([[7, 5], [30.5, 0.5]]);
        expect(odd.wires[1]).toEqual({ id: "w2", from: "a2", to: "a3", color: "red" });
        expect(odd.wires[2].via.length).toBeLessThanOrEqual(MAX_CORNERS);
    });
});

describe("moving as a whole", () => {
    test("a part or a wire is shifted when all its ends find free holes; the corners of a wire go along", () => {
        let circuit = addPart(EMPTY_CIRCUIT, "resistor", ["a1", "a5"]).circuit;
        circuit = { parts: circuit.parts, wires: [{ id: "w1", from: "c1", to: "e5", color: "red", route: "straight", via: [[9, 5], [11, 5]] }] };
        expect(itemShifted(circuit, "p1", 1, 2)).toEqual(["b3", "b7"]);
        expect(moveItem(circuit, "p1", 1, 2).circuit.parts[0].at).toEqual(["b3", "b7"]);
        // Over the gap of the breadboard, and from the breadboard to a row of sockets half a pitch higher.
        expect(itemShifted(circuit, "p1", 7, 0)).toEqual(["f1", "f5"]);
        expect(itemShifted(circuit, "p1", 15, -1.5)).toEqual(["ascl", "ad13"]);
        expect(itemShifted(circuit, "p1", -1, 0)).toBeNull();
        expect(moveItem(circuit, "p1", -1, 0)).toEqual({ ok: false, problem: "noFit" });
        expect(moveItem(circuit, "p1", 2, 0)).toEqual({ ok: false, problem: "taken" });
        const wire = moveItem(circuit, "w1", 0, 3).circuit.wires[0];
        expect(wire).toMatchObject({ from: "c4", to: "e8", via: [[9, 8], [11, 8]] });
    });

    test("where a moved end would land is known also when it cannot be there", () => {
        let circuit = addPart(EMPTY_CIRCUIT, "resistor", ["a1", "a5"]).circuit;
        circuit = addWire(circuit, "b1", "b4", "red").circuit;
        expect(terminalMoved(circuit, "p1", 1, "b4")).toEqual(["a1", "b4"]);
        expect(putProblem(circuit, "p1", ["a1", "b4"])).toBe("taken");
        expect(putProblem(circuit, "p1", ["a1", "a17"])).toBe("tooFar");
        expect(putProblem(circuit, "p1", ["a1", "a6"])).toBeNull();
        expect(terminalMoved(circuit, "w1", 0, "c9")).toEqual(["c9", "b4"]);
        expect(putProblem(circuit, "p1", null)).toBe("noFit");
    });
});
