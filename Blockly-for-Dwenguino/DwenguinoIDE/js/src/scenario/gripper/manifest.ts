import type { ScenarioManifest } from "../scenario.ts";
import { SCENARIO } from "../../../../../../shared/types/saved_state.types";

/**
 * The gripper: a prototype, not offered unless the page sets the flag ENABLE_GRIPPER_SCENARIO
 * (window.__DWENGUINO_FEATURE_FLAGS__). It becomes the Halberd gripper in A12.11.
 */
const gripper: ScenarioManifest = {
    name: SCENARIO.gripper,
    label: "simulator.scenario_gripper",
    icon: "scenario_gripper.png",
    toolbox: "gripper.xml",
    needs: [],
    functions: [],
    offered: () => {
        const flags = (globalThis as any).__DWENGUINO_FEATURE_FLAGS__;
        return Boolean(flags && flags.ENABLE_GRIPPER_SCENARIO);
    },
    load: () => import(/* webpackChunkName: "scenario-gripper" */ "./index.js"),
};

export default gripper;
