import type { ScenarioManifest } from "../scenario.ts";
import { SCENARIO } from "../../../../../../shared/types/saved_state.types";

/** The gripper of the Grip->IT kit (A17): hidden until its pick-and-place task is there. */
const gripper: ScenarioManifest = {
    name: SCENARIO.gripper,
    label: "simulator.scenario_gripper",
    icon: "scenario_gripper.png",
    toolbox: "gripper.xml",
    needs: [],
    functions: [],
    hidden: true,
    load: () => import(/* webpackChunkName: "scenario-gripper" */ "./index.ts"),
};

export default gripper;
