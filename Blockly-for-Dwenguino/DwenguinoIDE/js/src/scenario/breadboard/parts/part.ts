/**
 * What a part of the breadboard is (REFACTORING_PLAN.md A12.7). A part is one description in
 * one file of this folder: its name, its terminals, how it goes into the holes, what the user
 * can set on it, and its picture. parts/index.ts lists the descriptions; nothing else names a
 * part. Its electrical model (`electrical`) is what the solver reads (A12.8).
 *
 * A description knows nothing of the page. Texts are ids of ide_messages.ts.
 */

export type PropertyValue = string | number;
export type PartProperties = Record<string, PropertyValue>;

/** A value the user chooses from a list. */
export interface ChoiceProperty {
    kind: "choice";
    name: string;
    /** Text id of its name. */
    label: string;
    /** The values; `text` is shown as it is, `label` is a text id. */
    options: { value: PropertyValue; text?: string; label?: string }[];
    default: PropertyValue;
}

/** A number the user sets with a slider. */
export interface RangeProperty {
    kind: "range";
    name: string;
    label: string;
    min: number;
    max: number;
    step: number;
    default: number;
    /** Printed after the number, as it is: "%". */
    unit: string;
}

export type PartProperty = ChoiceProperty | RangeProperty;

export interface Terminal {
    /** Its name in the electrical model: "anode", "wiper". */
    name: string;
    /** Text id of its name for the user. */
    label: string;
}

/**
 * How a part goes into the holes.
 *  - legs: two bendable legs that reach any two holes between `min` and `max` pitches apart.
 *  - footprint: stiff legs. `offsets` are the places of the terminals from the first one, in
 *    the part's own frame, where the second terminal lies on the x axis. `rotations` are the
 *    quarter turns (0 to 3, clockwise) the part can be put in; the first is tried first.
 */
export type Placement =
    | { kind: "legs"; min: number; max: number }
    | { kind: "footprint"; offsets: [number, number][]; rotations: number[] };

/**
 * What a part is for the solver, between two of its terminals (their index in `terminals`):
 *  - resistor: `ohm` between a and b.
 *  - diode: lets current through from a (anode) to b (cathode). `forward` is the voltage over
 *    it at 20 mA; `maxAmp` is the current it is made for.
 *  - link: a and b are one piece of metal.
 *  - source: the part itself puts `volt` on a, measured from b, through `ohm` (the output of a
 *    sensor module, measured from its ground pin).
 */
export type ElectricalElement =
    | { kind: "resistor"; a: number; b: number; ohm: number }
    | { kind: "diode"; a: number; b: number; forward: number; maxAmp: number }
    | { kind: "link"; a: number; b: number }
    | { kind: "source"; a: number; b: number; volt: number; ohm: number };

/** What the user does to a part while the circuit works and that is not saved: a button held down. */
export type PartInputs = Record<string, boolean | number>;

/** How a part looks while the circuit works. */
export interface PartLive {
    /** How bright it is, from 0 to 1. */
    light: number;
    /** How bright each of its elements is (the three colours of an RGB LED), in the order of `electrical()`. */
    lights: number[];
    /** The program's signal that the part acts on: the angle of a servo, the frequency of a buzzer; null for none. */
    signal: number | null;
    /** It got too much current and works no more. */
    broken: boolean;
    inputs: PartInputs;
}

export interface PartDescription {
    /** Its name in a circuit document. */
    type: string;
    /** Text id of its name for the user. */
    label: string;
    terminals: Terminal[];
    placement: Placement;
    properties: PartProperty[];
    /**
     * Its picture, as the inside of an SVG group, in pitches, in the part's own frame: the first
     * terminal is at (0, 0) and the second at (length, 0). Built from numbers and from the
     * values of its own properties only, which are checked before they get here. `live` is how
     * it looks while the circuit works (an LED that lights, a button held down); without it the
     * part is drawn at rest.
     */
    picture(properties: PartProperties, length: number, live?: PartLive): string;
    /**
     * Its electrical model, for these properties and with what the user does to it now. `supply`
     * is the voltage between the terminals of `this.supply`, for a part that has them: a module
     * without supply gives no output.
     */
    electrical(properties: PartProperties, inputs: PartInputs, supply?: number): ElectricalElement[];
    /** A module's supply: the terminals of its + and its −, and the voltage it needs at least. */
    supply?: { plus: number; minus: number; min: number };
    /**
     * The user can act on the part while the circuit works: hold a button down, touch a sensor.
     * It is the input `pressed`; `label` is the text id of the action.
     */
    hold?: { label: string };
    /**
     * The part acts on a signal of the program on one of its terminals: a servo turns to an
     * angle, a buzzer sounds at a frequency. A part without `supply` acts when current flows
     * through its first element.
     */
    signal?: { terminal: number; kind: "servo" | "tone" };
    /** A sonar: the terminals of its trigger and its echo, and the property with the distance in cm. */
    sonar?: { trig: number; echo: number; property: string };
    /** Its picture in the palette: the length to draw it at, and the box around it (SVG viewBox). */
    icon: { length: number; viewBox: string };
}

/** The properties a part has when the user did not set them. */
export function defaultProperties(description: PartDescription): PartProperties {
    const result: PartProperties = {};
    for (const property of description.properties) {
        result[property.name] = property.default;
    }
    return result;
}

/**
 * The properties of a part from a document: each one the description knows, with the value of
 * the document when that is a valid one, else the default. What the description does not know
 * is left out.
 */
export function validProperties(description: PartDescription, given: unknown): PartProperties {
    const result = defaultProperties(description);
    if (!given || typeof given !== "object" || Array.isArray(given)) {
        return result;
    }
    for (const property of description.properties) {
        const value = (given as Record<string, unknown>)[property.name];
        if (property.kind === "choice") {
            if (property.options.some((option) => option.value === value)) {
                result[property.name] = value as PropertyValue;
            }
        } else if (typeof value === "number" && Number.isFinite(value)) {
            const steps = Math.round((Math.min(property.max, Math.max(property.min, value)) - property.min) / property.step);
            result[property.name] = Math.min(property.max, property.min + steps * property.step);
        }
    }
    return result;
}

/** A metal leg from (x1, y1) to (x2, y2). */
export function leg(x1: number, y1: number, x2: number, y2: number): string {
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#9aa0a6" stroke-width="0.16" stroke-linecap="round"/>`;
}
