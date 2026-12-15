import type { ScenarioManifest } from "../scenario.ts";

/**
 * The drawing robot (plotter). Hidden, to be updated (A12.6); its blocks are only in its own
 * toolbox. A program with its blocks still runs: they do nothing, and the user is told.
 */
const plotter: ScenarioManifest = {
    name: "plotter",
    label: "simulator.scenario_plotter",
    icon: "scenario_plotter.png",
    toolbox: "plotter.xml",
    needs: [],
    functions: ["stepperMotorStep", "stepMotorsTo", "drawRobotLine", "drawRobotLowerStylus", "drawRobotLiftStylus", "changeColor"],
    hidden: true,
    load: () => import(/* webpackChunkName: "scenario-plotter" */ "./index.js"),
};

export default plotter;
