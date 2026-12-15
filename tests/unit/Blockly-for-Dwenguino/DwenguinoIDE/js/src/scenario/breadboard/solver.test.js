// The circuit solver of the breadboard (A12.8): a table of known circuits with the values a
// multimeter would show.
import { describe, expect, test } from "@jest/globals";
import { EMPTY_CIRCUIT, addFootprintPart, addPart, addWire }
    from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/breadboard/circuit.ts";
import { PARTS } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/breadboard/parts/index.ts";
import { defaultProperties } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/breadboard/parts/part.ts";
import { boardConditions } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/breadboard/solver/board_conditions.ts";
import { makeNetlist } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/breadboard/solver/netlist.ts";
import { solveCircuit, voltAt } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/breadboard/solver/solve.ts";

// Sockets of the shield: xr1 is "+", xl1 is "-", xr5 is pin 13, xr6 is pin 12, xl10 is A0;
// ap5 is "5V" and ap4 "3.3V" of the Arduino sockets.
const PLUS = "xr1", MINUS = "xl1", MINUS2 = "xl2", D13 = "xr5", D12 = "xr6", A0 = "xl10";

/** Builds a circuit from steps: ["wire", from, to], ["resistor", from, to, ohm], ["led", anode, cathode, color], ["button", anchor], ["pot", anchor, ohm, position]. */
function build(...steps) {
    let circuit = EMPTY_CIRCUIT;
    const ids = [];
    for (const [what, a, b, c] of steps) {
        const placed = what === "wire" ? addWire(circuit, a, b, "red")
            : what === "resistor" ? addPart(circuit, "resistor", [a, b], { ohm: c })
            : what === "led" ? addPart(circuit, "led", [a, b], { color: c ?? "red" })
            : what === "button" ? addFootprintPart(circuit, "button", a, 0)
            : addFootprintPart(circuit, "potentiometer", a, 1); // standing: three rows of one column
        if (!placed.ok) throw new Error(`${what} ${a} ${b}: ${placed.problem}`);
        circuit = placed.circuit;
        ids.push(placed.id);
        if (what === "pot") {
            circuit = { ...circuit, parts: circuit.parts.map((part) => (part.id === placed.id ? { ...part, props: { ohm: b, position: c } } : part)) };
        }
    }
    return { circuit, ids };
}
const high = (...pins) => Object.fromEntries(pins.map((pin) => [pin, { mode: "output", volt: 5 }]));
const dwenguino = (pins) => boardConditions("dwenguino", pins);
const kinds = (solution) => solution.problems.map((problem) => problem.kind);
const mA = (amp) => amp * 1000;

describe("resistors", () => {
    test("in series: one current, and the voltage divides as the resistances", () => {
        // + - 1 kΩ - row 3 - 2.2 kΩ - row 8 - "-"
        const { circuit, ids } = build(["wire", PLUS, "a1"], ["resistor", "b1", "b3", 1000], ["resistor", "c3", "c8", 2200], ["wire", "a8", MINUS]);
        const solution = solveCircuit(circuit, dwenguino());
        expect(solution.problems).toEqual([]);
        expect(mA(solution.amps[ids[1]][0])).toBeCloseTo(5 / 3.2, 6);
        expect(mA(solution.amps[ids[2]][0])).toBeCloseTo(5 / 3.2, 6);
        expect(voltAt(solution, "e1")).toBeCloseTo(5, 9);
        expect(voltAt(solution, "e3")).toBeCloseTo(5 * 2200 / 3200, 6);
        expect(voltAt(solution, "e8")).toBeCloseTo(0, 9);
        expect(voltAt(solution, "f3")).toBeNull(); // the other side of the gap is another strip
    });

    test("in parallel: each takes its own current", () => {
        const { circuit, ids } = build(["wire", PLUS, "a1"], ["wire", "a5", MINUS], ["resistor", "b1", "b5", 1000], ["resistor", "c1", "c5", 470]);
        const solution = solveCircuit(circuit, dwenguino());
        expect(mA(solution.amps[ids[2]][0])).toBeCloseTo(5, 6);
        expect(mA(solution.amps[ids[3]][0])).toBeCloseTo(5 / 0.47, 6);
        expect(solution.problems).toEqual([]);
    });

    test("a potentiometer divides the voltage by where its knob stands; an input reads it without taking current", () => {
        // The potentiometer stands in h1, h2, h3: end, wiper, end.
        const at = (position) => build(["pot", "h1", 10000, position], ["wire", PLUS, "j1"], ["wire", MINUS, "j3"], ["wire", A0, "j2"]).circuit;
        for (const [position, volt] of [[0, 5], [25, 3.75], [50, 2.5], [100, 0]]) {
            const solution = solveCircuit(at(position), dwenguino());
            expect(solution.pins.A0.volt).toBeCloseTo(volt, 2);
            expect(solution.pins.A0.amp).toBe(0);
            expect(solution.problems).toEqual([]);
        }
    });

    test("on the Dwenguino V3 '+' is 3.3 V", () => {
        const { circuit, ids } = build(["wire", PLUS, "a1"], ["resistor", "b1", "b5", 330], ["wire", "a5", MINUS]);
        const solution = solveCircuit(circuit, boardConditions("dwenguino_v3"));
        expect(mA(solution.amps[ids[1]][0])).toBeCloseTo(10, 6);
        expect(solution.volts.VCC).toBe(3.3);
        expect(solution.volts["5V"]).toBe(5);
    });
});

