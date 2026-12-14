import type { ScenarioManifest } from "../scenario.ts";
import { SCENARIO } from "../../../../../../shared/types/saved_state.types";

/** The spirograph: two arms on the board's two motors draw a figure. */
const spyrograph: ScenarioManifest = {
    name: SCENARIO.spyrograph,
    label: "simulator.scenario_spyrograph",
    icon: "scenario_spyrograph.png",
    toolbox: "spyrograph.xml",
    needs: ["motors"],
    functions: [],
    load: () => import(/* webpackChunkName: "scenario-spyrograph" */ "./index.js"),
};

export default spyrograph;
