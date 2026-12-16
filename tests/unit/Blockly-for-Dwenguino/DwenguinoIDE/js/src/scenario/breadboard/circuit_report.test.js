/**
 * @jest-environment jsdom
 */
// The report of a circuit as it is built, without a program (A15.13).
import { describe, expect, test } from "@jest/globals";
import { EMPTY_CIRCUIT, addFootprintPart, addPart, addWire }
    from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/breadboard/circuit.ts";
import { circuitReport } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/breadboard/circuit_report.ts";

const PLUS = "xr1", MINUS = "xl1", D13 = "xr5", D12 = "xr6", A0 = "xl10";

function build(...steps) {
    let circuit = EMPTY_CIRCUIT;
    for (const [what, a, b, c] of steps) {
        const placed = what === "wire" ? addWire(circuit, a, b, "red")
            : what === "resistor" ? addPart(circuit, "resistor", [a, b], { ohm: c })
            : what === "led" ? addPart(circuit, "led", [a, b], { color: c ?? "red" })
            : what === "button" ? addFootprintPart(circuit, "button", a, 0)
            : addFootprintPart(circuit, "potentiometer", a, 1);
        if (!placed.ok) throw new Error(`${what} ${a} ${b}: ${placed.problem}`);
        circuit = placed.circuit;
        if (what === "pot") {
            circuit = { ...circuit, parts: circuit.parts.map((part) => (part.id === placed.id ? { ...part, props: { ohm: b, position: c } } : part)) };
        }
    }
    return circuit;
}
const kinds = (report) => report.problems.map((problem) => problem.kind);

describe("the report of a circuit", () => {
    test("an empty breadboard has no report", () => {
        expect(circuitReport(EMPTY_CIRCUIT, "dwenguino")).toBe(null);
    });

    test("an LED with its resistor on a pin is fine, and is counted", () => {
        const circuit = build(["wire", D13, "a1"], ["resistor", "b1", "b5", 220], ["led", "c5", "c6"], ["wire", "a6", MINUS]);
        expect(circuitReport(circuit, "dwenguino")).toEqual({ parts: 2, wires: 2, problems: [] });
    });

    test("an LED without a resistor breaks when its pin is switched, whichever way it is wired", () => {
        const fromPin = build(["wire", D13, "a5"], ["led", "c5", "c6"], ["wire", "a6", MINUS]);
        expect(circuitReport(fromPin, "dwenguino").problems).toEqual([{ kind: "ledBreaks", part: expect.any(String), pin: "D13" }]);
        const toPin = build(["wire", PLUS, "a5"], ["led", "c5", "c6"], ["wire", "a6", D12]);
        expect(circuitReport(toPin, "dwenguino").problems).toEqual([{ kind: "ledBreaks", part: expect.any(String), pin: "D12" }]);
    });

    test("an LED straight from + to − breaks without any pin", () => {
        const circuit = build(["wire", PLUS, "a5"], ["led", "c5", "c6"], ["wire", "a6", MINUS]);
        expect(circuitReport(circuit, "dwenguino").problems).toEqual([{ kind: "ledBreaks", part: expect.any(String), pin: "" }]);
    });

    test("a wire from + to − is a short, and nothing else is said then", () => {
        const circuit = build(["wire", PLUS, "a1"], ["wire", "b1", MINUS], ["wire", D13, "a5"], ["led", "c5", "c6"], ["wire", "a6", "c1"]);
        expect(circuitReport(circuit, "dwenguino").problems).toEqual([{ kind: "short", held: false }]);
    });

    test("a button wired from a pin to − is no fault; a button between + and − is a short when held", () => {
        const good = build(["button", "e3"], ["wire", D12, "a3"], ["wire", "a5", MINUS]);
        expect(circuitReport(good, "dwenguino").problems).toEqual([]);
        const bad = build(["button", "e3"], ["wire", PLUS, "a3"], ["wire", "a5", MINUS]);
        expect(circuitReport(bad, "dwenguino").problems).toEqual([{ kind: "short", held: true }]);
    });

    test("a potentiometer at its end on an analog pin is no fault", () => {
        for (const position of [0, 50, 100]) {
            const circuit = build(["pot", "e10", 10000, position], ["wire", PLUS, "a10"], ["wire", "a12", MINUS], ["wire", "a11", A0]);
            expect(kinds(circuitReport(circuit, "dwenguino"))).toEqual([]);
        }
    });

    test("a pin wired straight to a supply socket is told", () => {
        const circuit = build(["wire", D13, MINUS]);
        expect(circuitReport(circuit, "dwenguino").problems).toEqual([{ kind: "pinOnSupply", pin: "D13", supply: "GND" }]);
    });

    test("5 V on a pin of a board that works at 3.3 V is told", () => {
        const circuit = build(["wire", "ap5", D13]);
        expect(circuitReport(circuit, "dwenguino_v3").problems).toEqual([
            { kind: "pinVoltage", pin: "D13", volt: expect.any(Number), maxVolt: expect.any(Number) },
            { kind: "pinOnSupply", pin: "D13", supply: "5V" },
        ]);
        expect(kinds(circuitReport(circuit, "dwenguino"))).toEqual(["pinOnSupply"]);
    });
});
