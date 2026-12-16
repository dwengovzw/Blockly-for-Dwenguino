/**
 * The parts of the breadboard (REFACTORING_PLAN.md A12.7), in the order of the palette. A new
 * part is a file in this folder and a place in a group here.
 */
import type { PartDescription } from "./part";
import resistor from "./resistor";
import led from "./led";
import button from "./button";
import potentiometer from "./potentiometer";
import lightSensor from "./light_sensor";
import rgbLed from "./rgb_led";
import buzzer from "./buzzer";
import servo from "./servo";
import sonar from "./sonar";
import soundSensor from "./sound_sensor";
import touchSensor from "./touch_sensor";
import pirSensor from "./pir_sensor";

/** The groups of the palette, in its order; the editor has the name of each group for the user. */
export const PART_GROUPS: readonly { name: "basics" | "light" | "sensors" | "movement"; parts: readonly PartDescription[] }[] = [
    { name: "basics", parts: [resistor, button, potentiometer] },
    { name: "light", parts: [led, rgbLed, buzzer] },
    { name: "sensors", parts: [lightSensor, soundSensor, touchSensor, pirSensor, sonar] },
    { name: "movement", parts: [servo] },
];

export const PARTS: readonly PartDescription[] = PART_GROUPS.flatMap((group) => group.parts);

/** The description of a part type; null for a name that is no part. */
export function partDescription(type: unknown): PartDescription | null {
    return PARTS.find((part) => part.type === type) ?? null;
}
