import { leg, type PartDescription } from "./part";
import { LED_MAX_AMP } from "./led";

/**
 * An RGB LED with four legs in a row: red, the common − (the longest leg), green and blue.
 * Each colour is an LED of its own and needs its own resistor.
 */
const rgbLed: PartDescription = {
    type: "rgb_led",
    label: "breadboard.part_rgb_led",
    terminals: [
        { name: "red", label: "breadboard.terminal_red" },
        { name: "common", label: "breadboard.terminal_common" },
        { name: "green", label: "breadboard.terminal_green" },
        { name: "blue", label: "breadboard.terminal_blue" },
    ],
    placement: { kind: "footprint", offsets: [[0, 0], [1, 0], [2, 0], [3, 0]], rotations: [1, 0] },
    properties: [],
    icon: { length: 1, viewBox: "-0.6 -2.3 4.2 3" },
    electrical() {
        return [
            { kind: "diode", a: 0, b: 1, forward: 2.0, maxAmp: LED_MAX_AMP },
            { kind: "diode", a: 2, b: 1, forward: 3.0, maxAmp: LED_MAX_AMP },
            { kind: "diode", a: 3, b: 1, forward: 3.0, maxAmp: LED_MAX_AMP },
        ];
    },
    picture(_properties, _length, live) {
        const [red, green, blue] = live && !live.broken ? live.lights : [0, 0, 0];
        const most = Math.max(red ?? 0, green ?? 0, blue ?? 0);
        // The colours mix as light does; a dark LED is clear glass.
        const mixed = most > 0
            ? `rgb(${Math.round(255 * (red ?? 0) / most)}, ${Math.round(255 * (green ?? 0) / most)}, ${Math.round(255 * (blue ?? 0) / most)})`
            : live?.broken ? "#4a4441" : "#f1f3f4";
        const cx = 1.5, cy = -1.1;
        return leg(0, 0, 0.9, -0.6) + leg(1, 0, 1.3, -0.6) + leg(2, 0, 1.7, -0.6) + leg(3, 0, 2.1, -0.6)
            + (most > 0 ? `<circle cx="${cx}" cy="${cy}" r="${(0.9 + 0.9 * most).toFixed(3)}" fill="${mixed}" opacity="${(0.15 + 0.4 * most).toFixed(3)}"/>` : "")
            + `<circle cx="${cx}" cy="${cy}" r="0.75" fill="${mixed}" stroke="#8a8a8a" stroke-width="0.07"/>`
            + (live?.broken ? `<path d="M ${cx - 0.3} ${cy - 0.3} l 0.6 0.6 m 0 -0.6 l -0.6 0.6" stroke="#f2d21b" stroke-width="0.14" stroke-linecap="round" fill="none"/>` : `<circle cx="${cx - 0.22}" cy="${cy - 0.25}" r="0.17" fill="#ffffff" opacity="0.6"/>`)
            + [["R", "#d62a20"], ["−", "#1a1a1a"], ["G", "#1f7a2e"], ["B", "#1c4588"]].map(([print, fill], index) => `<text x="${index}" y="0.75" font-size="0.42" font-weight="700" text-anchor="middle" fill="${fill}" stroke="#ffffff" stroke-width="0.1" paint-order="stroke">${print}</text>`).join("");
    },
};

export default rgbLed;
