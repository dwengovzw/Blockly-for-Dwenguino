import type { PartDescription } from "./part";
import { MODULE_MIN_VOLT, OUTPUT_OHM, moduleBoard, pinRow } from "./module";

/**
 * A sonar sensor (HC-SR04) with four pins in a row: +, trigger, echo and −. With its supply the
 * sonar block reads its distance on the pins its trigger and echo are wired to. `distance` is
 * how far the thing in front of it is, in cm.
 */
const sonar: PartDescription = {
    type: "sonar",
    label: "breadboard.part_sonar",
    terminals: [
        { name: "plus", label: "breadboard.terminal_plus" },
        { name: "trig", label: "breadboard.terminal_trig" },
        { name: "echo", label: "breadboard.terminal_echo" },
        { name: "minus", label: "breadboard.terminal_minus" },
    ],
    placement: { kind: "footprint", offsets: pinRow(4), rotations: [1, 0] },
    properties: [
        { kind: "range", name: "distance", label: "breadboard.property_distance", min: 0, max: 200, step: 1, default: 50, unit: " cm" },
    ],
    supply: { plus: 0, minus: 3, min: MODULE_MIN_VOLT },
    sonar: { trig: 1, echo: 2, property: "distance" },
    icon: { length: 1, viewBox: "-0.8 -3 4.6 3.4" },
    electrical(_properties, _inputs, supply) {
        // It takes about 15 mA; its echo pin is low between two measurements.
        return [
            { kind: "resistor", a: 0, b: 3, ohm: 330 },
            ...((supply ?? 0) >= MODULE_MIN_VOLT ? [{ kind: "source" as const, a: 2, b: 3, volt: 0, ohm: OUTPUT_OHM }] : []),
        ];
    },
    picture() {
        const eye = (cx: number): string => `<circle cx="${cx}" cy="-1.7" r="0.78" fill="#c9cdd2" stroke="#6b6b6b" stroke-width="0.07"/><circle cx="${cx}" cy="-1.7" r="0.5" fill="#3a3f45"/>`;
        return moduleBoard(["+", "T", "E", "−"], 2.8, "#2c5fa8", "#183a6b", eye(0.45) + eye(2.55));
    },
};

export default sonar;
