import type { ScenarioManifest } from "../scenario.ts";
import { SCENARIO } from "../../../../../../shared/types/saved_state.types";

/**
 * The social robot: the user builds a robot of parts on the pins of the board. Its design is
 * older than the scenario document and is kept in the project's socialRobotXml until A12.10.
 */
const socialrobot: ScenarioManifest = {
    name: SCENARIO.socialrobot,
    label: "simulator.scenario_socialrobot",
    icon: "scenario_socialrobot.png",
    toolbox: "socialrobot.xml",
    needs: [],
    functions: ["ledmatrixDisplaySegment", "clearLedmatrixDisplaySegment", "clearLedmatrixDisplay"],
    load: () => import(/* webpackChunkName: "scenario-socialrobot" */ "./index.js"),
};

export default socialrobot;
