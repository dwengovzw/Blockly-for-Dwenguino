import type { PartDescription } from "./part";
import { MODULE_MIN_VOLT, activeRing, moduleBoard, pinRow, sensorElectrical } from "./module";

/**
 * A motion sensor (PIR): with its supply its output is high while something moves in front of it, else low. Its pins in a row: −, + and the output.
 */
const pirSensor: PartDescription = {
    type: "pir_sensor",
    label: "breadboard.part_pir_sensor",
    terminals: [
        { name: "minus", label: "breadboard.terminal_minus" },
        { name: "plus", label: "breadboard.terminal_plus" },
        { name: "out", label: "breadboard.terminal_out" },
    ],
    placement: { kind: "footprint", offsets: pinRow(3), rotations: [1, 0] },
    properties: [],
    supply: { plus: 1, minus: 0, min: MODULE_MIN_VOLT },
    hold: { label: "breadboard.hold_motion" },
    icon: { length: 1, viewBox: "-0.8 -2.9 3.6 3.3" },
    electrical(_properties, inputs, supply) {
        return sensorElectrical(inputs, supply);
    },
    picture(_properties, _length, live) {
        return moduleBoard(["−", "+", "O"], 2.6, "#1f7a54", "#0f4a31",
            `<circle cx="1" cy="-1.45" r="0.7" fill="#f4f4f4" stroke="#9aa0a6" stroke-width="0.07"/><path d="M 0.45 -1.45 h 1.1 M 1 -2 v 1.1 M 0.6 -1.85 l 0.8 0.8 M 1.4 -1.85 l -0.8 0.8" stroke="#c9cdd2" stroke-width="0.05"/>` + activeRing(1, -1.45, 0.88, !!live?.inputs.pressed));
    },
};

export default pirSensor;
