import type { ScenarioModule } from "../scenario.ts";
import GripperScenario from "./gripper_scenario.ts";

const gripperModule: ScenarioModule = {
    create: (logger, name) => new GripperScenario(logger, name),
};

export default gripperModule;
