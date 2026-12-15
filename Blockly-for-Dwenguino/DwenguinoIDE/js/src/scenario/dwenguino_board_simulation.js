import ButtonMap from "../simulation/button_map.js"
import Slider from "./utilities/slider.js"
import DwenguinoSimulationScenario from "./dwenguino_simulation_scenario.js"
import { BOARD_PINS } from "../../../../../shared/types/board_pins.ts"

/**
 * Height / width of the board picture. Every board's picture has this shape
 * (img/board/dwenguino.png, dwenguino_v3.svg and halberd.svg: 2358 x 1887).
 */
const BOARD_PICTURE_RATIO = 1887 / 2358;

/** The widest and the narrowest the picture is drawn, in px. */
const BOARD_MAX_WIDTH = 520;
const BOARD_MIN_WIDTH = 120;
/** The room around the picture in its pane, and between the picture and the sonar, in px. */
const VIEW_PADDING = 10;
const VIEW_GAP = 14;
/** The room the sonar with its distance takes under the picture, in px. */
const SONAR_HEIGHT = 128;

/** The colour of an LED of the board that is off and that is fully on (css/style.css). */
const LED_OFF = [137, 55, 55];
const LED_ON = [232, 13, 13];
/** An LED that is on for less than this share of the time shows as off. */
const LED_VISIBLE = 0.02;

/**
 * How bright a light looks that is on for a share of the time: the eye sees a short flash as
 * brighter than its share.
 */
const seen = (share) => Math.sqrt(Math.max(0, Math.min(1, share)));

