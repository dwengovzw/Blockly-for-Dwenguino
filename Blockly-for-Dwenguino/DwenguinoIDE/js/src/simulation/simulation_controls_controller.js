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
     * The name of the scenario the project is at: the one the user chose. It is shown as soon as
     * its code is loaded; until then, and when that fails, another one is shown.
     */
    scenarioView = DEFAULT_SCENARIO;
    /** The loaded scenarios and what the project keeps of each (scenario_store.ts). */
    scenarios = null;
    /** Counts the requests to show a scenario: only the last one is shown. */
    scenarioTicket = 0;
    /** Resolves when the scenario that was asked for last is shown, or could not be. */
    scenarioShown = Promise.resolve();
    scenarioShownListeners = [];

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
        return this.scenarioView;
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
        this.updateScenarioPicker();
        // A scenario that does not fit this board makes place for the plain board.
        if (this.scenarioTicket > 0 && chooseScenario(this.scenarioView, boardKey).instead) {
            this.setCurrentScenario(this.scenarioView);
        }
    }

    /**
     * The project goes to the scenario with this name. Its code is loaded when it was not yet,
     * and then it is shown; a run stops. A name that is no scenario the user can choose, or a
     * scenario that does not fit the selected board, gives the plain board.
     * @param {string} scenarioName
     * @returns {Promise<void>} resolves when the scenario is shown, or could not be
     */
    setCurrentScenario(scenarioName){
        const choice = chooseScenario(scenarioName, this.simulationRunner.board.boardKey);
        const name = choice.manifest.name;
        this.scenarioView = name;
        this.translateSimulatorInterface();

        // Only stop simulation if a scenario was previously set
        if (this.simulationRunner.getCurrentScenario()) {
            this.handleSimulationStop();
        }
        this.showMessage("");
        // A scenario that does not fit the board: the user reads why the board is shown instead.
        this.showNote(choice.instead && choice.instead.of
            ? this.describeUnfit(choice.instead.of) + " " + DwengoUI.t('simulator.scenarioBoardInstead')
            : "");
        this.updateProgrammingBlocks();
        this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.changedScenario, { "scenario": name }));
        this.setCurrentScenarioActiveButton(name);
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

    setCurrentScenarioActiveButton(scenarioName){
        $(".sim_scenario_btn").removeClass("active");
        $("#scenario_label_" + scenarioName).addClass("active");
        $(".sim_scenario_radio").prop("checked", false);
        $("#sim_scenario_" + scenarioName).prop("checked", true);
    }

    /** @returns {string} why a scenario cannot be shown with the selected board */
    describeUnfit(manifest) {
        const boardKey = this.simulationRunner.board.boardKey;
        const missing = missingParts(manifest, boardKey);
        const text = NEEDS_TEXTS[missing[0]] || 'simulator.scenarioNotOnBoard';
        return fill(DwengoUI.t(text), DwengoUI.t(manifest.label), BOARDS[boardKey].label);
    }

    /**
     * Shows in the picker which scenarios fit the selected board. One that does not is greyed
     * out and says why; it can still get the focus, so that the reason can be read.
     */
    updateScenarioPicker() {
        const boardKey = this.simulationRunner.board.boardKey;
        for (const manifest of offeredScenarios()) {
            const radio = document.getElementById('sim_scenario_' + manifest.name);
            const label = document.getElementById('scenario_label_' + manifest.name);
            if (!radio || !label) {
                continue;
            }
            const unfit = missingParts(manifest, boardKey).length > 0;
            const text = unfit ? this.describeUnfit(manifest) : DwengoUI.t(manifest.label);
            radio.setAttribute('aria-label', text);
            radio.setAttribute('aria-disabled', String(unfit));
            label.title = text;
            label.classList.toggle('sim_scenario_unfit', unfit);
        }
    }

    initSimulationControlsUI() {
        $("#db_simulator_menu").empty();

       // Add the simulator controls menu as first child of the db_infopane
        $('#db_infopane').prepend('<div id="db_simulator_menu"></div>');
        $('#db_simulator_menu').append('<div id="sim_menu"></div>');

        $('#sim_menu').append('<div id="sim_menu_buttons"></div>');
        // Buttons for the keyboard too: focusable, and Enter or Space clicks them.
        $('#sim_menu_buttons').append('<div id="sim_start" class="sim_item" role="button" tabindex="0"></div>');
        $('#sim_menu_buttons').append('<div id="sim_pause" class="sim_item_disabled" role="button" tabindex="0" aria-disabled="true"></div>');
        $('#sim_menu_buttons').append('<div id="sim_stop" class="sim_item_disabled" role="button" tabindex="0" aria-disabled="true"></div>');
        $('#sim_menu_buttons').append('<div id="sim_step" class="sim_item" role="button" tabindex="0"></div>');
        // The speed: real time, or block by block at a pace that can be followed.
        $('#sim_menu').append('<div id="sim_speed_control"><select id="sim_speed"></select></div>');
        for (const [pace] of PACES) {
            $('#sim_speed').append($('<option>').attr('value', pace));
        }
        // What went wrong in the program, in words; a screen reader reads it when it appears.
        $('#db_simulator_menu').append('<div id="sim_message" role="alert" hidden></div>');
        // What the user should know about the run and is no error.
        $('#db_simulator_menu').append('<div id="sim_note" role="status" hidden></div>');
        // What the board has to say about the program (board_state.ts): one line per note.
        $('#db_simulator_menu').append('<div id="sim_board_notes" role="status" hidden></div>');
        document.getElementById('sim_menu_buttons').addEventListener('keydown', (event) => {
            const button = event.target;
            if ((event.key === 'Enter' || event.key === ' ') && button.getAttribute('role') === 'button') {
                event.preventDefault();
                if (button.getAttribute('aria-disabled') !== 'true') {
                    button.click();
                }
            }
        });


        $('#sim_menu').append('<div id="sim_scenarios" role="radiogroup"></div>');
        $('#sim_scenarios').append('<div id="sim_scenarioTag" ></div>');
        $.each(offeredScenarios(), (index, manifest) => {
            const value = manifest.name;
            let scenarioItem = '<div id="scenario_item_' + value + '" class="sim_scenario_item"></div>';
            let label = '<label id="scenario_label_' + value + '" class="btn sim_scenario_btn"></label>';
            let radioButton = '<input id="sim_scenario_' + value + '"' + 
                'type="radio" ' +
                'name="scenario_type" ' +
                'class="sim_scenario_radio" '+
                'value="'+ value +'" ' +
                'autocomplete="off">' +
                `<img src="${settings.basepath}DwenguinoIDE/img/scenarios/${manifest.icon}" class="scenario_image">`;
            
            
            $('#sim_scenarios').append(scenarioItem);
            $('#scenario_item_' + value).append(label);
            $('#scenario_label_' + value).append(radioButton);
            $('#scenario_label_' + value + ' .scenario_image').attr('alt', '');
        });
        this.setCurrentScenarioActiveButton(this.scenarioView);

        //this.updateProgrammingBlocks();
        this.translateSimulatorInterface();

        // change speed of simulation
        $("#sim_speed").on('change', () => {
            this.setSpeed();
        });

        $("input[name=scenario_type]:radio").on("change", (event) => {
            const manifest = findScenario($(event.currentTarget).val());
            if (manifest && missingParts(manifest, this.simulationRunner.board.boardKey).length > 0) {
                // Greyed out: the choice is not taken, and the user reads why.
                this.setCurrentScenarioActiveButton(this.scenarioView);
                this.showNote(this.describeUnfit(manifest));
                return;
            }
            this.setCurrentScenario($(event.currentTarget).val());
        });

        

        // start/stop/pause
        $("#sim_start").on("click", () => {
            const runner = this.simulationRunner;
            if (runner.isSimulationRunning) {
                return;
            }
            const resuming = runner.isSimulationPaused;
            this.logger.recordEvent(this.logger.createEvent(resuming ? EVENT_NAMES.simResume : EVENT_NAMES.simStart, this.programSnapshot()));
            this.setButtonsStart();
            if (resuming) {
                runner.resume();
            } else {
                this.prepareRun();
                runner.start(); // a program that cannot be read ends the run at once: see handleRunEnded
            }
        });

        $("#sim_pause").click(() => {
            if (!this.simulationRunner.isSimulationRunning) {
                return;
            }
            this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.simPause, this.programSnapshot()));
            this.simulationRunner.pause();
            this.setButtonsPause();
        });

        $("#sim_stop").click(() => {
            this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.simStopButtonClicked, this.programSnapshot()));
            this.handleSimulationStop();
        });

        $("#sim_step").click(() => {
            const runner = this.simulationRunner;
            if (runner.isSimulationRunning) {
                return;
            }
            this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.simStep, this.programSnapshot()));
            this.setButtonsStep();
            if (!runner.isSimulationPaused) {
                this.prepareRun();
            }
            runner.stepOnce(); // a step that ends the program ends the run: see handleRunEnded
        });

        var toggleSimulatorPaneView = (currentPane, otherPanes, e) => {
            $.each(otherPanes, function (index, pane) {
                let $content = $(pane.attr("href"));
                pane.removeClass("active");
                $content.hide();
            });


            $(currentPane).addClass("active");
            $(currentPane.hash).show();

            e.preventDefault();
        };

        $("a[href$='#db_code_pane']").on("click", (e) => {
            toggleSimulatorPaneView(this, [$("a[href$='#db_robot_pane']")], e);
        });

        $("a[href$='#db_robot_pane']").on("click", (e) => {
            toggleSimulatorPaneView(this, [$("a[href$='#db_code_pane']")], e);
        });


        //Select the scenario view by default.
        $("a[href$='#db_robot_pane']").trigger("click");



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


    /** Gives a simulator button its icon and its name, as tooltip and for screen readers. */
    labelControl(id, icon, label) {
        const button = document.getElementById(id);
        button.innerHTML = `<span class="fas ${icon}" aria-hidden="true"></span>`;
        button.title = label;
        button.setAttribute('aria-label', label);
    }

    /** Shows a simulator button as usable or not; the click handlers check the simulation state. */
    setControlEnabled(id, enabled) {
        const button = document.getElementById(id);
        button.className = enabled ? "sim_item" : "sim_item_disabled";
        button.setAttribute('aria-disabled', String(!enabled));
    }

    translateSimulatorInterface() {
        // translation
        this.labelControl('sim_start', 'fa-play', DwengoUI.t('simulator.start'));
        this.labelControl('sim_stop', 'fa-stop', DwengoUI.t('simulator.stop'));
        this.labelControl('sim_pause', 'fa-pause', DwengoUI.t('simulator.pause'));
        this.labelControl('sim_step', 'fa-step-forward', DwengoUI.t('simulator.step'));
        document.getElementById('sim_scenarioTag').textContent =
            DwengoUI.t('simulator.scenario') + ": " +
            DwengoUI.t(findScenario(this.scenarioView).label);
        this.updateScenarioPicker();
        const speed = document.getElementById('sim_speed');
        speed.title = DwengoUI.t('simulator.speed');
        speed.setAttribute('aria-label', DwengoUI.t('simulator.speed'));
        for (const [pace, text] of PACES) {
            speed.querySelector(`option[value="${pace}"]`).textContent = DwengoUI.t(text);
        }

    }

    /** Before a new run: the texts of the last run go, and the page shows that a simulation runs. */
    prepareRun() {
        this.showMessage("");
        this.showNote("");
        this.startDebuggingView();
    }

    /**
     * The run ended by itself: the program ended, or gave an error. The buttons go back to
     * "stopped" and the user reads what went wrong; the picture stays as it was at that moment.
     * @param {Error | null} error
     */
    handleRunEnded(error) {
        this.setButtonsStop();
        this.stopDebuggingView();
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
        this.showText('sim_message', text);
    }

    /** Shows a note that is no error (slow motion, a run stopped by an edit); an empty text removes it. */
    showNote(text) {
        this.showText('sim_note', text);
    }

    /**
     * Shows the notes of the board about this run, one line each; no notes removes them.
     * @param {import("./board_state.ts").BoardNote[]} notes
     */
    showBoardNotes(notes) {
        const element = document.getElementById('sim_board_notes');
        if (!element) {
            return;
        }
        element.textContent = "";
        for (const note of notes) {
            const line = document.createElement('div');
            line.className = 'sim_board_note';
            line.textContent = this.describeBoardNote(note);
            element.appendChild(line);
        }
        element.hidden = notes.length === 0;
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

    showText(id, text) {
        const element = document.getElementById(id);
        if (element) {
            element.textContent = text;
            element.hidden = !text;
        }
    }

    /** Stops the run, if there is one, and clears the board and the scenario. */
    handleSimulationStop() {
        const runner = this.simulationRunner;
        if (runner.isSimulationRunning || runner.isSimulationPaused) {
            this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.simStop, this.programSnapshot()));
        }
        runner.stop();
        this.setButtonsStop();
        this.showMessage("");
        this.showNote("");
        this.stopDebuggingView();
    }



    /*
   * Adjust css when simulation is started
   */
    setButtonsStart() {
        // enable pauze and stop
        this.setControlEnabled('sim_pause', true);
        this.setControlEnabled('sim_stop', true);
        // disable start and step
        this.setControlEnabled('sim_start', false);
        this.setControlEnabled('sim_step', false);
    }

    /*
    * Adjust css when simulation is paused
    */
    setButtonsPause() {
        // enable start, stop and step
        this.setControlEnabled('sim_start', true);
        this.setControlEnabled('sim_step', true);
        this.setControlEnabled('sim_stop', true);
        // disable pause
        this.setControlEnabled('sim_pause', false);
    }

    /*
    * Adjust css when simulation is stopped
    */
    setButtonsStop() {
        // enable start, stop and step
        this.setControlEnabled('sim_start', true);
        this.setControlEnabled('sim_step', true);
        // disable pause
        this.setControlEnabled('sim_stop', false);
        this.setControlEnabled('sim_pause', false);
    }

    /*
    * Adjust css when simulation is run step by step
    */
    setButtonsStep() {
        // enable start, stop and step
        this.setControlEnabled('sim_start', true);
        this.setControlEnabled('sim_step', true);
        this.setControlEnabled('sim_stop', true);
        // disable pause
        this.setControlEnabled('sim_pause', false);
    }

    /** Shows, above the blocks, that a simulation runs and that it stops when the program is changed. */
    startDebuggingView() {
        if (document.getElementsByClassName("alertDebug").length !== 0) {
            document.getElementsByClassName("alertDebug")[0].remove();
        }
        var alertMessage = '<div class ="alertDebug">' + DwengoUI.t('simulator.alertDebug') + '</div>';
        $('#db_body').append(alertMessage);
        document.getElementsByClassName('alertDebug')[0].style.width = document.getElementById("blocklyDiv").style.width;

        let codeViewCheckbox = document.querySelector('input[id="code_checkbox"]');
        if (codeViewCheckbox.checked) {
            document.getElementById("blocklyDiv").style.visibility = 'hidden';
            document.getElementById('db_code_pane').style.visibility = 'visible';
        } else {
            document.getElementById("blocklyDiv").style.visibility = 'visible';
            document.getElementById('db_code_pane').style.visibility = 'hidden';
        }
        // The blocks are not dimmed: the block the program is at is marked in the workspace.
    }
    /*
    * Returns to normal view when debugging is finished
    */
    stopDebuggingView() {
        let codeViewCheckbox = document.querySelector('input[id="code_checkbox"]');
        if (codeViewCheckbox.checked) {
            document.getElementById("blocklyDiv").style.visibility = 'hidden';
            document.getElementById('db_code_pane').style.visibility = 'visible';

        } else {
            document.getElementById("blocklyDiv").style.visibility = 'visible';
            document.getElementById('db_code_pane').style.visibility = 'hidden';
        }
        document.getElementById('db_code_pane').style.opacity = "1";
        document.getElementById('blocklyDiv').style.opacity = "1";

        document.getElementById('blocklyDiv').style.pointerEvents = "auto";
        if (document.getElementsByClassName("alertDebug").length !== 0) {
            document.getElementsByClassName("alertDebug")[0].remove();
        }
    }

    /** The user chose another speed; it also holds for the run that is going on. */
    setSpeed() {
        const pace = document.getElementById("sim_speed").value;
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
