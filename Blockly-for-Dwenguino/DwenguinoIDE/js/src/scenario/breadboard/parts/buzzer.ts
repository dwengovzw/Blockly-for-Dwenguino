import { leg, type PartDescription } from "./part";

/**
 * A piezo buzzer with two legs. It sounds at the frequency of the tone the program plays on the
 * pin of one leg, when the other leg has a way to − (or the other way round).
 */
const buzzer: PartDescription = {
    type: "buzzer",
    label: "breadboard.part_buzzer",
    terminals: [
        { name: "a", label: "breadboard.terminal_anode" },
        { name: "b", label: "breadboard.terminal_cathode" },
    ],
    placement: { kind: "legs", min: 2, max: 4 },
    properties: [],
    signal: { terminal: 0, kind: "tone" },
    icon: { length: 2, viewBox: "-0.6 -1.6 3.2 3.2" },
    electrical() {
        return [{ kind: "resistor", a: 0, b: 1, ohm: 500 }];
    },
    picture(_properties, length, live) {
        const middle = length / 2;
        const sounds = (live?.signal ?? 0) > 0;
        const wave = (r: number): string => `<path d="M ${(middle + r * 0.7).toFixed(3)} ${(-r * 0.7).toFixed(3)} A ${r} ${r} 0 0 1 ${(middle + r * 0.7).toFixed(3)} ${(r * 0.7).toFixed(3)}" fill="none" stroke="#f08a1c" stroke-width="0.12" stroke-linecap="round"/>`;
        return leg(0, 0, length, 0)
            + `<circle cx="${middle}" cy="0" r="1" fill="#26282b" stroke="#000000" stroke-width="0.06"/>`
            + `<circle cx="${middle}" cy="0" r="0.22" fill="#6b6f75"/>`
            + `<text x="${(middle - 0.6).toFixed(3)}" y="-0.35" font-size="0.5" font-weight="700" text-anchor="middle" fill="#ffffff">+</text>`
            + (sounds ? wave(1.3) + wave(1.65) : "");
    },
};

export default buzzer;