describe("LEDs", () => {
    const blink = (color, ohm = 220) => build(["wire", D13, "a1"], ["resistor", "b1", "b5", ohm], ["led", "c5", "c6", color], ["wire", "a6", MINUS]);

    test("a red LED with 220 Ω on a pin that is high: about 12 mA, about 2 V over the LED", () => {
        const { circuit, ids } = blink("red");
        const solution = solveCircuit(circuit, dwenguino(high("D13")));
        expect(solution.problems).toEqual([]);
        const amp = solution.amps[ids[2]][0];
        expect(mA(amp)).toBeGreaterThan(11.5);
        expect(mA(amp)).toBeLessThan(12.8);
        expect(solution.amps[ids[1]][0]).toBeCloseTo(amp, 9); // the same current through the resistor
        expect(solution.pins.D13.amp).toBeCloseTo(amp, 9); // and out of the pin
        expect(voltAt(solution, "e5") - voltAt(solution, "e6")).toBeGreaterThan(1.85);
        expect(voltAt(solution, "e5") - voltAt(solution, "e6")).toBeLessThan(2.0);
        expect(solution.pins.D13.volt).toBeCloseTo(5 - amp * 25, 6); // the pin sags under load
    });

    test("the pin low: no current", () => {
        const { circuit, ids } = blink("red");
        const solution = solveCircuit(circuit, dwenguino({ D13: { mode: "output", volt: 0 } }));
        expect(Math.abs(solution.amps[ids[2]][0])).toBeLessThan(1e-9);
        expect(solution.problems).toEqual([]);
    });

    test("every colour has the voltage of its data sheet at 20 mA", () => {
        for (const [color, forward] of [["red", 2.0], ["yellow", 2.1], ["green", 2.2], ["blue", 3.2], ["white", 3.2]]) {
            // "+" - resistor - LED - "-", with the resistor that gives 20 mA: (5 - forward) / 0.02 is not in
            // the kit, so two LEDs are compared instead: more voltage over the LED, less current.
            const { circuit, ids } = build(["wire", PLUS, "a1"], ["resistor", "b1", "b5", 100], ["led", "c5", "c6", color], ["wire", "a6", MINUS]);
            const solution = solveCircuit(circuit, dwenguino());
            const amp = solution.amps[ids[2]][0];
            const over = voltAt(solution, "e5") - voltAt(solution, "e6");
            expect(over + amp * 100).toBeCloseTo(5, 6);
            // Near 20 mA the voltage is near the data sheet's (8 Ω and 50 mV per factor e away from it).
            expect(Math.abs(over - (forward + (amp - 0.02) * 8 + 0.05 * Math.log(amp / 0.02)))).toBeLessThan(1e-3);
        }
    });

    test("a blue LED hardly lights on the 3.3 V of the V3", () => {
        const { circuit, ids } = build(["wire", PLUS, "a1"], ["resistor", "b1", "b5", 100], ["led", "c5", "c6", "blue"], ["wire", "a6", MINUS]);
        const solution = solveCircuit(circuit, boardConditions("dwenguino_v3"));
        const onV3 = mA(solution.amps[ids[2]][0]);
        expect(onV3).toBeGreaterThan(0.5);
        expect(onV3).toBeLessThan(5);
        expect(mA(solveCircuit(circuit, dwenguino()).amps[ids[2]][0])).toBeGreaterThan(3 * onV3);
    });

    test("without a resistor: too much current through the LED and out of the pin, both named", () => {
        const { circuit, ids } = build(["wire", D13, "a5"], ["led", "c5", "c6", "red"], ["wire", "a6", MINUS]);
        const solution = solveCircuit(circuit, dwenguino(high("D13")));
        expect(solution.solved).toBe(true);
        expect(solution.problems).toEqual([
            { kind: "ledCurrent", part: ids[1], amp: expect.any(Number), maxAmp: 0.02 },
            { kind: "pinCurrent", pin: "D13", amp: expect.any(Number), maxAmp: 0.02 },
        ]);
        expect(mA(solution.problems[0].amp)).toBeGreaterThan(60);
        expect(mA(solution.problems[0].amp)).toBeLessThan(100);
    });

    test("without a resistor on '+': hundreds of milliampere through the LED", () => {
        const { circuit } = build(["wire", PLUS, "a5"], ["led", "c5", "c6", "red"], ["wire", "a6", MINUS]);
        const solution = solveCircuit(circuit, dwenguino());
        expect(kinds(solution)).toEqual(["ledCurrent"]);
        expect(mA(solution.problems[0].amp)).toBeGreaterThan(200);
    });

    test("the wrong way round: no current, and nothing is wrong", () => {
        const { circuit, ids } = build(["wire", D13, "a1"], ["resistor", "b1", "b5", 220], ["led", "c6", "c5", "red"], ["wire", "a6", MINUS]);
        const solution = solveCircuit(circuit, dwenguino(high("D13")));
        expect(Math.abs(solution.amps[ids[2]][0])).toBeLessThan(1e-9);
        expect(solution.problems).toEqual([]);
    });

    test("two LEDs in series on 5 V share the voltage; three red ones hardly light", () => {
        const two = build(["wire", PLUS, "a1"], ["resistor", "b1", "b5", 100], ["led", "c5", "c6"], ["led", "d6", "d7"], ["wire", "a7", MINUS]);
        const solved = solveCircuit(two.circuit, dwenguino());
        expect(mA(solved.amps[two.ids[2]][0])).toBeGreaterThan(5);
        expect(solved.amps[two.ids[3]][0]).toBeCloseTo(solved.amps[two.ids[2]][0], 9);
        const three = build(["wire", PLUS, "a1"], ["resistor", "b1", "b5", 100], ["led", "c5", "c6"], ["led", "d6", "d7"], ["led", "c7", "c8"], ["wire", "a8", MINUS]);
        expect(mA(solveCircuit(three.circuit, dwenguino()).amps[three.ids[2]][0])).toBeLessThan(0.5);
    });

    test("two pins, each with its LED on one resistor: every current adds up (Kirchhoff)", () => {
        const { circuit, ids } = build(["wire", D13, "a1"], ["wire", D12, "a2"], ["led", "b1", "b4"], ["led", "b2", "c4", "green"],
            ["resistor", "d4", "d8", 330], ["wire", "a8", MINUS]);
        const solution = solveCircuit(circuit, dwenguino(high("D13", "D12")));
        const [red, green, resistor] = [ids[2], ids[3], ids[4]].map((id) => solution.amps[id][0]);
        expect(red + green).toBeCloseTo(resistor, 9);
        expect(red).toBeGreaterThan(green); // the red one needs less voltage
        expect(solution.pins.D13.amp).toBeCloseTo(red, 9);
        expect(solution.problems).toEqual([]);
    });
});

