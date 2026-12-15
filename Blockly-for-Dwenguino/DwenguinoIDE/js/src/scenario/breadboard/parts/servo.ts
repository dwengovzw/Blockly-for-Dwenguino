import type { PartDescription } from "./part";
import { MODULE_MIN_VOLT, moduleBoard, pinRow } from "./module";

/**
 * A small servo with its three pins in a row: − (brown), + (red) and the signal (orange). With
 * its supply it turns to the angle the program puts on its signal pin (0 to 180 degrees).
 */
const servo: PartDescription = {
    type: "servo",
    label: "breadboard.part_servo",
    terminals: [
        { name: "minus", label: "breadboard.terminal_minus" },
        { name: "plus", label: "breadboard.terminal_plus" },
        { name: "signal", label: "breadboard.terminal_signal" },
    ],
    placement: { kind: "footprint", offsets: pinRow(3), rotations: [1, 0] },
    properties: [],
    supply: { plus: 1, minus: 0, min: MODULE_MIN_VOLT },
    signal: { terminal: 2, kind: "servo" },
    icon: { length: 1, viewBox: "-0.8 -3.3 3.6 3.6" },
    electrical() {
        // At rest a servo takes a few milliampere.
        return [{ kind: "resistor", a: 1, b: 0, ohm: 1000 }];
    },
    picture(_properties, _length, live) {
        // The horn points up at 90 degrees, left at 0 and right at 180.
        const angle = Math.max(0, Math.min(180, live?.signal ?? 90));
        const cx = 1, cy = -1.75;
        return moduleBoard(["−", "+", "S"], 3.1, "#2c5fa8", "#183a6b",
            `<circle cx="${cx}" cy="${cy}" r="0.62" fill="#e9e4d8" stroke="#8c8674" stroke-width="0.06"/>`
            + `<g transform="rotate(${(angle - 90).toFixed(1)} ${cx} ${cy})">`
            + `<rect x="${cx - 0.16}" y="${cy - 1.15}" width="0.32" height="1.3" rx="0.16" fill="#ffffff" stroke="#6b6b6b" stroke-width="0.05"/>`
            + `</g><circle cx="${cx}" cy="${cy}" r="0.12" fill="#6b6b6b"/>`);
    },
};

export default servo;
