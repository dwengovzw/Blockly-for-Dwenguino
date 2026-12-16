// The parts list of a circuit (A15.2): what goes in the kit box.
import { describe, expect, it } from "@jest/globals";
import { partsList } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/breadboard/parts_list.ts";

const TEXTS = {
    "breadboard.part_resistor": "Resistor", "breadboard.part_led": "LED", "breadboard.part_potentiometer": "Potentiometer",
    "breadboard.part_servo": "Servo", "breadboard.part_light_sensor": "Light sensor", "breadboard.list_wire": "Wire",
    "breadboard.color_red": "red", "breadboard.color_green": "green",
};
const text = (id) => TEXTS[id] ?? id;
const part = (id, type, props = {}) => ({ id, type, at: ["a1", "a5"], props });
const wire = (id, color) => ({ id, from: "a1", to: "b9", color });

describe("the parts list", () => {
    it("is empty for an empty circuit", () => {
        expect(partsList({ parts: [], wires: [] }, text)).toEqual([]);
    });

    it("counts equal parts as one line", () => {
        const circuit = { parts: [part("p1", "resistor", { ohm: 220 }), part("p2", "led", { color: "red" }), part("p3", "resistor", { ohm: 220 })], wires: [] };
        expect(partsList(circuit, text)).toEqual([{ count: 2, name: "Resistor 220 Ω" }, { count: 1, name: "LED, red" }]);
    });

    it("keeps parts of another value or colour apart", () => {
        const circuit = { parts: [part("p1", "resistor", { ohm: 220 }), part("p2", "resistor", { ohm: 10000 }), part("p3", "led", { color: "green" }), part("p4", "led", { color: "red" })], wires: [] };
        expect(partsList(circuit, text)).toEqual([{ count: 1, name: "Resistor 220 Ω" }, { count: 1, name: "Resistor 10 kΩ" }, { count: 1, name: "LED, green" }, { count: 1, name: "LED, red" }]);
    });

    it("leaves out what is set while the circuit works", () => {
        const circuit = { parts: [part("p1", "light_sensor", { light: 20 }), part("p2", "light_sensor", { light: 90 }), part("p3", "potentiometer", { ohm: 10000, position: 30 }), part("p4", "potentiometer", { ohm: 10000, position: 80 })], wires: [] };
        expect(partsList(circuit, text)).toEqual([{ count: 2, name: "Potentiometer 10 kΩ" }, { count: 2, name: "Light sensor" }]);
    });

    it("lists the parts in the order of the tray, whatever the order they were placed in", () => {
        const circuit = { parts: [part("p1", "servo"), part("p2", "led", { color: "red" }), part("p3", "resistor", { ohm: 220 })], wires: [] };
        expect(partsList(circuit, text).map((line) => line.name)).toEqual(["Resistor 220 Ω", "LED, red", "Servo"]);
    });

    it("counts the wires as one line, whatever their colour", () => {
        const circuit = { parts: [part("p1", "servo")], wires: [wire("w1", "red"), wire("w2", "black"), wire("w3", "red")] };
        expect(partsList(circuit, text)).toEqual([{ count: 1, name: "Servo" }, { count: 3, name: "Wire" }]);
    });

    it("uses the part's own value for one that is missing, and skips what is no part", () => {
        const circuit = { parts: [part("p1", "resistor"), part("p2", "flux_capacitor")], wires: [] };
        expect(partsList(circuit, text)).toEqual([{ count: 1, name: "Resistor 220 Ω" }]);
    });
});
