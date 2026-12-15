import { leg, type ElectricalElement, type PartDescription } from "./part";

/**
 * A push button with four legs, as in the kit. The two legs of a side (a1 and a2, b1 and b2)
 * are always connected; a press connects side a with side b. Over the gap of the breadboard
 * it sits with a1 and b1 left of the gap and a2 and b2 right of it.
 */
const button: PartDescription = {
    type: "button",
    label: "breadboard.part_button",
    terminals: [
        { name: "a1", label: "breadboard.terminal_a1" },
        { name: "a2", label: "breadboard.terminal_a2" },
        { name: "b1", label: "breadboard.terminal_b1" },
        { name: "b2", label: "breadboard.terminal_b2" },
    ],
    placement: { kind: "footprint", offsets: [[0, 0], [3, 0], [0, 2], [3, 2]], rotations: [0, 1] },
    properties: [],
    hold: { label: "breadboard.hold_button" },
    /** `pressed`: the button is held down. */
    electrical(_properties, inputs) {
        const sides: ElectricalElement[] = [{ kind: "link", a: 0, b: 1 }, { kind: "link", a: 2, b: 3 }];
        return inputs.pressed ? [...sides, { kind: "link", a: 0, b: 2 }] : sides;
    },
    icon: { length: 3, viewBox: "-0.2 -0.7 3.4 3.4" },
    picture(_properties, _length, live) {
        const pressed = !!live?.inputs.pressed;
        return leg(0, 0, 0.6, 0.3) + leg(3, 0, 2.4, 0.3) + leg(0, 2, 0.6, 1.7) + leg(3, 2, 2.4, 1.7)
            + `<rect x="0.45" y="-0.15" width="2.1" height="2.3" rx="0.18" fill="#2b2b2b" stroke="#000000" stroke-width="0.05"/>`
            + `<circle cx="0.75" cy="0.15" r="0.1" fill="#6b6b6b"/><circle cx="2.25" cy="0.15" r="0.1" fill="#6b6b6b"/>`
            + `<circle cx="0.75" cy="1.85" r="0.1" fill="#6b6b6b"/><circle cx="2.25" cy="1.85" r="0.1" fill="#6b6b6b"/>`
            + (pressed
                ? `<circle cx="1.5" cy="1" r="0.68" fill="#7d2219"/><circle cx="1.5" cy="1" r="0.54" fill="#a93226" stroke="#5c1912" stroke-width="0.07"/>`
                : `<circle cx="1.5" cy="1" r="0.68" fill="#c0392b" stroke="#7d2219" stroke-width="0.07"/>`);
    },
};

export default button;
