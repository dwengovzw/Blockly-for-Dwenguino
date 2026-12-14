import SimulationRunner from "./simulation_runner.ts"
import { ProgramSyntaxError, PROGRAM_ERRORS } from "./program_runner.ts"
import DwenguinoSimulationRobotComponentsMenu from "./dwenguino_simulation.js"
import { EVENT_NAMES } from "../logging/event_names.js"
import DwenguinoBlockly from "../dwenguino_blockly.js"
import BoardState from "./board_state.ts"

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
    scenarioView = "spyrograph";
    scenarios = null;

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
        this.initSimulationControlsUI(scenarios);
        
        // Defer setting the initial scenario to avoid race conditions
        // The scenario and UI must be fully initialized before setting
        setTimeout(() => {
            this.simulationRunner.setCurrentScenario(this.scenarios[this.scenarioView]);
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

    getCurrentScenario(){
        return this.simulationRunner.getCurrentScenario();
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
    }

    setCurrentScenario(scenarioName){
        this.scenarioView = scenarioName;
        
        // Validate that the scenario exists, fallback to default if not
        if (!this.scenarios[scenarioName]) {
            console.warn(`Scenario '${scenarioName}' not found, defaulting to 'spyrograph'`);
            scenarioName = "spyrograph";
            this.scenarioView = scenarioName;
        }
        
        this.translateSimulatorInterface();

        // Only stop simulation if a scenario was previously set
        if (this.simulationRunner.getCurrentScenario()) {
            this.handleSimulationStop();
        }
        this.showMessage("");
        this.showNote("");
        this.simulationRunner.setCurrentScenario(this.scenarios[scenarioName]);
        let data = { 
            "scenario": scenarioName
        }
        this.updateProgrammingBlocks();
        this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.changedScenario, data));
        this.setCurrentScenarioActiveButton(scenarioName)
        this.fireStateChangedEvent();
    }

    setCurrentScenarioActiveButton(scenarioName){
        $(".sim_scenario_btn").removeClass("active");
        $("#scenario_label_" + scenarioName).addClass("active");
        $(".sim_scenario_radio").removeAttr("checked");
        $("#sim_scenario_" + scenarioName).attr("checked", "checked")
    }

    initSimulationControlsUI(scenarios) {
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
        $.each(Object.keys(this.scenarios), (index, value) => {
            let scenarioItem = '<div id="scenario_item_' + value + '" class="sim_scenario_item"></div>';
            let label = '<label id="scenario_label_' + value + '" class="btn sim_scenario_btn"></label>';
            let radioButton = '<input id="sim_scenario_' + value + '"' + 
                'type="radio" ' +
                'name="scenario_type" ' +
                'class="sim_scenario_radio" '+
                'value="'+ value +'" ' +
                'autocomplete="off">' +
                `<img src="${settings.basepath}DwenguinoIDE/img/scenarios/scenario_` + value + '.png" class="scenario_image">';
            
            
            $('#sim_scenarios').append(scenarioItem);
            $('#scenario_item_' + value).append(label);
            $('#scenario_label_' + value).append(radioButton);
            $('#sim_scenario_' + value).attr('aria-label',
                DwengoUI.t('simulator.scenario_' + value));
            $('#scenario_label_' + value + ' .scenario_image').attr('alt', '');
            if (value == this.scenarioView){
                $('#sim_scenario_' + value).attr("checked", "checked");
                $('#scenario_label_' + value).attr("class", "btn sim_scenario_btn active");
            }
        });

        //this.updateProgrammingBlocks();
        this.translateSimulatorInterface();

        // change speed of simulation
        $("#sim_speed").on('change', () => {
            this.setSpeed();
        });

        // Ugly hack..
        let self = this;
        $("input[name=scenario_type]:radio").on("change", (event) => {
            self.setCurrentScenario($(event.currentTarget).val());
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
        /*fetch(DwenguinoBlockly.basepath + "/DwenguinoIDE/levels/" + this.scenarioView + ".xml")
        .then(response => response.text())
        .then((data) => {
            let xml_data = `<xml id="toolbox">${data}</xml>`
            DwenguinoBlockly.workspace.updateToolbox(xml_data);
            DwenguinoBlockly.doTranslation()
        })*/
        // This code is weird but it is required for the translation to work.
        $("#toolbox").load(DwenguinoBlockly.basepath + "/DwenguinoIDE/levels/" + this.scenarioView + ".xml", function(){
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
            DwengoUI.t('simulator.scenario_' + this.scenarioView);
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
