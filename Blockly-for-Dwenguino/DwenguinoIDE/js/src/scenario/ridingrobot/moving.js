import DwenguinoSimulationScenarioRidingRobot from "./dwenguino_simulation_scenario_riding_robot.js";

/** @type {import("../scenario.ts").ScenarioModule} */
export default {
    create: (logger, name) => new DwenguinoSimulationScenarioRidingRobot(logger, name),
};