/**
 * The picture of the board in a scenario: the board that is selected, with the parts it has
 * built in (its LEDs, LCD, buttons, buzzer). The parts come from the pin table
 * (shared/types/board_pins.ts); the picture and the place of each part, in shares of the
 * picture, from css/style.css.
 *
 * The picture is as large as the pane it is put in allows (REFACTORING_PLAN.md A12.5), with the
 * sonar next to it or under it, whichever leaves the larger picture. Its buttons are buttons
 * for the keyboard too, and its parts have a name for a screen reader.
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
    /** The frequency of a buzzer that is not the board's own (one on the breadboard); it sounds when the board's is silent. */
    extraFrequency = 0;
    /** Watches the size of the pane the picture is in; null when the picture is not shown. */
    resizeObserver = null;
    /** The board button a key holds down; null for none. */
    keyHeldButton = null;
    sonarDistance = 0;
    sonarInputChanged = false;
    sonarFieldBeingEdited = false;
    sonarSlider = null;
    useSonarSlider = true;
    /** False for a scenario that shows no sonar with the board. */
    showsSonar = true;
    /** The board that is drawn: its entry in the pin table. */
    definition = BOARD_PINS.dwenguino;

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
        // An empty screen without light
        $(".sim_lcd").text("");
        $("#sim_lcds").removeClass("on");
        // Sound on or off stays as the user set it.
        this.boardFrequency = 0;
        this.stopSound();
        // Every LED off
        for (let i = 0; i < 8; i++) {
            this.showLed(document.getElementById('sim_light_' + i), 0);
        }
        this.showLed(document.getElementById('sim_light_13'), 0);
        this.showRgbLed([0, 0, 0]);
    }

    /**
     * Shows an LED of the board.
     * @param {HTMLElement | null} element
     * @param {number} brightness - the share of the time the LED is on, from 0 to 1
     */
    showLed(element, brightness) {
        if (!element) {
            return; // the board has no such LED
        }
        const on = brightness > LED_VISIBLE;
        element.className = on ? "sim_light sim_light_on" : "sim_light sim_light_off";
        this.labelLight(element, on);
        // A dim LED is between the colour of off and that of on.
        const level = seen(brightness);
        element.style.backgroundColor = on && brightness < 1
            ? "rgb(" + LED_OFF.map((off, i) => Math.round(off + (LED_ON[i] - off) * level)).join(", ") + ")"
            : "";
    }

    /**
     * Shows the built-in RGB LED of a board that has one.
     * @param {number[] | null} rgb - how bright red, green and blue are, each from 0 to 1
     */
    showRgbLed(rgb) {
        const element = document.getElementById('sim_rgb_led');
        if (!element || !rgb) {
            return;
        }
        const on = rgb.some((share) => share > LED_VISIBLE);
        element.className = on ? "sim_rgb_led sim_rgb_led_on" : "sim_rgb_led sim_rgb_led_off";
        this.labelLight(element, on);
        element.style.backgroundColor = on
            ? "rgb(" + rgb.map((share) => Math.round(255 * seen(share))).join(", ") + ")"
            : "";
    }

    setExtraFrequency(frequency){
        this.extraFrequency = Number(frequency) || 0;
    }

    setShowsSonar(showsSonar){
        this.showsSonar = showsSonar;
    }

    setUseSonarSlider(useSonarSlider){
        this.useSonarSlider = useSonarSlider;
    }

    initSimulationState(boardState){
        if (boardState) {
            this.definition = boardState.definition;
            this.updateScenarioState(boardState);
        }
    }

    initSimulationDisplay(containerId){
        this.stopWatchingSize();
        const parts = this.definition.parts;

        const view = $('<div id="db_simulator_pane" class="sim_board_view"></div>');
        view.toggleClass('sim_board_no_sonar', !this.showsSonar);
        $(`#${containerId}`).append(view);

        // The frame has the shape of the picture; #sim_board fills it, and the parts are placed
        // on it in shares of its size, so they stay in place at every size.
        const frame = $('<div class="sim_board_frame"></div>');
        const boardContainer = $("<div>").attr("id", "sim_board").attr("class", "sim_board_" + this.definition.key)
            .attr("role", "group").attr("aria-label", this.definition.label);
        frame.append(boardContainer);
        view.append(frame);

        // Sound on or off: for a board with a buzzer.
        if (parts.buzzer) {
            view.append('<button type="button" id="db_simulator_mute"></button>');
            this.showMuteButton();
        }

        const components = $('<div id="sim_components"></div>');
        components.append('<div id="sim_sonar" class="sim_sonar"></div>');
        components.append('<div id="sim_sonar_distance" class="sim_sonar_distance"></div>');
        components.append('<div id="sim_sonar_input"></div>');
        view.append(components);

        if (this.useSonarSlider) {
            this.sonarSlider = new Slider('board_sonar', 'sim_sonar_input', 0, 200, 0, 'Sonar ' + DwengoUI.t('simulator.distance') + ':', '', ' cm', 'board_sonar_slider', true);

            this.sonarSlider.oncommit = (value) => {
                this.sonarDistance = value;
                this.sonarInputChanged = true;
            };
        } else {
            // The scenario sets the distance (the robot at the wall): it is only shown here.
            const label = 'Sonar ' + DwengoUI.t('simulator.distance');
            $('#sim_sonar_input').append($('<input type="text" id="sonar_input" size="3" name="sim_sonar_input" readonly tabindex="-1" value="0" class="sonar_readonly_input">').attr('aria-label', label)).append('&nbsp;cm');
        }

        // The parts this board has built in.
        if (parts.led13) {
            $('#sim_board').append('<div class="sim_light sim_light_off" id ="sim_light_13" role="img"></div>');
        }
        if (parts.lcd) {
            $('#sim_board').append($('<div id="sim_lcds" role="group"></div>').attr('aria-label', DwengoUI.t('simulator.lcd')));
            for (let row = 0; row < parts.lcd.rows; row++) {
                $('#sim_lcds').append('<div class="sim_lcd" id="sim_lcd_row' + row + '"></div>');
            }
        }
        if (parts.leds.length > 0) {
            // LED 0 is the one on the right.
            $('#sim_board').append('<div id="sim_lights"></div>');
            for (let i = parts.leds.length - 1; i >= 0; i--) {
                $('#sim_lights').append('<div class="sim_light sim_light_off" id ="sim_light_' + i + '" role="img"></div>');
            }
        }
        if (parts.rgbLed) {
            $('#sim_board').append('<div class="sim_rgb_led sim_rgb_led_off" id="sim_rgb_led" role="img"></div>');
        }
        if (parts.buttons) {
            // The reset button is drawn and does nothing.
            $('#sim_board').append('<div id="sim_button_reset" class="sim_button" aria-hidden="true"></div>');
            // In the order of a keyboard's Tab key: north, west, centre, east, south.
            $('#sim_board').append('<div id="sim_buttons"></div>');
            for (const letter of ["N", "W", "C", "E", "S"]) {
                $('#sim_buttons').append($('<button type="button" class="sim_button" aria-pressed="false"></button>')
                    .attr('id', 'sim_button_' + letter)
                    .attr('aria-label', DwengoUI.t('simulator.button') + ' ' + letter)
                    .attr('title', DwengoUI.t('simulator.button') + ' ' + letter));
            }
        }
        this.labelLights();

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
        // And for the keyboard: Space or Enter holds a button down as long as the key is down.
        buttons.on('keydown', (event) => {
            if (event.key !== ' ' && event.key !== 'Enter') {
                return;
            }
            event.preventDefault(); // no scroll, and no click of the button itself
            if (event.repeat) {
                return;
            }
            const index = ButtonMap.mapButtonIdToIndex(event.currentTarget.id);
            if (this.getIsSimulationPaused()) {
                this.setButton(index, this.inputsState.buttons[index] === 1 ? 0 : 1);
                return;
            }
            this.keyHeldButton = index;
            this.setButton(index, 0);
        });
        const releaseKey = (event) => {
            const index = ButtonMap.mapButtonIdToIndex(event.currentTarget.id);
            if (this.keyHeldButton === index && (event.type === 'blur' || event.key === ' ' || event.key === 'Enter')) {
                this.keyHeldButton = null;
                this.setButton(index, 1);
            }
        };
        buttons.on('keyup', releaseKey);
        buttons.on('blur', releaseKey);

        $('#db_simulator_mute').on("click", () => {
            this.muteClickHandler();
        });

        this.watchSize(view[0], frame[0]);
    }

    /**
     * Makes the picture as large as its pane allows, now and whenever the pane changes size. The
     * sonar goes next to the picture or under it, whichever leaves the larger picture.
     */
    watchSize(view, frame) {
        const fit = () => {
            const width = view.clientWidth - 2 * VIEW_PADDING;
            const height = view.clientHeight - 2 * VIEW_PADDING;
            if (width <= 0 || height <= 0) {
                return; // not laid out (yet): the style sheet's size holds
            }
            // The room the sonar takes, next to the picture or under it.
            const side = Math.max(110, Math.min(170, width * 0.24));
            const sonarWidth = this.showsSonar ? side + VIEW_GAP : 0;
            const sonarHeight = this.showsSonar ? SONAR_HEIGHT + VIEW_GAP : 0;
            const beside = Math.min(width - sonarWidth, height / BOARD_PICTURE_RATIO);
            const below = Math.min(width, (height - sonarHeight) / BOARD_PICTURE_RATIO);
            const size = Math.round(Math.max(BOARD_MIN_WIDTH, Math.min(BOARD_MAX_WIDTH, Math.max(beside, below))));
            view.classList.toggle('sim_board_beside', beside >= below);
            view.style.setProperty('--sim-side-width', side + 'px');
            frame.style.width = size + 'px';
            // The text of the LCD is as large as 16 letters fit its screen.
            frame.style.setProperty('--sim-board-width', size + 'px');
        };
        fit();
        if (typeof ResizeObserver !== 'undefined') {
            this.resizeObserver = new ResizeObserver(fit);
            this.resizeObserver.observe(view);
        }
    }

    stopWatchingSize() {
        if (this.resizeObserver) {
            this.resizeObserver.disconnect();
            this.resizeObserver = null;
        }
    }

    /** The scenario with this picture is left: nothing of it stays behind. */
    destroy() {
        this.stopWatchingSize();
        this.stopSound();
        this.keyHeldButton = null;
    }

    /** Gives every light its name and its state, for a screen reader. */
    labelLights() {
        for (const element of document.querySelectorAll('#sim_board .sim_light')) {
            this.labelLight(element, element.classList.contains('sim_light_on'));
        }
        const rgb = document.getElementById('sim_rgb_led');
        if (rgb) {
            this.labelLight(rgb, rgb.classList.contains('sim_rgb_led_on'));
        }
    }

    labelLight(element, on) {
        const name = element.id === 'sim_rgb_led'
            ? DwengoUI.t('simulator.rgbled')
            : DwengoUI.t('simulator.led') + ' ' + element.id.replace('sim_light_', '');
        const label = name + ': ' + DwengoUI.t(on ? 'simulator.lightOn' : 'simulator.lightOff');
        if (element.getAttribute('aria-label') !== label) {
            element.setAttribute('aria-label', label);
        }
    }

    /** Shows on the sound button whether the buzzer is heard. */
    showMuteButton() {
        const button = document.getElementById('db_simulator_mute');
        if (!button) {
            return;
        }
        button.className = this.muted ? "fas fa-volume-mute" : "fas fa-volume-up";
        button.setAttribute('aria-pressed', String(!this.muted));
        button.setAttribute('aria-label', DwengoUI.t('simulator.buzzerSound'));
        button.title = DwengoUI.t('simulator.buzzerSound');
    }

    /** Presses (0) or releases (1) a board button, and shows it at once. */
    setButton(index, state) {
        this.inputsState.buttons[index] = state;
        this.showButton(document.getElementById(ButtonMap.mapIndexToButtonId(index)), state === 0);
    }

    showButton(element, pushed) {
        if (element) {
            element.className = pushed ? "sim_button sim_button_pushed" : "sim_button";
            element.setAttribute('aria-pressed', String(pushed));
        }
    }

    muteClickHandler(setMute = false) {
        if (this.audiocontext == null){
            this.initAudioContext();
        }
        if (this.muted && !setMute){
            this.muted = false;
            if (this.getIsSimulationRunning()) {
                this.updateSound(this.boardFrequency);
            }
        }else{
            this.muted = true;
            this.stopSound();
        }
        this.showMuteButton();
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
        if (!this.showsSonar || !this.hasProgram() || distance <= -1){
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

        const parts = this.definition.parts;

        // Play audio on the buzzer
        this.updateSound((parts.buzzer && board.getTonePlaying()) || this.extraFrequency);

        // Update the button view
        for (let i = 0 ; i < 5 ; i++){
            this.showButton(document.getElementById(ButtonMap.mapIndexToButtonId(i)), board.getButtonState(i) === 0);
        }

        // Turn lcd backlight on or off.
        const lcd = document.getElementById("sim_lcds");
        if (lcd) {
            lcd.classList.toggle("on", board.getBackLightStatus() == 1);
        }

        // The text of the screen. A space is as wide as a letter, so the columns stay in line.
        for (let row = 0 ; row < (parts.lcd ? parts.lcd.rows : 0) ; ++row){
            const element = document.getElementById('sim_lcd_row' + row);
            const text = String(board.getLcdContent(row)).replace(/ /g, '\u2007');
            if (element && element.textContent !== text) {
                element.textContent = text;
            }
        }

        // The LEDs: how bright each is, from the share of the time it was on in the last step.
        for (let i = 0; i < parts.leds.length; i++) {
            this.showLed(document.getElementById('sim_light_' + i), board.getLedBrightness(i));
        }
        this.showLed(document.getElementById('sim_light_13'), board.getLedBrightness(8));
        this.showRgbLed(board.getRgbLed());
    }
     
}

export default DwenguinoBoardSimulation;