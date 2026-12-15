import type { PartDescription } from "./part";
import { MODULE_MIN_VOLT, activeRing, moduleBoard, pinRow, sensorElectrical } from "./module";

/**
 * A touch sensor: with its supply its output is high while it is touched, else low. Its pins in a row: −, + and the output.
 */
const touchSensor: PartDescription = {
    type: "touch_sensor",
    label: "breadboard.part_touch_sensor",
    terminals: [
        { name: "minus", label: "breadboard.terminal_minus" },
        { name: "plus", label: "breadboard.terminal_plus" },
        { name: "out", label: "breadboard.terminal_out" },
    ],
    placement: { kind: "footprint", offsets: pinRow(3), rotations: [1, 0] },
    properties: [],
    supply: { plus: 1, minus: 0, min: MODULE_MIN_VOLT },
    hold: { label: "breadboard.hold_touch" },
    icon: { length: 1, viewBox: "-0.8 -2.9 3.6 3.3" },
    electrical(_properties, inputs, supply) {
        return sensorElectrical(inputs, supply);
    },
    picture(_properties, _length, live) {
        return moduleBoard(["−", "+", "O"], 2.6, "#b03a2e", "#6e1f17",
            `<circle cx="1" cy="-1.45" r="0.62" fill="#d9b95c" stroke="#8a6d1c" stroke-width="0.07"/><circle cx="1" cy="-1.45" r="0.3" fill="none" stroke="#8a6d1c" stroke-width="0.07"/>` + activeRing(1, -1.45, 0.8, !!live?.inputs.pressed));
    },
};

export default touchSensor;
