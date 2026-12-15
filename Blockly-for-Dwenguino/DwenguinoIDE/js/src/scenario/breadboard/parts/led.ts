import { leg, type PartDescription } from "./part";

const COLORS: Record<string, { fill: string; edge: string }> = {
    red: { fill: "#e5372b", edge: "#8f1d15" },
    green: { fill: "#3cb44b", edge: "#1f6b2a" },
    yellow: { fill: "#f2d21b", edge: "#927d08" },
    blue: { fill: "#3b7ddd", edge: "#1c4588" },
    white: { fill: "#f4f4f4", edge: "#8a8a8a" },
};

/**
 * An LED. Its first terminal is the anode (the long leg, +), its second the cathode (the short
 * leg, at the flat side): current flows from the first to the second.
 */
const led: PartDescription = {
    type: "led",
    label: "breadboard.part_led",
    terminals: [
        { name: "anode", label: "breadboard.terminal_anode" },
        { name: "cathode", label: "breadboard.terminal_cathode" },
    ],
    placement: { kind: "legs", min: 1, max: 4 },
    icon: { length: 2, viewBox: "-0.4 -1.4 2.8 2.8" },
    properties: [
        {
            kind: "choice",
            name: "color",
            label: "breadboard.property_color",
            options: Object.keys(COLORS).map((value) => ({ value, label: "breadboard.color_" + value })),
            default: "red",
        },
    ],
    picture(properties, length) {
        const color = COLORS[String(properties.color)] ?? COLORS.red;
        const middle = length / 2;
        const r = 0.62;
        // The flat side is at the cathode: the circle is cut off there.
        const flat = middle + r * 0.78;
        const dy = Math.sqrt(r * r - (r * 0.78) ** 2);
        return leg(0, 0, length, 0)
            + `<path d="M ${flat.toFixed(3)} ${(-dy).toFixed(3)} A ${r} ${r} 0 1 0 ${flat.toFixed(3)} ${dy.toFixed(3)} Z" fill="${color.fill}" stroke="${color.edge}" stroke-width="0.07"/>`
            + `<circle cx="${(middle - 0.18).toFixed(3)}" cy="-0.2" r="0.16" fill="#ffffff" opacity="0.55"/>`
            + `<text x="${(middle - r - 0.12).toFixed(3)}" y="-0.3" font-size="0.6" font-weight="700" text-anchor="end" fill="#1a1a1a" stroke="#ffffff" stroke-width="0.12" paint-order="stroke">+</text>`;
    },
};

export default led;
