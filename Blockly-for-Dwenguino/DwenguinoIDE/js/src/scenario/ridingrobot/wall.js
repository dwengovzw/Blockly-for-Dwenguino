import DwenguinoSimulationScenarioRidingRobotWithWall from "./dwenguino_simulation_scenario_riding_robot_with_wall.js";

/** @type {import("../scenario.ts").ScenarioModule} */
export default {
    create: (logger, name) => new DwenguinoSimulationScenarioRidingRobotWithWall(logger, name),
};
