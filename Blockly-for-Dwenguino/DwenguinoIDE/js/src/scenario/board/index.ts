import type { ScenarioModule } from "../scenario.ts";
import BoardScenario from "./board_scenario.ts";

const boardModule: ScenarioModule = {
    create: (logger, name) => new BoardScenario(logger, name),
};

export default boardModule;
