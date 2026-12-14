import type { ScenarioManifest } from "../scenario.ts";

/**
 * The drawing robot (plotter). It cannot be chosen and goes in A12.6; its blocks are in no
 * toolbox. It is listed so that a program with its blocks still runs: they do nothing, and the
 * user is told.
 */
const plotter: ScenarioManifest = {
    name: "plotter",
    label: "simulator.scenario_plotter",
    icon: "scenario_plotter.png",
    toolbox: "plotter.xml",
    needs: [],
    functions: ["stepperMotorStep", "stepMotorsTo", "drawRobotLine", "drawRobotLowerStylus", "drawRobotLiftStylus", "changeColor"],
    offered: () => false,
    load: () => import(/* webpackChunkName: "scenario-plotter" */ "./index.js"),
};

export default plotter;
