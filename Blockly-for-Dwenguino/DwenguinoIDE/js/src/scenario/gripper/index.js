import DwenguinoSimulationScenarioGripper from "./dwenguino_simulation_scenario_gripper.js";

/** @type {import("../scenario.ts").ScenarioModule} */
export default {
    create: (logger, name) => new DwenguinoSimulationScenarioGripper(logger, name),
};
