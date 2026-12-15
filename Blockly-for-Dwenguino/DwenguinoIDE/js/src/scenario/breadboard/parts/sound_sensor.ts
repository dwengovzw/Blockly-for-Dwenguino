import type { PartDescription } from "./part";
import { MODULE_MIN_VOLT, activeRing, moduleBoard, pinRow, sensorElectrical } from "./module";

/**
 * A sound sensor: with its supply its output is high while there is sound (the user makes it), else low. Its pins in a row: −, + and the output.
 */
const soundSensor: PartDescription = {
    type: "sound_sensor",
    label: "breadboard.part_sound_sensor",
    terminals: [
        { name: "minus", label: "breadboard.terminal_minus" },
        { name: "plus", label: "breadboard.terminal_plus" },
        { name: "out", label: "breadboard.terminal_out" },
    ],
    placement: { kind: "footprint", offsets: pinRow(3), rotations: [1, 0] },
    properties: [],
    supply: { plus: 1, minus: 0, min: MODULE_MIN_VOLT },
    hold: { label: "breadboard.hold_sound" },
    icon: { length: 1, viewBox: "-0.8 -2.9 3.6 3.3" },
    electrical(_properties, inputs, supply) {
        return sensorElectrical(inputs, supply);
    },
    picture(_properties, _length, live) {
        return moduleBoard(["−", "+", "O"], 2.6, "#7a2c8f", "#4a1858",
            `<circle cx="1" cy="-1.45" r="0.6" fill="#c9cdd2" stroke="#6b6b6b" stroke-width="0.07"/><circle cx="1" cy="-1.45" r="0.32" fill="#26282b"/>` + activeRing(1, -1.45, 0.75, !!live?.inputs.pressed));
    },
};

export default soundSensor;
