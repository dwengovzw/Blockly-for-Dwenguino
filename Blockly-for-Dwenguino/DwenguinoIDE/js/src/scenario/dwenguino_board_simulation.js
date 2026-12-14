import ButtonMap from "../simulation/button_map.js"
import Slider from "./utilities/slider.js"
import DwenguinoSimulationScenario from "./dwenguino_simulation_scenario.js"

/** Height / width of the board picture (img/board/dwenguino.png, 2358 x 1887). */
const BOARD_PICTURE_RATIO = 1887 / 2358;

/**
 * This class implements the DwenguinoSimulationScenario
 * 
 * @extends DwenguinoSimulationScenario
 */
class DwenguinoBoardSimulation extends DwenguinoSimulationScenario{
    inputsState = null;
    muted = true;
    /** The frequency the buzzer sounds at this moment; 0 for silence. */
    soundingFrequency = 0;
    /** The frequency the board asked for at the last update. */
    boardFrequency = 0;
    boardDisplayWidth = "80%";
    componentsTopOffset = "0%";
    rightSimComponentsPosition = "auto";
    sonarDistance = 0;
    sonarInputChanged = false;
    sonarFieldBeingEdited = false;
    sonarSlider = null;
    useSonarSlider = true;

    constructor(logger){
        super(logger);
        this.inputsState = {
            buttons: [1, 1, 1, 1, 1],
            reset: 1,
        }
    }

    resetScenario(){
        this.hideSonar();
        this.inputsState = {
            buttons: [1, 1, 1, 1, 1],
            reset: 1,
        }
         // Set the board text on the screen
         for (var row = 0 ; row < 2 ; ++row){
            // write new text to lcd screen and replace spaces with &nbsp;
            $("#sim_lcd_row" + row).text("");
        }
        $("#sim_lcds").removeClass("on");
        // Sound on or off stays as the user set it.
        this.boardFrequency = 0;
        this.stopSound();
        // Set leds to right value
        for (var i = 0; i < 8; i++) {
            let classValue = "sim_light sim_light_off";
            let ledElement = document.getElementById('sim_light_' + i);
            if (ledElement){
                ledElement.className = classValue;
            }
            
        }
          // Set led 13 to right value
          let ledElement = document.getElementById('sim_light_13')
          if (ledElement){
            ledElement.className = "sim_light sim_light_off";
          }
        
    }

    setBoardDisplayWidthWidth(width){
        this.boardDisplayWidth = width;
    }

    setComponentsTopOffset(offset){
        this.componentsTopOffset = offset;
    }

    setComponentsRightPosition(position){
        this.rightSimComponentsPosition = position;
    }

    setUseSonarSlider(useSonarSlider){
        this.useSonarSlider = useSonarSlider;
    }

    initSimulationState(boardState){
        this.updateScenarioState(boardState);
    }

