import DwenguinoSimulationScenarioConveyor from "./dwenguino_simulation_scenario_conveyor.js";

/** A colour as one number, as the conveyor blocks use it: red + 256 × green + 65536 × blue. */
function rgbOf(color) {
    const b = Math.trunc(color / 65536);
    const g = Math.trunc((color - b * 65536) / 256);
    const r = Math.trunc(color - b * 65536 - g * 256);
    return [r, g, b];
}

/** @type {import("../scenario.ts").ScenarioModule} */
export default {
    create: (logger, name) => new DwenguinoSimulationScenarioConveyor(logger, name),

    functions: (scenario, board) => ({
        /**
         * Sets the colours of the five LEDs of the LED strip.
         * @param {Array<number>} colors - a colour per LED; 0 or less turns the LED off
         */
        ledStrip(colors) {
            for (let i = 0; i < colors.length && i < scenario.state.leds.length; i++) {
                const led = scenario.state.leds[i];
                led.on = colors[i] > 0;
                if (led.on) {
                    [led.r, led.g, led.b] = rgbOf(colors[i]);
                }
            }
        },

        /** The colour the colour sensor on this pin sees, as one number. */
        rgbColorSensor(pin) {
            const color = scenario.getColorSensorOnPin(pin);
            return color[0] + 256 * color[1] + 65536 * color[2];
        },

        /**
         * True when two colours are alike: red, green and blue each differ by at most diff.
         * @param {number} colA
         * @param {number} colB
         * @param {number} diff
         */
        areColorsSimilar(colA, colB, diff) {
            const a = rgbOf(colA);
            const b = rgbOf(colB);
            return a.every((value, i) => Math.abs(value - b[i]) <= diff);
        },
    }),
};
