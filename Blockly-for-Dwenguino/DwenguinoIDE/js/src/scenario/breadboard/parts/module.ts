/**
 * What the modules of the breadboard share (REFACTORING_PLAN.md A12.9b): a small board with
 * its pins in a row, drawn above them, and for a sensor an output that is high while the user
 * acts on it.
 */
import { leg, type ElectricalElement, type PartInputs } from "./part";

/** The voltage a module needs between its + and its − to work, in volt. */
export const MODULE_MIN_VOLT = 3;
/** The resistance inside the output of a module, in ohm. */
export const OUTPUT_OHM = 100;

/** The places of `count` pins in a row, one pitch apart. */
export function pinRow(count: number): [number, number][] {
    return Array.from({ length: count }, (_, index): [number, number] => [index, 0]);
}

/**
 * A board above its pins: the legs, the board, and under each pin what is printed there.
 * @param prints one short print per pin: "+", "−", "S"
 * @param height how far the board reaches above the pins, in pitches
 * @param inside the picture on the board; the board spans x from -0.5 to prints.length - 0.5 and y from -height to -0.25
 */
export function moduleBoard(prints: string[], height: number, fill: string, edge: string, inside: string): string {
    const width = prints.length;
    return prints.map((_, index) => leg(index, 0, index, -0.3)).join("")
        + `<rect x="-0.5" y="${-height}" width="${width}" height="${height - 0.25}" rx="0.15" fill="${fill}" stroke="${edge}" stroke-width="0.05"/>`
        + inside
        + prints.map((print, index) => `<text x="${index}" y="-0.42" font-size="0.42" font-weight="700" text-anchor="middle" fill="#ffffff">${print}</text>`).join("");
}

/**
 * The electrical model of a sensor with the pins −, + and OUT (0, 1, 2): it takes a little
 * current, and with its supply its output is high while the user acts on it, else low.
 */
export function sensorElectrical(inputs: PartInputs, supply: number | undefined, supplyOhm = 5000): ElectricalElement[] {
    const elements: ElectricalElement[] = [{ kind: "resistor", a: 1, b: 0, ohm: supplyOhm }];
    if ((supply ?? 0) >= MODULE_MIN_VOLT) {
        elements.push({ kind: "source", a: 2, b: 0, volt: inputs.pressed ? (supply as number) : 0, ohm: OUTPUT_OHM });
    }
    return elements;
}

/** A ring around something the user acts on, while they do. */
export function activeRing(cx: number, cy: number, r: number, active: boolean): string {
    return active ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#ffd54a" stroke-width="0.14"/>` : "";
}
