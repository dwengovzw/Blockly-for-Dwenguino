import type { ScenarioManifest } from "../scenario.ts";
import { SCENARIO } from "../../../../../../shared/types/saved_state.types";

/**
 * The conveyor belt with colour sensors and a LED strip. Hidden since A12.6, to be updated: its
 * eight blocks are only in its own toolbox, so they are hidden with it. A program that uses them
 * still opens, runs (the blocks do nothing, and the user is told) and compiles.
 */
const conveyor: ScenarioManifest = {
    name: SCENARIO.conveyor,
    label: "simulator.scenario_conveyor",
    icon: "scenario_conveyor.png",
    toolbox: "conveyor.xml",
    needs: ["motors"],
    functions: ["ledStrip", "rgbColorSensor", "areColorsSimilar"],
    hidden: true,
    load: () => import(/* webpackChunkName: "scenario-conveyor" */ "./index.js"),
};

export default conveyor;
