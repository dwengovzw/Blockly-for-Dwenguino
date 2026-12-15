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
/** The voltage over an LED of each colour at 20 mA, as its data sheet gives it. */
export const FORWARD_VOLT: Record<string, number> = { red: 2.0, yellow: 2.1, green: 2.2, blue: 3.2, white: 3.2 };
/** The current a 5 mm LED is made for. */
export const LED_MAX_AMP = 0.02;

const led: PartDescription = {
    type: "led",
    label: "breadboard.part_led",
    terminals: [
        { name: "anode", label: "breadboard.terminal_anode" },
        { name: "cathode", label: "breadboard.terminal_cathode" },
    ],
    placement: { kind: "legs", min: 1, max: 4 },
    icon: { length: 2, viewBox: "-0.4 -1.4 2.8 2.8" },
    electrical(properties) {
        return [{ kind: "diode", a: 0, b: 1, forward: FORWARD_VOLT[String(properties.color)] ?? FORWARD_VOLT.red, maxAmp: LED_MAX_AMP }];
    },
    properties: [
        {
            kind: "choice",
            name: "color",
            label: "breadboard.property_color",
            options: Object.keys(COLORS).map((value) => ({ value, label: "breadboard.color_" + value })),
            default: "red",
        },
    ],
    picture(properties, length, live) {
        const broken = !!live?.broken;
        const light = broken ? 0 : Math.max(0, Math.min(1, live?.light ?? 0));
        const color = broken ? { fill: "#4a4441", edge: "#1f1b19" } : COLORS[String(properties.color)] ?? COLORS.red;
        const glow = (COLORS[String(properties.color)] ?? COLORS.red).fill;
        const middle = length / 2;
        const r = 0.62;
        // The flat side is at the cathode: the circle is cut off there.
        const flat = middle + r * 0.78;
        const dy = Math.sqrt(r * r - (r * 0.78) ** 2);
        return leg(0, 0, length, 0)
            // The light around a lit LED, and at the end a bright heart; a broken one has a burnt cross.
            + (light > 0 ? `<circle cx="${middle.toFixed(3)}" cy="0" r="${(0.8 + 0.9 * light).toFixed(3)}" fill="${glow}" opacity="${(0.15 + 0.4 * light).toFixed(3)}"/>` : "")
            + `<path d="M ${flat.toFixed(3)} ${(-dy).toFixed(3)} A ${r} ${r} 0 1 0 ${flat.toFixed(3)} ${dy.toFixed(3)} Z" fill="${color.fill}" stroke="${color.edge}" stroke-width="0.07"/>`
            + (light > 0 ? `<circle cx="${middle.toFixed(3)}" cy="0" r="0.42" fill="#ffffff" opacity="${(0.25 + 0.6 * light).toFixed(3)}"/>` : "")
            + (broken
                ? `<path d="M ${(middle - 0.3).toFixed(3)} -0.3 l 0.6 0.6 m 0 -0.6 l -0.6 0.6" stroke="#f2d21b" stroke-width="0.14" stroke-linecap="round" fill="none"/>`
                : `<circle cx="${(middle - 0.18).toFixed(3)}" cy="-0.2" r="0.16" fill="#ffffff" opacity="0.55"/>`)
            + `<text x="${(middle - r - 0.12).toFixed(3)}" y="-0.3" font-size="0.6" font-weight="700" text-anchor="end" fill="#1a1a1a" stroke="#ffffff" stroke-width="0.12" paint-order="stroke">+</text>`;
    },
};

export default led;