    initSimulationDisplay(containerId){

        //db_simulator_top_pane
        $(`#${containerId}`).append('<div id="db_simulator_pane"></div>');

        $('#db_simulator_pane').append('<div id="debug"></div>');
        $('#db_simulator_pane').append('<div id="sim_components"></div>');

        let containerHack = $("<div>").css(
            {"position": "absolute", "display": "inline-block", "width": this.boardDisplayWidth, "max-width": "30vw", "right": 0}
            );
        // The dummy's margin (a percentage of the width) gives the box its height. #sim_board takes the
        // same share of both sides, so this ratio keeps the picture, and the LEDs and buttons placed on it
        // in percentages, unstretched.
        let containerHackDummy = $("<div>").attr("id", "dummy").css({"margin-top": `${(BOARD_PICTURE_RATIO * 100).toFixed(2)}%`});
        let boardContainer =$("<div>").attr("id", "sim_board"); //.css({"position": "absolute", "right": 0, "bottom": 0, "left": 0});
        containerHack.append(containerHackDummy);
        containerHack.append(boardContainer);

        $('#db_simulator_pane').append(containerHack);  
        $('#db_simulator_pane').append('<span id="db_simulator_mute"></span>');
        $('#db_simulator_mute').attr("class", "fas fa-volume-mute")

        let sonar = $('<div id="sim_sonar" class="sim_sonar"></div>');
        let sonarDist = $('<div id="sim_sonar_distance" class="sim_sonar_distance"></div>');
        let sonarInput = $('<div id="sim_sonar_input"></div>');

        $('#sim_components').append(sonar);
        $('#sim_components').append(sonarDist);
        $('#sim_components').append(sonarInput);
        $('#sim_components').css({"margin-top": this.componentsTopOffset, "right": this.rightSimComponentsPosition});

        if (this.useSonarSlider) {
            this.sonarSlider = new Slider('board_sonar', 'sim_sonar_input', 0, 200, 0, 'Sonar ' + DwengoUI.t('simulator.distance') + ':', '', ' cm', 'board_sonar_slider', true);

            this.sonarSlider.oncommit = (value) => {
                this.sonarDistance = value;
                this.sonarInputChanged = true;
            };
        } else {
            $('#sim_sonar_input').append('<input type="text" id="sonar_input" size="3" name="sim_sonar_input" readonly tabindex="-1" value="0" aria-readonly="true" class="sonar_readonly_input">&nbsp;cm');
            const sonarValueInput = document.getElementById('sonar_input');
            if (sonarValueInput) {
                sonarValueInput.setAttribute('readonly', 'true');
                sonarValueInput.setAttribute('aria-readonly', 'true');
                sonarValueInput.setAttribute('tabindex', '-1');
                sonarValueInput.setAttribute('unselectable', 'on');
                sonarValueInput.style.pointerEvents = 'none';
                sonarValueInput.style.caretColor = 'transparent';
                sonarValueInput.addEventListener('focus', (event) => {
                    event.target.blur();
                });
            }
        }

        $('#sim_board').append('<div class="sim_light sim_light_off" id ="sim_light_13"></div>');
        $('#sim_board').append('<div id="sim_lcds"></div>');
        $('#sim_board').append('<div id="sim_lights"></div>');
        $('#sim_board').append('<div id="sim_buttons"></div>');
        $('#sim_board').append('<div id="sim_button_reset" class="sim_button"></div>');

        $('#sim_lcds').append('<div class="sim_lcd" id="sim_lcd_row0"></div>');
        $('#sim_lcds').append('<div class="sim_lcd" id="sim_lcd_row1"></div>');

        $('#sim_lights').append('<div class="sim_light sim_light_off" id ="sim_light_7"></div>');
        $('#sim_lights').append('<div class="sim_light sim_light_off" id ="sim_light_6"></div>');
        $('#sim_lights').append('<div class="sim_light sim_light_off" id ="sim_light_5"></div>');
        $('#sim_lights').append('<div class="sim_light sim_light_off" id ="sim_light_4"></div>');
        $('#sim_lights').append('<div class="sim_light sim_light_off" id ="sim_light_3"></div>');
        $('#sim_lights').append('<div class="sim_light sim_light_off" id ="sim_light_2"></div>');
        $('#sim_lights').append('<div class="sim_light sim_light_off" id ="sim_light_1"></div>');
        $('#sim_lights').append('<div class="sim_light sim_light_off" id ="sim_light_0"></div>');

        $('#sim_buttons').append('<div id="sim_buttons_top"></div>');
        $('#sim_buttons').append('<div id="sim_buttons_middle"></div>');
        $('#sim_buttons').append('<div id="sim_buttons_bottom"></div>');

        $('#sim_buttons_top').append('<div id="sim_button_N" class="sim_button"></div>');
        $('#sim_buttons_middle').append('<div id="sim_button_W" class="sim_button"></div>');
        $('#sim_buttons_middle').append('<div id="sim_button_C" class="sim_button"></div>');
        $('#sim_buttons_middle').append('<div id="sim_button_E" class="sim_button"></div>');
        $('#sim_buttons_bottom').append('<div id="sim_button_S" class="sim_button"></div>');

        // Keep controls hidden until the simulation starts.
        this.updateSonarDisplay();

        // Push buttons, for mouse, touch and pen. The program sees them at its next step.
        const buttons = $("#sim_button_N, #sim_button_E, #sim_button_C, #sim_button_S, #sim_button_W");
        buttons.css("touch-action", "none");
        buttons.on('pointerdown', (event) => {
            const button = event.currentTarget;
            const index = ButtonMap.mapButtonIdToIndex(button.id);
            if (this.getIsSimulationPaused()) {
                // Paused or stepping: the pointer is needed for the Step button, so a click
                // switches the board button and it stays that way until the next click.
                this.setButton(index, this.inputsState.buttons[index] === 1 ? 0 : 1);
                return;
            }
            // The release counts wherever the pointer is by then, also outside the button.
            const release = () => {
                window.removeEventListener('pointerup', release, true);
                window.removeEventListener('pointercancel', release, true);
                this.setButton(index, 1);
            };
            window.addEventListener('pointerup', release, true);
            window.addEventListener('pointercancel', release, true);
            this.setButton(index, 0);
        });

        $('#db_simulator_mute').on("click", () => {
            this.muteClickHandler();
        });
    
    }

