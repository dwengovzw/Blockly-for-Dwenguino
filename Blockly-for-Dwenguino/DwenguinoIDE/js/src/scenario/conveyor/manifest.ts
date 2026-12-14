import type { ScenarioManifest } from "../scenario.ts";
import { SCENARIO } from "../../../../../../shared/types/saved_state.types";

/** The conveyor belt with colour sensors and a LED strip. It goes in A12.6. */
const conveyor: ScenarioManifest = {
    name: SCENARIO.conveyor,
    label: "simulator.scenario_conveyor",
    icon: "scenario_conveyor.png",
    toolbox: "conveyor.xml",
    needs: ["motors"],
    functions: ["ledStrip", "rgbColorSensor", "areColorsSimilar"],
    load: () => import(/* webpackChunkName: "scenario-conveyor" */ "./index.js"),
};

export default conveyor;
