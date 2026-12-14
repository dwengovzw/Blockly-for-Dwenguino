import type { ScenarioManifest } from "../scenario.ts";
import { SCENARIO } from "../../../../../../shared/types/saved_state.types";
import boardModule from "./index.ts";

/**
 * The plain board: only the picture of the selected board. It fits every board, a new project
 * starts with it, and the simulator shows it when another scenario cannot be shown. It is
 * therefore not loaded when it is chosen but part of the page.
 */
const board: ScenarioManifest = {
    name: SCENARIO.board,
    label: "simulator.scenario_board",
    icon: "scenario_board.svg",
    // The blocks of the board. The riding robot and the spirograph have the same ones, each in a
    // file of its own; the doubles go in A12.6.
    toolbox: "moving.xml",
    needs: [],
    functions: [],
    load: () => Promise.resolve({ default: boardModule }),
};

export default board;
