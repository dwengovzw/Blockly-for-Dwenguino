import SimulationRunner from "./simulation_runner.js"
import DwenguinoSimulationRobotComponentsMenu from "./dwenguino_simulation.js"
import { EVENT_NAMES } from "../logging/event_names.js"
import DwenguinoBlockly from "../dwenguino_blockly.js"
import BoardState from "./board_state.js"

/** The errors of the board a program can cause, and the text that explains each to the user. */
const PROGRAM_ERROR_TEXTS = [
    [BoardState.errors.lcdRow, 'simulator.errorLcdRow'],
    [BoardState.errors.motorNumber, 'simulator.errorMotorNumber'],
];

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
        // What went wrong in the program, in words; a screen reader reads it when it appears.
        $('#db_simulator_menu').append('<div id="sim_message" role="alert" hidden></div>');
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
            var xml = Blockly.Xml.workspaceToDom(DwenguinoBlockly.workspace);
            var xmlCode = Blockly.Xml.domToText(xml);

            // Get javascript and python for current code
            let javascriptCode = "";
            let pythonCode = "";
            try {
                javascriptCode = Blockly.JavaScript.workspaceToCode(DwenguinoBlockly.workspace);
            } catch (error){
                javascriptCode = "invalid code";
            }
            try {
                pythonCode = Blockly.Python.workspaceToCode(DwenguinoBlockly.workspace);
            } catch (error){
                pythonCode = "invalid code";
            }
            let data = {
                xmlCode: xmlCode,
                javascriptCode: javascriptCode,
                pythonCode: pythonCode
            }

            this.setButtonsStart();
            // start
            if (!this.simulationRunner.isSimulationRunning && !this.simulationRunner.isSimulationPaused) {
                this.simulationRunner.setIsSimulationRunning(true);
                this.startSimulation();
                this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.simStart, data));
                // resume
            } else if (!this.simulationRunner.isSimulationRunning) {
                this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.simResume, data));
                this.simulationRunner.setIsSimulationRunning(true);
                this.simulationRunner.setIsSimulationPaused(false);
                this.resumeSimulation();
            }
        });

        $("#sim_pause").click(() => {
            var xml = Blockly.Xml.workspaceToDom(DwenguinoBlockly.workspace);
            var xmlCode = Blockly.Xml.domToText(xml);

            // Get javascript and python for current code
            let javascriptCode = "";
            let pythonCode = "";
            try {
                javascriptCode = Blockly.JavaScript.workspaceToCode(DwenguinoBlockly.workspace);
            } catch (error){
                javascriptCode = "invalid code";
            }
            try {
                pythonCode = Blockly.Python.workspaceToCode(DwenguinoBlockly.workspace);
            } catch (error){
                pythonCode = "invalid code";
            }
            let data = {
                xmlCode: xmlCode,
                javascriptCode: javascriptCode,
                pythonCode: pythonCode
            }

            this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.simPause, data));
            this.simulationRunner.setIsSimulationPaused(true);
            this.simulationRunner.setIsSimulationRunning(false);
            this.setButtonsPause();
        });

        $("#sim_stop").click(() => {
            var xml = Blockly.Xml.workspaceToDom(DwenguinoBlockly.workspace);
            var xmlCode = Blockly.Xml.domToText(xml);

            // Get javascript and python for current code
            let javascriptCode = "";
            let pythonCode = "";
            try {
                javascriptCode = Blockly.JavaScript.workspaceToCode(DwenguinoBlockly.workspace);
            } catch (error){
                javascriptCode = "invalid code";
            }
            try {
                pythonCode = Blockly.Python.workspaceToCode(DwenguinoBlockly.workspace);
            } catch (error){
                pythonCode = "invalid code";
            }
            let data = {
                xmlCode: xmlCode,
                javascriptCode: javascriptCode,
                pythonCode: pythonCode
            }

            this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.simStopButtonClicked, data));
            this.handleSimulationStop();
        });

        $("#sim_step").click(() => {
            var xml = Blockly.Xml.workspaceToDom(DwenguinoBlockly.workspace);
            var xmlCode = Blockly.Xml.domToText(xml);

            // Get javascript and python for current code
            let javascriptCode = "";
            let pythonCode = "";
            try {
                javascriptCode = Blockly.JavaScript.workspaceToCode(DwenguinoBlockly.workspace);
            } catch (error){
                javascriptCode = "invalid code";
            }
            try {
                pythonCode = Blockly.Python.workspaceToCode(DwenguinoBlockly.workspace);
            } catch (error){
                pythonCode = "invalid code";
            }
            let data = {
                xmlCode: xmlCode,
                javascriptCode: javascriptCode,
                pythonCode: pythonCode
            }

            this.setButtonsStep();
            this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.simStep, data));
            
            // step 1
            if (!this.simulationRunner.isSimulationPaused && !this.simulationRunner.isSimulationRunning) {
                this.simulationRunner.setIsDebugging(true);
                this.startStepSimulation();
                // Not when the program ended or gave an error in this step.
                if (!this.simulationRunner.endedByItself) {
                    this.simulationRunner.setIsSimulationPaused(true);
                }
                this.simulationRunner.setIsDebugging(false);
                // step n
            } else if (!this.simulationRunner.isSimulationRunning) {
                this.simulationRunner.setIsDebugging(true);
                this.simulationRunner.step(true);
                if (!this.simulationRunner.endedByItself) {
                    this.simulationRunner.setIsSimulationPaused(true);
                }
                this.simulationRunner.setIsDebugging(false);
            }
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

    }

    /*
    * Starts the simulation for the current code
    */
    startSimulation() {
        this.prepareRun();
        this.startDebuggingView();
        this.simulationRunner.initDebugger();
        // run debugger
        this.simulationRunner.step();
    }

    /**
     * Before a new run: the message of the last run goes, and a run that ended by itself (the
     * board and the scenario were left as they were) is cleared now.
     */
    prepareRun() {
        this.showMessage("");
        if (this.simulationRunner.endedByItself) {
            this.simulationRunner.resetDwenguino();
            this.simulationRunner.resetScenario();
        }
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
        const text = error && error.message ? String(error.message) : "";
        for (const [marker, id] of PROGRAM_ERROR_TEXTS) {
            if (text.includes(marker)) {
                return DwengoUI.t(id);
            }
        }
        return DwengoUI.t('simulator.errorProgram') + (text ? " (" + text + ")" : "");
    }

    /** Shows a message under the simulator's buttons; an empty text removes it. */
    showMessage(text) {
        const message = document.getElementById('sim_message');
        if (message) {
            message.textContent = text;
            message.hidden = !text;
        }
    }

    /*
    * Starts the simulation for the current code with 1 step
    */
    startStepSimulation() {
        this.prepareRun();
        this.startDebuggingView();
        this.simulationRunner.initDebugger();
        // run debugger
        this.simulationRunner.step(true);
    }

    /*
    * Stops the simulation and resets the view
    */
    stopSimulation() {
        this.stopDebuggingView();
        // might need:
        //this.simulationRunner.resetDebugger();
        this.simulationRunner.resetDwenguino();
        this.simulationRunner.resetScenario();
    }

    /*
    * resumes a simulation that was paused
    */
    resumeSimulation() {
        // With the rest of the wait the program was in, or else with its next step.
        this.simulationRunner.resume();
    }

    handleSimulationStop() {
        var xml = Blockly.Xml.workspaceToDom(DwenguinoBlockly.workspace);
        var xmlCode = Blockly.Xml.domToText(xml);

        // Get javascript and python for current code
        let javascriptCode = "";
        let pythonCode = "";
        try {
            javascriptCode = Blockly.JavaScript.workspaceToCode(DwenguinoBlockly.workspace);
        } catch (error){
            javascriptCode = "invalid code";
        }
        try {
            pythonCode = Blockly.Python.workspaceToCode(DwenguinoBlockly.workspace);
        } catch (error){
            pythonCode = "invalid code";
        }
        let data = {
            xmlCode: xmlCode,
            javascriptCode: javascriptCode,
            pythonCode: pythonCode
        }

        this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.simStop, data));
        this.simulationRunner.setIsSimulationRunning(false);
        this.simulationRunner.setIsSimulationPaused(false);
        this.setButtonsStop();
        this.showMessage("");
        this.stopSimulation();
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

    /*
    * Adjusts the view during simulation
    * disables the programming and makes the simulation pane biggger
    */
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
            document.getElementById('blocklyDiv').style.opacity = "0.5";
            document.getElementById('db_code_pane').style.visibility = 'hidden';
        }
        document.getElementById('db_code_pane').style.opacity = "0.5";
        document.getElementById('blocklyDiv').style.opacity = "0.5";
        //document.getElementById('blocklyDiv').style.pointerEvents = "none";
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

    /*
    * updates the speed of the simulation
    */
    setSpeed() {
        var e = document.getElementById("sim_speed");
        var option = e.options[e.selectedIndex].value;

        this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.setSpeed, "", "", "", option));

        switch (option) {
            case "veryslow":
                this.simulationRunner.speedDelay = 600;
                break;
            case "slow":
                this.simulationRunner.speedDelay = 300;
                break;
            case "medium":
                this.simulationRunner.speedDelay = 150;
                break;
            case "fast":
                this.simulationRunner.speedDelay = 75;
                break;
            case "veryfast":
                this.simulationRunner.speedDelay = 32;
                break;
            case "realtime":
                this.simulationRunner.speedDelay = 16;
        }
    }
}

export default SimulationControlsController;
