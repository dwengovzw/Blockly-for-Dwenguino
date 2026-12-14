import DwenguinoSimulationScenarioSpyrograph from "./dwenguino_simulation_scenario_spyrograph.js";

/** @type {import("../scenario.ts").ScenarioModule} */
export default {
    create: (logger, name) => new DwenguinoSimulationScenarioSpyrograph(logger, name),
};
