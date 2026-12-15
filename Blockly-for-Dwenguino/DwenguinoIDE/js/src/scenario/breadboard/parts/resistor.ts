import { leg, type PartDescription } from "./part";

/** The values of the kit, in ohm. */
const VALUES = [100, 220, 330, 470, 1000, 2200, 4700, 10000, 22000, 47000, 100000, 1000000];

/** The colours of the bands for the digits 0 to 9. */
const BAND_COLORS = ["#1a1a1a", "#7b4a1e", "#d62a20", "#f08a1c", "#f2d21b", "#2e9e3f", "#2463c9", "#8e44ad", "#8a8a8a", "#ffffff"];
const GOLD = "#c9a227";

/** 4700 as "4.7 kΩ". */
export function ohmText(ohm: number): string {
    if (ohm >= 1000000) return `${ohm / 1000000} MΩ`;
    if (ohm >= 1000) return `${ohm / 1000} kΩ`;
    return `${ohm} Ω`;
}

/** The three colour bands of a value: two digits and the number of zeros. */
export function bands(ohm: number): [number, number, number] {
    const digits = String(Math.round(ohm));
    return [Number(digits[0]), Number(digits[1] ?? "0"), Math.max(0, digits.length - 2)];
}

const resistor: PartDescription = {
    type: "resistor",
    label: "breadboard.part_resistor",
    terminals: [
        { name: "a", label: "breadboard.terminal_leg1" },
        { name: "b", label: "breadboard.terminal_leg2" },
    ],
    placement: { kind: "legs", min: 2, max: 8 },
    electrical(properties) {
        return [{ kind: "resistor", a: 0, b: 1, ohm: Number(properties.ohm) }];
    },
    icon: { length: 2.6, viewBox: "-0.2 -1.5 3 3" },
    properties: [
        {
            kind: "choice",
            name: "ohm",
            label: "breadboard.property_resistance",
            options: VALUES.map((value) => ({ value, text: ohmText(value) })),
            default: 220,
        },
    ],
    picture(properties, length) {
        const body = 1.7;
        const start = (length - body) / 2;
        const [first, second, zeros] = bands(Number(properties.ohm));
        const band = (index: number, color: string): string =>
            `<rect x="${(start + 0.28 + index * 0.3).toFixed(3)}" y="-0.3" width="0.16" height="0.6" fill="${color}"/>`;
        return leg(0, 0, length, 0)
            + `<rect x="${start.toFixed(3)}" y="-0.3" width="${body}" height="0.6" rx="0.22" fill="#d9bc8c" stroke="#8a7350" stroke-width="0.04"/>`
            + band(0, BAND_COLORS[first]) + band(1, BAND_COLORS[second]) + band(2, BAND_COLORS[zeros])
            + `<rect x="${(start + body - 0.42).toFixed(3)}" y="-0.3" width="0.16" height="0.6" fill="${GOLD}"/>`;
    },
};

export default resistor;