describe("shorts", () => {
    test("a wire from '+' to '-' is a short: nothing is solved", () => {
        const solution = solveCircuit(build(["wire", PLUS, MINUS]).circuit, dwenguino());
        expect(solution.solved).toBe(false);
        expect(solution.problems).toEqual([{ kind: "short", nets: expect.arrayContaining(["VCC", "GND"]) }]);
        expect(solution.volts.VCC).toBeNull();
    });

    test("a short through strips and wires, and through a button when it is held down", () => {
        expect(kinds(solveCircuit(build(["wire", PLUS, "a1"], ["wire", "b1", "a2"], ["wire", "e2", MINUS]).circuit, dwenguino()))).toEqual(["short"]);
        // The button over the gap in rows 5 and 7: "+" on its upper side, "-" on its lower side.
        const { circuit, ids } = build(["button", "e5"], ["wire", PLUS, "a5"], ["wire", MINUS, "a7"]);
        expect(solveCircuit(circuit, dwenguino()).problems).toEqual([]);
        expect(kinds(solveCircuit(circuit, dwenguino(), { [ids[0]]: { pressed: true } }))).toEqual(["short"]);
    });

    test("'5V' joined to '3.3V' is a short; '+' joined to '5V' on the Dwenguino is not", () => {
        expect(kinds(solveCircuit(build(["wire", "ap5", "ap4"]).circuit, dwenguino()))).toEqual(["short"]);
        expect(solveCircuit(build(["wire", PLUS, "ap5"]).circuit, dwenguino()).problems).toEqual([]);
        expect(kinds(solveCircuit(build(["wire", PLUS, "ap5"]).circuit, boardConditions("dwenguino_v3")))).toEqual(["short"]);
    });

    test("a potentiometer turned to its end between '+' and '-' through its wiper: over 1 A, a short", () => {
        const { circuit } = build(["pot", "h1", 1000, 0], ["wire", PLUS, "j1"], ["wire", MINUS, "j2"]);
        const solution = solveCircuit(circuit, dwenguino());
        expect(solution.solved).toBe(true);
        expect(kinds(solution)).toEqual(["short", "short"]); // named at "+" and at "-"
    });

    test("a pin that is high with a wire to '-': too much current out of the pin", () => {
        const solution = solveCircuit(build(["wire", D13, MINUS]).circuit, dwenguino(high("D13")));
        expect(solution.problems).toEqual([{ kind: "pinCurrent", pin: "D13", amp: 0.2, maxAmp: 0.02 }]);
        expect(solution.pins.D13.volt).toBe(0);
    });

    test("two pins joined, one high and one low: too much through both", () => {
        const solution = solveCircuit(build(["wire", D13, D12]).circuit, dwenguino({ ...high("D13"), D12: { mode: "output", volt: 0 } }));
        expect(kinds(solution)).toEqual(["pinCurrent", "pinCurrent"]);
        expect(solution.pins.D13.amp).toBeCloseTo(0.1, 9);
        expect(solution.pins.D12.amp).toBeCloseTo(-0.1, 9);
        expect(solution.pins.D13.volt).toBeCloseTo(2.5, 9);
    });
});

