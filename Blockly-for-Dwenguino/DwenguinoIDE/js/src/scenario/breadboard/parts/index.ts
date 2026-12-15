/**
 * The parts of the breadboard (REFACTORING_PLAN.md A12.7), in the order of the palette. A new
 * part is a file in this folder and a line here.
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

export const PARTS: readonly PartDescription[] = [
    resistor, led, button, potentiometer, lightSensor, rgbLed, buzzer, servo, sonar, soundSensor, touchSensor, pirSensor,
];

/** The description of a part type; null for a name that is no part. */
export function partDescription(type: unknown): PartDescription | null {
    return PARTS.find((part) => part.type === type) ?? null;
}
