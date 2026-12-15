import type { ScenarioManifest } from "../scenario.ts";
import { SCENARIO } from "../../../../../../shared/types/saved_state.types";

/**
 * The breadboard of the Dwengo expansion shield (REFACTORING_PLAN.md A12.7). It fits the boards
 * with the expansion connector. Hidden until a program can light an LED on it (A12.9): a site
 * shows it with EXTRA_SCENARIOS=breadboard.
 */
const breadboard: ScenarioManifest = {
    name: SCENARIO.breadboard,
    label: "simulator.scenario_breadboard",
    icon: "scenario_breadboard.svg",
    toolbox: "board.xml",
    needs: ["expansion"],
    functions: [],
    // DOCUMENT_VERSION of circuit.ts, written out: the manifest is part of the page, the circuit's code is not.
    documentVersion: 1,
    hidden: true,
    load: () => import(/* webpackChunkName: "scenario-breadboard" */ "./index.ts"),
};

export default breadboard;
