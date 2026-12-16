import SimulationRunner from "./simulation_runner.ts"
import { ProgramSyntaxError, PROGRAM_ERRORS } from "./program_runner.ts"
import { EVENT_NAMES } from "../logging/event_names.js"
import DwenguinoBlockly from "../dwenguino_blockly.js"
import BoardState from "./board_state.ts"
import { DEFAULT_SCENARIO, chooseScenario, findScenario, missingParts, offeredScenarios } from "./scenario_registry.ts"
import { BOARDS } from "../../../../../shared/types/boards"

/** The errors of the board a program can cause, and the text that explains each to the user. */
const PROGRAM_ERROR_TEXTS = [
    [BoardState.errors.motorNumber, 'simulator.errorMotorNumber'],
    [PROGRAM_ERRORS.tooDeep, 'simulator.errorTooDeep'],
];

/** The word for each use of a pin, in a note about a pin that is used for two things. */
const USE_TEXTS = {
    output: 'simulator.useOutput',
    input: 'simulator.useInput',
    servo: 'simulator.useServo',
    tone: 'simulator.useTone',
    sonar: 'simulator.useSonar',
};

/** Why a scenario does not fit a board, per part it needs: a text with the scenario (%1) and the board (%2). */
const NEEDS_TEXTS = {
    motors: 'simulator.scenarioNeedsMotors',
};

/** Fills in the %1, %2, ... of a text. */
function fill(text, ...values) {
    return text.replace(/%(\d)/g, (match, n) => (values[n - 1] === undefined ? match : String(values[n - 1])));
}

/** The speeds of the speed control, with the text of each (see program_runner.ts). */
const PACES = [
    ["realtime", 'simulator.speedRealTime'],
    ["blocks10", 'simulator.speedBlocks10'],
    ["blocks2", 'simulator.speedBlocks2'],
];

/** The events of the workspace that change the program. A click, a scroll or a zoom does not. */
const PROGRAM_CHANGES = ["create", "delete", "change", "move", "var_create", "var_delete", "var_rename", "finished_loading"];

class SimulationControlsController {
    simulationRunner = null;
    /**
     * The name of the scenario the user sees chosen. It is shown as soon as its code is loaded;
     * until then, and when that fails, another one is shown.
     */
    scenarioView = DEFAULT_SCENARIO;
    /**
     * The name of the scenario the project is at. That is the one the user sees chosen, except
     * for a project made with a scenario that is hidden on this site (A12.6): the plain board is
     * shown, and the project keeps its scenario until the user chooses another one.
     */
    projectScenario = DEFAULT_SCENARIO;
    /** The loaded scenarios and what the project keeps of each (scenario_store.ts). */
    scenarios = null;
    /** Counts the requests to show a scenario: only the last one is shown. */
    scenarioTicket = 0;
    /** Resolves when the scenario that was asked for last is shown, or could not be. */
    scenarioShown = Promise.resolve();
    scenarioShownListeners = [];

    /** The controls bar: <dwengo-sim-controls> (dashboards/js/src/components/ide/sim_controls.ts). */
    controls = null;
    /** What the bar shows: the state of the run in its buttons, the texts under it. */
    shownRunState = "stopped";
    pace = PACES[0][0];
    message = "";
    note = "";
    boardNotes = [];

    logger = null;

    stateChangedListeners = [];

    constructor(logger, workspace, scenarios) {
        this.logger = logger;
        this.scenarios = scenarios;

        // Create a new runner for the environment
        this.simulationRunner = new SimulationRunner(this.logger, workspace);
        this.simulationRunner.onRunEnded = (error) => this.handleRunEnded(error);
        this.simulationRunner.onSlowMotion = (slow) => this.showNote(slow ? DwengoUI.t('simulator.slowMotion') : "");
        this.simulationRunner.onNotes = (notes) => this.showBoardNotes(notes);
        // The run is of the program as it was at Start: when the program changes, the run stops.
        if (workspace && workspace.addChangeListener) {
            workspace.addChangeListener((event) => this.handleWorkspaceChange(event));
        }
        
        // Init the ui controls for the debugger and simulator
        // Has to be done before the simlationRunner is initialized
        this.initSimulationControlsUI();

        // The page that made the simulator names the scenario of its project. Without that, the
        // default one is shown.
        setTimeout(() => {
            if (this.scenarioTicket === 0) {
                this.setCurrentScenario(DEFAULT_SCENARIO);
            }
        }, 0);
    }

    addStateHasChangedListener(listener){
        this.stateChangedListeners.push(listener);
    }

    fireStateChangedEvent(){
        for (let listener of this.stateChangedListeners){
            listener();
        }
    }