    /** Presses (0) or releases (1) a board button, and shows it at once. */
    setButton(index, state) {
        this.inputsState.buttons[index] = state;
        const element = document.getElementById(ButtonMap.mapIndexToButtonId(index));
        if (element) {
            element.className = state === 0 ? "sim_button sim_button_pushed" : "sim_button";
        }
    }

    muteClickHandler(setMute = false) {
        if (this.audiocontext == null){
            this.initAudioContext();
        }
        if (this.muted && !setMute){
            this.muted = false;
            $('#db_simulator_mute').removeClass();
            $('#db_simulator_mute').attr("class", "fas fa-volume-up")
            if (this.getIsSimulationRunning()) {
                this.updateSound(this.boardFrequency);
            }
        }else{
            this.muted = true;
            $('#db_simulator_mute').removeClass();
            $('#db_simulator_mute').attr("class", "fas fa-volume-mute")
            this.stopSound();
        }
    }

    /**
     * Makes the buzzer sound at the frequency the board asks for; silence when the sound is off.
     * @param {number} frequency - in Hz, 0 for no tone
     */
    updateSound(frequency) {
        this.boardFrequency = Number(frequency) || 0;
        const wanted = this.muted || !this.audiocontext ? 0 : this.boardFrequency;
        if (wanted === this.soundingFrequency) {
            return;
        }
        this.stopSound();
        if (wanted > 0) {
            this.osc = this.audiocontext.createOscillator();
            this.osc.frequency.value = wanted;
            this.osc.connect(this.audiocontext.destination);
            this.osc.start(this.audiocontext.currentTime);
            this.soundingFrequency = wanted;
        }
    }

    /** Silence. The next update of the display starts the tone again when the board still asks for one. */
    stopSound() {
        if (this.osc) {
            try {
                this.osc.stop();
                this.osc.disconnect();
            } catch (e) {
                // already stopped
            }
            this.osc = null;
        }
        this.soundingFrequency = 0;
    }

    showSonar(){
        $("#sim_sonar").show();
        $("#sim_sonar_distance").show();
        $("#sim_sonar_input").show();
    }

    hideSonar(){
        $("#sim_sonar").hide();
        $("#sim_sonar_distance").hide();
        $("#sim_sonar_input").hide();
    }


    updateScenarioState(board){
       // board.reset = this.inputsState.reset;
       for (let i = 0 ; i < this.inputsState.buttons.length ; ++i){
           board.setButtonState(i, this.inputsState.buttons[i])
       }
       // The sonar is not tied to pins: the program reads this distance on the pins of its
       // sonar block. With a slider the user sets the distance, else the scenario does
       // (the robot at the wall) and it is only shown here.
       if (this.useSonarSlider) {
           board.setScenarioSonarDistance(this.sonarDistance);
           this.sonarInputChanged = false;
       } else {
           this.sonarDistance = board.getScenarioSonarDistance();
       }
    }

