import { leg, type PartDescription } from "./part";
import { ohmText } from "./resistor";

const VALUES = [1000, 10000, 100000];

/**
 * A potentiometer with three legs in a row: the two ends of its resistance, and between them
 * the wiper. `position` is where the knob stands: 0 % is at the first end, 100 % at the second.
 */
/** What is left between the wiper and an end when the knob is turned fully to it, in ohm. */
const END_OHM = 1;

const potentiometer: PartDescription = {
    type: "potentiometer",
    label: "breadboard.part_potentiometer",
    terminals: [
        { name: "a", label: "breadboard.terminal_end1" },
        { name: "wiper", label: "breadboard.terminal_wiper" },
        { name: "b", label: "breadboard.terminal_end2" },
    ],
    placement: { kind: "footprint", offsets: [[0, 0], [1, 0], [2, 0]], rotations: [1, 0] },
    icon: { length: 1, viewBox: "-0.6 -2.3 3.2 3.2" },
    electrical(properties) {
        const ohm = Number(properties.ohm);
        const share = Math.min(1, Math.max(0, Number(properties.position) / 100));
        return [
            { kind: "resistor", a: 0, b: 1, ohm: END_OHM + ohm * share },
            { kind: "resistor", a: 1, b: 2, ohm: END_OHM + ohm * (1 - share) },
        ];
    },
    properties: [
        {
            kind: "choice",
            name: "ohm",
            label: "breadboard.property_resistance",
            options: VALUES.map((value) => ({ value, text: ohmText(value) })),
            default: 10000,
        },
        { kind: "range", name: "position", label: "breadboard.property_position", min: 0, max: 100, step: 1, default: 50, unit: "%" },
    ],
    picture(properties) {
        // The knob turns over 270 degrees: 0 % looks down-left, 100 % down-right.
        const angle = ((Number(properties.position) / 100) * 270 - 135) * Math.PI / 180;
        const cx = 1, cy = -0.55, r = 0.7;
        const x = cx + Math.sin(angle) * r * 0.8, y = cy - Math.cos(angle) * r * 0.8;
        return leg(0, 0, 0, -0.3) + leg(1, 0, 1, -0.3) + leg(2, 0, 2, -0.3)
            + `<rect x="-0.35" y="-1.6" width="2.7" height="1.5" rx="0.15" fill="#2f6fb0" stroke="#1b4570" stroke-width="0.05"/>`
            + `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#e9e4d8" stroke="#8c8674" stroke-width="0.06"/>`
            + `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(3)}" y2="${y.toFixed(3)}" stroke="#3a3a3a" stroke-width="0.16" stroke-linecap="round"/>`;
    },
};

export default potentiometer;
