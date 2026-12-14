import DwenguinoSimulationScenarioSocialRobot from "./dwenguino_simulation_scenario_social_robot.js";
import { DisplayDataTypesEnum, SocialRobotLedMatrix } from "./components/ledmatrix.js";

/** The pin the LED matrix listens on; what a program shows on it is data for the matrix part. */
const MATRIX_PIN = "MATRIX_1_D";

/** @type {import("../scenario.ts").ScenarioModule} */
export default {
    create: (logger, name) => new DwenguinoSimulationScenarioSocialRobot(logger, name),

    /** The blocks of the LED matrix. */
    functions: (scenario, board) => ({
        /** Shows a pattern on one segment of the matrix: data is [segment, rows]. */
        ledmatrixDisplaySegment(data) {
            board.output(MATRIX_PIN, "data", { dataType: DisplayDataTypesEnum.SEGMENT, data: data });
        },
        clearLedmatrixDisplaySegment(segment) {
            board.output(MATRIX_PIN, "data", {
                dataType: DisplayDataTypesEnum.SEGMENT,
                data: [segment, SocialRobotLedMatrix.getEmptyLedMatrix()[0]],
            });
        },
        clearLedmatrixDisplay() {
            board.output(MATRIX_PIN, "data", {
                dataType: DisplayDataTypesEnum.DISPLAY,
                data: SocialRobotLedMatrix.getEmptyLedMatrix(),
            });
        },
    }),
};
