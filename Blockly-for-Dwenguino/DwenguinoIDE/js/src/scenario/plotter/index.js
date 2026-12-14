import DwenguinoSimulationScenarioPlotter from "./dwenguino_simulation_scenario_plotter.js";
import PlotterConstants from "./plotter_constants.js";

// The drawing robot's motors and pen are on no pin of the board: the board keeps their values by name.
const STEPPER_KEYS = ["stepper0", "stepper1"];
const PEN_POSITION_KEYS = ["penX", "penY"];

/** The lengths of the two wires, in motor steps, for a place of the pen. */
function coordinatesToSteps(coords) {
    const stepLength = 2 * Math.PI * PlotterConstants.motorRadius / PlotterConstants.nrOfSteps;
    const l1 = Math.sqrt(coords[0] ** 2 + coords[1] ** 2);
    const l2 = Math.sqrt(coords[1] ** 2 + (PlotterConstants.motorDistance - coords[0]) ** 2);
    return [l1 / stepLength, l2 / stepLength];
}

/**
 * The functions of the drawing robot's blocks, as they were in the simulator's sandbox before
 * A12.4. The scenario cannot be chosen, so nothing calls them; they go with it in A12.6.
 * @type {import("../scenario.ts").ScenarioModule}
 */
export default {
    create: (logger, name) => {
        const scenario = new DwenguinoSimulationScenarioPlotter(logger);
        scenario.name = name;
        return scenario;
    },

    functions: (scenario, board) => {
        const stepMotorsTo = (increments) => {
            const position = PEN_POSITION_KEYS.map((key, i) => board.getScenarioValue(key) + increments[i]);
            coordinatesToSteps(position).forEach((steps, i) => board.setScenarioValue(STEPPER_KEYS[i], steps));
        };
        const moveInSteps = (stepsLeft, xIncrement, yIncrement) => {
            if (stepsLeft > 0) {
                stepMotorsTo([xIncrement, yIncrement]);
                scenario.updateScenario(board);
                setTimeout(() => moveInSteps(stepsLeft - 1, xIncrement, yIncrement), 30);
            }
        };
        return {
            /**
             * @param {number} channel - the motor: the block names them 33 and 34
             * @param {number} direction - positive: a step to the right, negative: to the left
             */
            stepperMotorStep(channel, direction) {
                const key = STEPPER_KEYS[Number(channel) - 33];
                if (key) {
                    board.setScenarioValue(key, board.getScenarioValue(key) + (direction > 0 ? 1 : -1));
                }
            },
            stepMotorsTo,
            drawRobotLine(x, y, screenCoord) {
                if (screenCoord) { // the coordinates are taken from the screen
                    x += 20;
                    y += 40;
                }
                const start = PEN_POSITION_KEYS.map((key) => board.getScenarioValue(key));
                const angle = Math.atan((y - start[1]) / (x - start[0]));
                const length = Math.sqrt((start[0] - x) ** 2 + (start[1] - y) ** 2);
                moveInSteps(length, Math.cos(angle), Math.sin(angle));
            },
            drawRobotLowerStylus() {
                board.setScenarioValue("stylus", 0);
            },
            drawRobotLiftStylus() {
                board.setScenarioValue("stylus", 90);
            },
            changeColor(color) {
                board.setScenarioValue("color", color);
            },
        };
    },
};