describe("inputs", () => {
    // The button over the gap in rows 5 and 7. "+" on row 5; the pin and a 10 kΩ to "-" on row 7.
    const pullDown = () => build(["button", "e5"], ["wire", PLUS, "a5"], ["wire", D12, "a7"], ["resistor", "b7", "b11", 10000], ["wire", "a11", MINUS]);

    test("a button with a pull-down resistor: 0 V released, 5 V held down", () => {
        const { circuit, ids } = pullDown();
        const released = solveCircuit(circuit, dwenguino());
        expect(released.pins.D12.volt).toBeCloseTo(0, 6);
        expect(released.problems).toEqual([]);
        const held = solveCircuit(circuit, dwenguino(), { [ids[0]]: { pressed: true } });
        expect(held.pins.D12.volt).toBe(5);
        expect(mA(held.amps[ids[3]][0])).toBeCloseTo(0.5, 6);
        expect(held.amps[ids[0]]).toEqual([null, null, null]); // no current is given for contacts
        expect(held.problems).toEqual([]);
    });

    test("a button without a resistor: the input is loose until the button is held down", () => {
        const { circuit, ids } = build(["button", "e5"], ["wire", PLUS, "a5"], ["wire", D12, "a7"]);
        const released = solveCircuit(circuit, dwenguino());
        expect(released.problems).toEqual([{ kind: "looseInput", pin: "D12" }]);
        expect(released.pins.D12.volt).toBeNull();
        expect(voltAt(released, "b7")).toBeNull();
        expect(solveCircuit(circuit, dwenguino(), { [ids[0]]: { pressed: true } }).problems).toEqual([]);
    });

    test("the pull-up of the pin decides it: 5 V released, 0 V when the button connects it to '-'", () => {
        const { circuit, ids } = build(["button", "e5"], ["wire", MINUS, "a5"], ["wire", D12, "a7"]);
        const board = dwenguino({ D12: { mode: "input", pullup: true } });
        const released = solveCircuit(circuit, board);
        expect(released.pins.D12.volt).toBeCloseTo(5, 6);
        expect(released.problems).toEqual([]);
        const held = solveCircuit(circuit, board, { [ids[0]]: { pressed: true } });
        expect(held.pins.D12.volt).toBe(0);
        expect(mA(held.pins.D12.amp)).toBeCloseTo(5 / 35, 6);
    });

    test("a pin with nothing in its socket is not named, and neither is a loose pin that gives a voltage", () => {
        expect(solveCircuit(EMPTY_CIRCUIT, dwenguino()).problems).toEqual([]);
        expect(solveCircuit(EMPTY_CIRCUIT, dwenguino()).pins.D12).toEqual({ volt: null, amp: 0 });
        const solution = solveCircuit(build(["wire", D13, "a1"]).circuit, dwenguino(high("D13")));
        expect(solution.problems).toEqual([]);
        expect(voltAt(solution, "c1")).toBeCloseTo(5, 9);
    });

    test("an input behind an LED the wrong way round is loose", () => {
        const { circuit } = build(["wire", PLUS, "a2"], ["led", "b3", "b2"], ["wire", D12, "a3"]);
        expect(kinds(solveCircuit(circuit, dwenguino()))).toEqual(["looseInput"]);
    });

    test("5 V on a pin of the V3 is named; on the Dwenguino it is what a pin expects", () => {
        const { circuit } = build(["wire", "ap5", D12]);
        expect(solveCircuit(circuit, boardConditions("dwenguino_v3")).problems).toEqual([{ kind: "pinVoltage", pin: "D12", volt: 5, maxVolt: 3.3 }]);
        expect(solveCircuit(circuit, dwenguino()).problems).toEqual([]);
    });
});

