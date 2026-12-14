import SimulationControlsController from "./simulation_controls_controller.js";
import DwenguinoSimulationScenarioSocialRobot from "../scenario/socialrobot/dwenguino_simulation_scenario_social_robot.js";
import DwenguinoSimulationScenarioRidingRobot from "../scenario/ridingrobot/dwenguino_simulation_scenario_riding_robot.js";
import DwenguinoSimulationScenarioRidingRobotWithWall from "../scenario/ridingrobot/dwenguino_simulation_scenario_riding_robot_with_wall.js";
import DwenguinoSimulationScenarioSpyrograph from "../scenario/spyrograph/dwenguino_simulation_scenario_spyrograph.js"
import DwenguinoSimulationScenarioPlotter from "../scenario/plotter/dwenguino_simulation_scenario_plotter.js";
import DwenguinoSimulationScenarioConveyor from "../scenario/conveyor/dwenguino_simulation_scenario_conveyor.js";
import DwenguinoSimulationScenarioGripper from "../scenario/gripper/dwenguino_simulation_scenario_gripper.js";
import { SCENARIO } from "../../../../../shared/types/saved_state.types"

const FEATURE_FLAGS = {
    ENABLE_GRIPPER_SCENARIO: false,
};

const getFeatureFlags = () => {
    const globalScope = typeof globalThis !== "undefined" ? globalThis : window;
    const runtimeFlags = globalScope && globalScope.__DWENGUINO_FEATURE_FLAGS__ ? globalScope.__DWENGUINO_FEATURE_FLAGS__ : {};
    return { ...FEATURE_FLAGS, ...runtimeFlags };
};

const isFeatureEnabled = (featureName) => Boolean(getFeatureFlags()[featureName]);

export const ScenarioNames = {
    SPYROGRAPH: SCENARIO.spyrograph,
    RIDINGROBOT: SCENARIO.moving,
    RIDINGROBOTWITHWALL: SCENARIO.wall,
    SOCIALROBOT: SCENARIO.socialrobot,
    PLOTTER: "plotter",
    CONVEYOR: SCENARIO.conveyor,
    GRIPPER: SCENARIO.gripper,
}

class DwenguinoSimulation {
    logger = null;
    workspace = null;
    scenarios = null;

    constructor(logger, workspace) {
        const scenarioDefinitions = {
            "spyrograph": new DwenguinoSimulationScenarioSpyrograph(logger, "spyrograph"),
            "moving": new DwenguinoSimulationScenarioRidingRobot(logger, "moving"),
            "wall": new DwenguinoSimulationScenarioRidingRobotWithWall(logger, "wall"),
            "socialrobot": new DwenguinoSimulationScenarioSocialRobot(logger, "socialrobot"),
            "conveyor": new DwenguinoSimulationScenarioConveyor(logger, "conveyor"),
        };

        if (isFeatureEnabled("ENABLE_GRIPPER_SCENARIO")) {
            scenarioDefinitions["gripper"] = new DwenguinoSimulationScenarioGripper(logger, "gripper");
        }

        this.scenarios = scenarioDefinitions;
        this.logger = logger;
        this.workspace = workspace;
        this.simControlsController = new SimulationControlsController(this.logger, this.workspace, this.scenarios);
    }

    open() {
        // Do nothing for now, once crated always created
    }
    stop() {
        this.simControlsController.handleSimulationStop();
    }

    getCurrentScenario(){
        return this.simControlsController.getCurrentScenario();
    }

    setCurrentScenario(scenarioName){
        this.simControlsController.setCurrentScenario(scenarioName);
    }

    /** The simulator simulates the board that is selected in the IDE. */
    setBoard(boardKey){
        this.simControlsController.setBoard(boardKey);
    }

    /**
     * The settings of every scenario that belong to the project (A11.5), per scenario name. A
     * scenario without settings is left out.
     */
    getScenarioSettings(){
        const all = {};
        for (let key of Object.keys(this.scenarios)){
            const settings = this.scenarios[key].getSettings();
            if (settings && Object.keys(settings).length > 0){
                all[key] = settings;
            }
        }
        return all;
    }

    /** Gives every scenario the settings of a project that is opened; see getScenarioSettings. */
    applyScenarioSettings(all){
        if (!all || typeof all !== "object"){
            return;
        }
        for (let key of Object.keys(this.scenarios)){
            const settings = Object.prototype.hasOwnProperty.call(all, key) ? all[key] : null;
            if (settings && typeof settings === "object"){
                try {
                    this.scenarios[key].applySettings(settings);
                } catch (e) {
                    console.error(`Could not apply the settings of scenario ${key}`, e);
                }
            }
        }
    }

    addStateHasChangedListener(listener){
        this.simControlsController.addStateHasChangedListener(listener);
        // For of loop here breaks webpack
        for (let key of Object.keys(this.scenarios)){
            this.scenarios[key].addStateHasChangedListener(listener);
        }
    }
}

export default DwenguinoSimulation;
