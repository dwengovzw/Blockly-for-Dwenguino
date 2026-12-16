import SimulationControlsController from "./simulation_controls_controller.js";
import { ScenarioStore } from "./scenario_store.ts";
import { DEFAULT_SCENARIO } from "./scenario_registry.ts";
import { SCENARIO } from "../../../../../shared/types/saved_state.types"

/** The names scenarios are saved under; the scenarios themselves are in scenario_registry.ts. */
export const ScenarioNames = {
    BOARD: SCENARIO.board,
    SPYROGRAPH: SCENARIO.spyrograph,
    RIDINGROBOT: SCENARIO.moving,
    RIDINGROBOTWITHWALL: SCENARIO.wall,
    SOCIALROBOT: SCENARIO.socialrobot,
    PLOTTER: "plotter",
    CONVEYOR: SCENARIO.conveyor,
    GRIPPER: SCENARIO.gripper,
    /** The scenario of a new project. */
    DEFAULT: DEFAULT_SCENARIO,
}

/**
 * The simulator, as the IDE page uses it: which scenario the project is at, the selected board,
 * and what the project keeps of the scenarios (their settings and documents).
 *
 * A scenario is loaded when it is chosen (scenario_store.ts), so the scenario the project is at
 * (getScenarioName) can be another one than the one that is shown (getCurrentScenario) for a
 * moment, and there is none shown while the page opens.
 */
class DwenguinoSimulation {
    logger = null;
    workspace = null;
    scenarios = null;

    constructor(logger, workspace) {
        this.logger = logger;
        this.workspace = workspace;
        this.scenarios = new ScenarioStore(logger);
        this.simControlsController = new SimulationControlsController(this.logger, this.workspace, this.scenarios);
    }

    open() {
        // Do nothing for now, once crated always created
    }
    stop() {
        this.simControlsController.handleSimulationStop();
    }

    /** @returns the scenario that is shown; null while the first one is being loaded */
    getCurrentScenario(){
        return this.simControlsController.getCurrentScenario();
    }

    /** @returns {string} the name of the scenario the project is at */
    getScenarioName(){
        return this.simControlsController.getScenarioName();
    }

    /**
     * The project goes to the scenario with this name; see SimulationControlsController.
     * @returns {Promise<void>} resolves when the scenario is shown, or could not be
     */
    setCurrentScenario(scenarioName){
        return this.simControlsController.setCurrentScenario(scenarioName);
    }

    /** @returns {Promise<void>} resolves when the scenario that was asked for last is shown, or could not be */
    whenScenarioShown(){
        return this.simControlsController.whenScenarioShown();
    }

    /** The listener is called with a scenario when it is shown. */
    addScenarioShownListener(listener){
        this.simControlsController.addScenarioShownListener(listener);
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
        return this.scenarios.getSettings();
    }

    /** Gives every scenario the settings of a project that is opened; see getScenarioSettings. */
    applyScenarioSettings(all){
        this.scenarios.applySettings(all);
    }

    /** What the user built in the scenarios (A12.4), per scenario name: see scenario_document.ts. */
    getScenarioDocuments(){
        return this.scenarios.getDocuments();
    }

    /** Gives every scenario the document of a project that is opened. */
    applyScenarioDocuments(all){
        this.scenarios.applyDocuments(all);
    }

    /**
     * What a starter project fixes in the simulator (A15.6): what is built in the scenarios
     * (`circuit`), and the choice of the scenario (`scenario`).
     */
    setFixed({ circuit, scenario, hidden = [] }){
        this.scenarios.setFixed(circuit);
        this.scenarios.setHidden(hidden);
        this.simControlsController.setScenarioFixed(scenario);
    }

    /** What the shown scenario offers to build with (A15.7): [{name, label}]; none for most. */
    getPalette(){
        const scenario = this.getCurrentScenario();
        return scenario && scenario.getPalette ? scenario.getPalette() : [];
    }

    /** The listener is called when the project changes in the simulator: another scenario, a setting, a design. */
    addStateHasChangedListener(listener){
        this.simControlsController.addStateHasChangedListener(listener);
        this.scenarios.addStateHasChangedListener(listener);
    }
}

export default DwenguinoSimulation;
