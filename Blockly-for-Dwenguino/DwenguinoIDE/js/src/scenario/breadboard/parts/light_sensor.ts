import { leg, type PartDescription } from "./part";

/**
 * A light sensor (LDR): a resistor that lets more current through the more light falls on it.
 * `light` is how much light there is: in the dark it has 1 MΩ, in full light 1 kΩ. With a
 * resistor in series it makes a voltage for analogRead.
 */
const lightSensor: PartDescription = {
    type: "light_sensor",
    label: "breadboard.part_light_sensor",
    terminals: [
        { name: "a", label: "breadboard.terminal_leg1" },
        { name: "b", label: "breadboard.terminal_leg2" },
    ],
    placement: { kind: "legs", min: 1, max: 4 },
    properties: [
        { kind: "range", name: "light", label: "breadboard.property_light", min: 0, max: 100, step: 1, default: 50, unit: "%" },
    ],
    icon: { length: 2, viewBox: "-0.4 -1.4 2.8 2.8" },
    electrical(properties) {
        const share = Math.min(1, Math.max(0, Number(properties.light) / 100));
        return [{ kind: "resistor", a: 0, b: 1, ohm: Math.round(10 ** (6 - 3 * share)) }];
    },
    picture(properties, length) {
        const middle = length / 2;
        const share = Math.min(1, Math.max(0, Number(properties.light) / 100));
        // The track of the sensor, and the light on it: the more light, the lighter the disc.
        const shade = Math.round(120 + 110 * share);
        return leg(0, 0, length, 0)
            + `<circle cx="${middle}" cy="0" r="0.7" fill="rgb(${shade}, ${Math.round(shade * 0.86)}, ${Math.round(shade * 0.45)})" stroke="#7a5a12" stroke-width="0.07"/>`
            + `<path d="M ${(middle - 0.4).toFixed(3)} -0.3 h 0.8 v 0.2 h -0.8 v 0.2 h 0.8 v 0.2 h -0.8" fill="none" stroke="#7d2219" stroke-width="0.09"/>`;
    },
};

export default lightSensor;