    updateScenario(dwenguinoState){
        this.updateScenarioState(dwenguinoState);
        this.updateScenarioDisplay(dwenguinoState);
    }

    setIsSimulationRunning(isSimulationRunning){
        super.setIsSimulationRunning(isSimulationRunning);
        if (!isSimulationRunning) {
            // Pause, Stop or the end of the program: no tone goes on by itself.
            this.stopSound();
        }
        this.updateSonarDisplay();
    }

    setIsSimulationPaused(isSimulationPaused){
        super.setIsSimulationPaused(isSimulationPaused);
        this.updateSonarDisplay();
    }

    /** Shows the sonar and its distance while a program was started: running, paused or stepping. */
    updateSonarDisplay(){
        const distance = this.sonarDistance;
        if (!this.hasProgram() || distance <= -1){
            this.hideSonar();
        } else {
            this.showSonar();
            if (this.useSonarSlider && this.sonarSlider && !this.sonarFieldBeingEdited && !this.sonarSlider.isEditing) {
                this.sonarSlider.updateValueLabel(distance);
                const range = document.getElementById(this.sonarSlider.getSliderRangeId());
                if (range) {
                    range.value = String(distance);
                }
            } else {
                const simSonar = document.getElementById('sonar_input');
                if (simSonar && !this.sonarFieldBeingEdited) {
                    const roundedDistance = Math.round(Number(distance));
                    simSonar.value = String(roundedDistance);
                }
            }
        }
    }

    updateScenarioDisplay(board){
        if (!this.useSonarSlider) {
            this.sonarDistance = board.getScenarioSonarDistance();
        }
        this.updateSonarDisplay();

        // Play audio on the buzzer
        this.updateSound(board.getTonePlaying());

        // Update the button view
        for (let i = 0 ; i < 5 ; i++){
            if (board.getButtonState(i) === 0){
                document.getElementById(ButtonMap.mapIndexToButtonId(i)).className = "sim_button sim_button_pushed";
            }else{
                document.getElementById(ButtonMap.mapIndexToButtonId(i)).className = "sim_button";    
            }
        }
        
    
        // Turn lcd backlight on or off.
        if (board.getBackLightStatus() == 1){
            $("#sim_lcds").addClass("on");
        }else{
            $("#sim_lcds").removeClass("on");
        }
        
        // Set the board text on the screen
        for (var row = 0 ; row < 2 ; ++row){
            // write new text to lcd screen and replace spaces with &nbsp;
            $("#sim_lcd_row" + row).text(board.getLcdContent(row));
            if(document.getElementById('sim_lcd_row' + row) !== null){
                document.getElementById('sim_lcd_row' + row).innerHTML =
                document.getElementById('sim_lcd_row' + row).innerHTML.replace(/ /g, '&numsp;');
            }
        }
        // repaint
        var element = document.getElementById("sim_lcds");
        if(element !== null){
          element.style.display = 'none';
          element.offsetHeight;
          element.style.display = 'block';
          let lcdElement = $(".sim_lcd");
          let boardElement = $("#sim_board")
          let boardElementWidth = boardElement.width();
          let fontSize = boardElementWidth/16*1.14;
          lcdElement.css({"font-size": fontSize});
        }
        
    
        // Set leds to right value
        for (var i = 0; i < 8; i++) {
            let classValue = "";
            if (board.getLedState(i) === 0){
                classValue = "sim_light sim_light_off";
            }else{
                classValue = "sim_light sim_light_on";
            }
            document.getElementById('sim_light_' + i).className = classValue;
        }
          // Set led 13 to right value
        if (board.getLedState(8) === 0){
            document.getElementById('sim_light_13').className = "sim_light sim_light_off";
        } else{
            document.getElementById('sim_light_13').className = "sim_light sim_light_on";
        }
    }
     
}

export default DwenguinoBoardSimulation;