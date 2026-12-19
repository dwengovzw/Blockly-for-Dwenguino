import type { ScenarioManifest } from "../scenario.ts";
import { SCENARIO } from "../../../../../../shared/types/saved_state.types";

/** The gripper of the Grip->IT kit (A17). */
const gripper: ScenarioManifest = {
    name: SCENARIO.gripper,
    label: "simulator.scenario_gripper",
    icon: "scenario_gripper.png",
    toolbox: "gripper.xml",
    needs: [],
    functions: ["gripperCloseAsked", "gripperPressure", "gripperDistance"],
    load: () => import(/* webpackChunkName: "scenario-gripper" */ "./index.ts"),
};

export default gripper;