describe("the solver as a whole", () => {
    test("every part has an electrical model with terminals it has", () => {
        for (const part of PARTS) {
            for (const inputs of [{}, { pressed: true }]) {
                const elements = part.electrical(defaultProperties(part), inputs);
                expect(elements.length).toBeGreaterThan(0);
                for (const element of elements) {
                    expect(element.a).toBeLessThan(part.terminals.length);
                    expect(element.b).toBeLessThan(part.terminals.length);
                    expect(element.a).not.toBe(element.b);
                }
            }
        }
    });

    test("the netlist: a strip, the wires on it and the sockets of one pin are one node", () => {
        const netlist = makeNetlist(build(["wire", D13, "a1"], ["wire", "b1", "f4"]).circuit);
        const node = netlist.nodeOfNet.get("D13");
        expect(netlist.nodes[node].sort()).toEqual(["D13", "row1L", "row4R"]);
        expect(netlist.nodeOfNet.get("row1R")).not.toBe(node);
        expect(netlist.nodeOfNet.get("socket:ap1")).toBeDefined(); // the socket without a print: a node of its own
    });

    test("parts of a type or in a socket that does not exist are left out", () => {
        const circuit = { wires: [{ id: "w1", from: "zz9", to: "a1", color: "red" }], parts: [{ id: "p1", type: "coil", at: ["a1", "a2"], props: {} }, { id: "p2", type: "led", at: ["a1"], props: {} }] };
        const solution = solveCircuit(circuit, dwenguino());
        expect(solution.solved).toBe(true);
        expect(solution.amps).toEqual({});
    });

    test("a full breadboard of 50 parts is solved well within one frame", () => {
        // A resistor over the gap in each of the 17 rows, an LED from each right strip to the next, and
        // resistors that skip a row on the left: a net of 50 parts between pin 13 and "-".
        const steps = [["wire", D13, "b1"], ["wire", MINUS, "j17"], ["resistor", "e1", "e4", 470], ["resistor", "e2", "e5", 470]];
        for (let row = 1; row <= 17; row++) {
            steps.push(["resistor", "d" + row, "g" + row, 220]);
            if (row <= 16) steps.push(["led", "h" + row, "i" + (row + 1), row % 2 ? "red" : "green"]);
            if (row <= 15) steps.push(["resistor", "a" + row, "b" + (row + 2), 1000]);
        }
        const { circuit } = build(...steps);
        expect(circuit.parts.length).toBe(50);
        solveCircuit(circuit, dwenguino(high("D13"))); // once to warm up
        const start = performance.now();
        const runs = 20;
        let solution;
        for (let run = 0; run < runs; run++) {
            solution = solveCircuit(circuit, dwenguino(high("D13")));
        }
        const each = (performance.now() - start) / runs;
        expect(solution.solved).toBe(true);
        expect(solution.problems.filter((problem) => problem.kind === "unsolved")).toEqual([]);
        expect(each).toBeLessThan(16); // about 4 ms here
    });
});
