import type { ScenarioModule } from "../scenario.ts";
import GripperScenario from "./gripper_scenario.ts";

const gripperModule: ScenarioModule = {
    create: (logger, name) => new GripperScenario(logger, name),

    // What the gripper blocks call in the simulator (blockly/generators/javascript/gripper.js).
    functions: (scenario: GripperScenario) => ({
        /** True from the arm's "close" until its "open" (the Bluetooth commands of HalberdGripper). */
        gripperCloseAsked: () => scenario.armAsksClose(),
        /** The pressure sensor of the sensor module: 0 to 4095. */
        gripperPressure: () => scenario.pressure(),
        /** The distance sensor of the sensor module: millimetres. */
        gripperDistance: () => scenario.distance(),
    }),
};

export default gripperModule;
