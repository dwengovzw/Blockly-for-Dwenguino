/**
 * The parts of the breadboard (REFACTORING_PLAN.md A12.7), in the order of the palette. A new
 * part is a file in this folder and a line here.
 */
import type { PartDescription } from "./part";
import resistor from "./resistor";
import led from "./led";
import button from "./button";
import potentiometer from "./potentiometer";

export const PARTS: readonly PartDescription[] = [resistor, led, button, potentiometer];

/** The description of a part type; null for a name that is no part. */
export function partDescription(type: unknown): PartDescription | null {
    return PARTS.find((part) => part.type === type) ?? null;
}
