import type { ScenarioManifest } from "../scenario.ts";
import { SCENARIO } from "../../../../../../shared/types/saved_state.types";

/** The riding robot in an open field: it drives on the board's two motors. */
export const moving: ScenarioManifest = {
    name: SCENARIO.moving,
    label: "simulator.scenario_moving",
    icon: "scenario_moving.png",
    toolbox: "board.xml",
    needs: ["motors"],
    functions: [],
    load: () => import(/* webpackChunkName: "scenario-moving" */ "./moving.js"),
};

/** The riding robot between walls, with a sonar that measures the distance to the wall. */
export const wall: ScenarioManifest = {
    name: SCENARIO.wall,
    label: "simulator.scenario_wall",
    icon: "scenario_wall.png",
    toolbox: "board.xml",
    needs: ["motors"],
    functions: [],
    load: () => import(/* webpackChunkName: "scenario-wall" */ "./wall.js"),
};
