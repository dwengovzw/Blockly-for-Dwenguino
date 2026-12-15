import RidingRobotScenario from "./riding_robot_scenario.ts";

/** The riding robot in the open field. @type {import("../scenario.ts").ScenarioModule} */
export default {
    create: (logger, name) => new RidingRobotScenario(logger, name, false),
};
