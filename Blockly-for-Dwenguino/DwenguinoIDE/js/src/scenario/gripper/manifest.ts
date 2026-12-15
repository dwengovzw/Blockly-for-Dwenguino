import type { ScenarioManifest } from "../scenario.ts";
import { SCENARIO } from "../../../../../../shared/types/saved_state.types";

/** The gripper: a prototype, hidden. It becomes the Halberd gripper in A12.11. */
const gripper: ScenarioManifest = {
    name: SCENARIO.gripper,
    label: "simulator.scenario_gripper",
    icon: "scenario_gripper.png",
    toolbox: "gripper.xml",
    needs: [],
    functions: [],
    hidden: true,
    load: () => import(/* webpackChunkName: "scenario-gripper" */ "./index.js"),
};

export default gripper;
