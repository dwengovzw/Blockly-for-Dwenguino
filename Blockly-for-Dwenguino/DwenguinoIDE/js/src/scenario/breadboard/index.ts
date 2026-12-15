import type { ScenarioModule } from "../scenario.ts";
import BreadboardScenario from "./breadboard_scenario.ts";

const breadboardModule: ScenarioModule = {
    create: (logger, name) => new BreadboardScenario(logger, name),
};

export default breadboardModule;