    /** @returns the scenario that is shown; null while the first one is being loaded */
    getCurrentScenario(){
        return this.simulationRunner.getCurrentScenario();
    }

    /** @returns {string} the name of the scenario the project is at */
    getScenarioName(){
        return this.projectScenario;
    }

    /** The listener is called with a scenario when it is shown. */
    addScenarioShownListener(listener){
        this.scenarioShownListeners.push(listener);
    }

    /** @returns {Promise<void>} resolves when the scenario that was asked for last is shown, or could not be */
    whenScenarioShown(){
        return this.scenarioShown;
    }

    /**
     * Another board is selected in the IDE: the simulator simulates that board. A run stops,
     * because it was a run on the other board.
     * @param {string} boardKey
     */
    setBoard(boardKey){
        const runner = this.simulationRunner;
        if (boardKey === runner.board.boardKey) {
            return;
        }
        if (runner.getCurrentScenario()) {
            this.handleSimulationStop();
        }
        runner.setBoard(boardKey);
        this.updateControls();
        // A scenario that does not fit this board makes place for the plain board.
        if (this.scenarioTicket > 0 && chooseScenario(this.scenarioView, boardKey).instead) {
            this.setCurrentScenario(this.scenarioView);
        }
    }

    /**
     * The project goes to the scenario with this name. Its code is loaded when it was not yet,
     * and then it is shown; a run stops. A name that is no scenario, or a scenario that does not
     * fit the selected board, gives the plain board. So does a scenario that is hidden on this
     * site, but then the project stays at that scenario.
     * @param {string} scenarioName
     * @returns {Promise<void>} resolves when the scenario is shown, or could not be
     */
    setCurrentScenario(scenarioName){
        const choice = chooseScenario(scenarioName, this.simulationRunner.board.boardKey);
        const name = choice.manifest.name;
        const hidden = choice.instead && choice.instead.hidden ? choice.instead.of : null;
        this.scenarioView = name;
        this.projectScenario = choice.project;

        // Only stop simulation if a scenario was previously set
        if (this.simulationRunner.getCurrentScenario()) {
            this.handleSimulationStop();
        }
        this.showMessage("");
        // A scenario that is hidden or does not fit the board: the user reads why the board is shown instead.
        if (hidden) {
            this.showNote(fill(DwengoUI.t('simulator.scenarioHidden'), DwengoUI.t(hidden.label)));
        } else {
            this.showNote(choice.instead && choice.instead.of
                ? this.describeUnfit(choice.instead.of) + " " + DwengoUI.t('simulator.scenarioBoardInstead')
                : "");
        }
        this.updateProgrammingBlocks();
        this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.changedScenario, { "scenario": name }));
        this.updateControls();
        this.fireStateChangedEvent();
        return this.showScenario(name);
    }

    /**
     * Loads the scenario and shows it. When its code cannot be loaded (no connection), the user
     * is told and the plain board is shown; the project stays at the scenario that was chosen.
     */
    showScenario(name) {
        const ticket = ++this.scenarioTicket;
        const runner = this.simulationRunner;
        this.scenarioShown = this.scenarios.load(name)
            .catch((error) => {
                console.error(`The scenario ${name} could not be loaded`, error);
                if (ticket !== this.scenarioTicket) {
                    return null;
                }
                this.showMessage(DwengoUI.t('simulator.scenarioLoadFailed'));
                return name === DEFAULT_SCENARIO ? null : this.scenarios.load(DEFAULT_SCENARIO).catch(() => null);
            })
            .then((loaded) => {
                if (!loaded || ticket !== this.scenarioTicket) {
                    return; // the user chose another one in the meantime
                }
                if (runner.isSimulationRunning || runner.isSimulationPaused) {
                    this.handleSimulationStop(); // a run that was started while the scenario was loading
                }
                runner.setCurrentScenario(loaded.scenario, loaded.functions(runner.board));
                for (const listener of this.scenarioShownListeners) {
                    listener(loaded.scenario);
                }
            })
            .catch((error) => {
                console.error(`The scenario ${name} could not be shown`, error);
            });
        return this.scenarioShown;
    }

    /** @returns {string} why a scenario cannot be shown with the selected board */
    describeUnfit(manifest) {
        const boardKey = this.simulationRunner.board.boardKey;
        const missing = missingParts(manifest, boardKey);
        const text = NEEDS_TEXTS[missing[0]] || 'simulator.scenarioNotOnBoard';
        return fill(DwengoUI.t(text), DwengoUI.t(manifest.label), BOARDS[boardKey].label);
    }

    /**
     * Puts the controls bar above the simulator's panes and listens to it. The bar is a Lit part
     * of the dashboards bundle; it only tells what the user asked for.
     */
    initSimulationControlsUI() {
        $("#db_simulator_controls").remove();
        this.controls = document.createElement('dwengo-sim-controls');
        this.controls.id = 'db_simulator_controls';
        $('#db_infopane').prepend(this.controls);
        this.controls.addEventListener('sim-action', (event) => this.handleAction(event.detail.action));
        this.controls.addEventListener('sim-speed', (event) => this.setSpeed(event.detail.speed));
        this.controls.addEventListener('scenario-choose', (event) => this.chooseFromPicker(event.detail.name));
        this.updateControls();
    }

    /**
     * Gives the controls bar what it shows: the state of the run, the speeds, the scenarios with
     * the ones that do not fit the selected board (greyed out, with the reason), and the texts.
     */
    updateControls() {
        const controls = this.controls;
        if (!controls) {
            return;
        }
        const boardKey = this.simulationRunner.board.boardKey;
        controls.runState = this.shownRunState;
        controls.speeds = PACES.map(([value, text]) => ({ value, label: DwengoUI.t(text) }));
        controls.speed = this.pace;
        controls.scenarios = offeredScenarios().map((manifest) => ({
            name: manifest.name,
            label: DwengoUI.t(manifest.label),
            icon: `${settings.basepath}DwenguinoIDE/img/scenarios/${manifest.icon}`,
            reason: missingParts(manifest, boardKey).length > 0 ? this.describeUnfit(manifest)
                : this.scenarioFixed && manifest.name !== this.scenarioView ? DwengoUI.t("fixedScenario") : "",
        }));
        controls.scenario = this.scenarioView;
        controls.error = this.message;
        controls.notes = [this.note, ...this.boardNotes].filter((text) => text);
    }

    /** The state of the run as the bar shows it: it decides which buttons are there. */
    showRunState(state) {
        this.shownRunState = state;
        this.updateControls();
    }

    /** The user chose a scenario in the picker. One that is greyed out is not taken: the user reads why. */
    /** The project stays with its scenario (a starter project, A15.6): the others are listed, not offered. */
    setScenarioFixed(fixed) {
        this.scenarioFixed = !!fixed;
        this.updateControls();
    }

    chooseFromPicker(name) {
        const manifest = findScenario(name);
        if (!manifest) {
            return;
        }
        if (missingParts(manifest, this.simulationRunner.board.boardKey).length > 0) {
            this.showNote(this.describeUnfit(manifest));
            return;
        }
        if (this.scenarioFixed) {
            this.showNote(DwengoUI.t("fixedScenario"));
            return;
        }
        this.setCurrentScenario(name);
    }

    /**
     * A button of the bar, or the IDE itself (a drag of the split pauses a run): what can be
     * done in this state of the run is done, anything else is ignored.
     * @param {"start" | "pause" | "stop" | "step"} action
     */
    handleAction(action) {
        const runner = this.simulationRunner;
        switch (action) {
            case "start": {
                if (runner.isSimulationRunning) {
                    return;
                }
                const resuming = runner.isSimulationPaused;
                this.logger.recordEvent(this.logger.createEvent(resuming ? EVENT_NAMES.simResume : EVENT_NAMES.simStart, this.programSnapshot()));
                this.showRunState("running");
                if (resuming) {
                    runner.resume();
                } else {
                    this.prepareRun();
                    runner.start(); // a program that cannot be read ends the run at once: see handleRunEnded
                }
                return;
            }
            case "pause":
                if (!runner.isSimulationRunning) {
                    return;
                }
                this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.simPause, this.programSnapshot()));
                runner.pause();
                this.showRunState("paused");
                return;
            case "stop":
                this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.simStopButtonClicked, this.programSnapshot()));
                this.handleSimulationStop();
                return;
            case "step":
                if (runner.isSimulationRunning) {
                    return;
                }
                this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.simStep, this.programSnapshot()));
                this.showRunState("paused"); // between two steps the run is paused
                if (!runner.isSimulationPaused) {
                    this.prepareRun();
                }
                runner.stepOnce(); // a step that ends the program ends the run: see handleRunEnded
                return;
            default:
                return;
        }
    }

    /**
     * Update the programming blocks displayed in the simulator based on the actual selected scenario. 
     * The blocks configuration is loaded from a .xml file.
     */
    updateProgrammingBlocks() {
        // The scenario names the file with its blocks (its manifest); several share one file.
        const file = findScenario(this.scenarioView).toolbox;
        this.toolboxFile = file;
        // This code is weird but it is required for the translation to work.
        $("#toolbox").load(DwenguinoBlockly.basepath + "/DwenguinoIDE/levels/" + file, () => {
            if (file !== this.toolboxFile) {
                return; // the user chose another scenario in the meantime
            }
            DwenguinoBlockly.doTranslation();
            DwenguinoBlockly.workspace.updateToolbox(document.getElementById("toolbox"));
        })
    }


    /** Before a new run: the texts of the last run go. */
    prepareRun() {
        this.showMessage("");
        this.showNote("");
    }

    /**
     * The run ended by itself: the program ended, or gave an error. The buttons go back to
     * "stopped" and the user reads what went wrong; the picture stays as it was at that moment.
     * @param {Error | null} error
     */
    handleRunEnded(error) {
        this.showRunState("stopped");
        if (error) {
            console.error(error);
            this.showMessage(this.describeProgramError(error));
        }
    }

    /** @returns {string} what went wrong, in the user's language */
    describeProgramError(error) {
        if (error instanceof ProgramSyntaxError) {
            // Nearly always a block with an empty input; the runner marks the block.
            return DwengoUI.t('simulator.errorSyntax');
        }
        const text = error && error.message ? String(error.message) : "";
        for (const [marker, id] of PROGRAM_ERROR_TEXTS) {
            if (text.includes(marker)) {
                return DwengoUI.t(id);
            }
        }
        return DwengoUI.t('simulator.errorProgram') + (text ? " (" + text + ")" : "");
    }

    /** Shows what went wrong under the simulator's buttons; an empty text removes it. */
    showMessage(text) {
        this.message = text;
        this.updateControls();
    }

    /** Shows a note that is no error (slow motion, a run stopped by an edit); an empty text removes it. */
    showNote(text) {
        this.note = text;
        this.updateControls();
    }

    /**
     * Shows the notes of the board about this run, one line each; no notes removes them.
     * @param {import("./board_state.ts").BoardNote[]} notes
     */
    showBoardNotes(notes) {
        this.boardNotes = notes.map((note) => this.describeBoardNote(note));
        this.updateControls();
    }

    /** @returns {string} a note of the board, in the user's language */
    describeBoardNote(note) {
        const board = this.simulationRunner.board.definition.label;
        switch (note.id) {
            case "sharedPin": {
                const use = (entry) => DwengoUI.t(USE_TEXTS[entry.use]) + (entry.name === note.pin ? "" : " (" + entry.name + ")");
                return fill(DwengoUI.t('simulator.noteSharedPin'), note.pin, use(note.uses[0]), use(note.uses[1]));
            }
            case "lcdRow":
                return fill(DwengoUI.t('simulator.noteLcdRow'), note.row, note.rows - 1);
            case "missingPart":
                return fill(DwengoUI.t(note.part === "lcd" ? 'simulator.noteNoLcd' : 'simulator.noteNoMotors'), board);
            case "missingPin":
                return fill(DwengoUI.t('pinNotOnBoardWarning'), note.name, board);
            case "otherScenario": {
                const owner = findScenario(note.scenario);
                return owner
                    ? fill(DwengoUI.t('simulator.noteOtherScenario'), DwengoUI.t(owner.label))
                    : DwengoUI.t('simulator.noteNoSimulation');
            }
            default:
                return "";
        }
    }

    /** Stops the run, if there is one, and clears the board and the scenario. */
    handleSimulationStop() {
        const runner = this.simulationRunner;
        if (runner.isSimulationRunning || runner.isSimulationPaused) {
            this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.simStop, this.programSnapshot()));
        }
        runner.stop();
        this.message = "";
        this.note = "";
        this.showRunState("stopped");
    }



    /** The user chose another speed; it also holds for the run that is going on. */
    setSpeed(pace) {
        this.pace = pace;
        this.updateControls();
        this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.setSpeed, "", "", "", pace));
        this.simulationRunner.setPace(pace);
    }

    /**
     * What a log entry of the simulator holds of the program: its blocks, and the JavaScript and
     * Python they stand for.
     */
    programSnapshot() {
        const generated = (generator) => {
            try {
                return generator.workspaceToCode(DwenguinoBlockly.workspace);
            } catch (error) {
                return "invalid code";
            }
        };
        return {
            xmlCode: Blockly.Xml.domToText(Blockly.Xml.workspaceToDom(DwenguinoBlockly.workspace)),
            javascriptCode: generated(Blockly.JavaScript),
            pythonCode: generated(Blockly.Python),
        };
    }

    /** An edit of the program during a run stops the run, and says so. */
    handleWorkspaceChange(event) {
        const runner = this.simulationRunner;
        if (!event || event.isUiEvent || !PROGRAM_CHANGES.includes(event.type)) {
            return;
        }
        if (runner.isSimulationRunning || runner.isSimulationPaused) {
            this.handleSimulationStop();
            this.showNote(DwengoUI.t('simulator.stoppedByEdit'));
        }
    }
}

export default SimulationControlsController;
