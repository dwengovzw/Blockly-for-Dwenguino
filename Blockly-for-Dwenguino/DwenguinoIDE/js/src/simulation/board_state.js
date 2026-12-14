import ButtonMap from "./button_map.js";

/**
 * This class is used as a datastructure to save the state of the simulated Dwenguino board.
 */
class BoardState {
    /**
     * The errors a program can cause on the board. The text is what the runner gets; the
     * controls translate it for the user (simulation_controls_controller.js).
     */
    static errors = {
        lcdRow: "LCD row does not exist",
        motorNumber: "Motor does not exist",
        backlight: "Backlight is on or off",
    };

    pins = new Array(44);
    pinMapping = {};
    lcdContent = new Array(2);
    /**
     * The distance the scenario's own sonar measures (the slider next to the board, the robot at
     * the wall), or null for a scenario without one. It is not tied to pins: the program reads it
     * on whichever pins its sonar block names.
     */
    scenarioSonarDistance = null;

    constructor(){
        // Map pin numbers to simulated pin indexes
        for (let i = 0 ; i < 50 ; ++i){
            this.pinMapping[i + ""] = i;
        }

        // Map analog pin names to simulated pin indexes
        for (let i = 0 ; i < 8 ; ++i){
            this.pinMapping["A" + i] = 24 + i;
        }
        // Map switch names to corresponding switch numbers
        this.pinMapping["SW_N"] = 16;
        this.pinMapping["SW_E"] = 17;
        this.pinMapping["SW_S"] = 18;
        this.pinMapping["SW_W"] = 19;
        this.pinMapping["SW_C"] = 47;
        // Map BUZZER pin name to number
        this.pinMapping["BUZZER"] = 46;
        // Map backlight pin
        this.pinMapping["LCD_BACKLIGHT"] = 20;
        // Motor pin mappings: normally uses 2 pins but simulated by one 
        // since it cannot interfere with other connections since not exposed on external connector
        this.pinMapping["DC_MOTOR_1"] = 44;
        this.pinMapping["DC_MOTOR_2"] = 45;
        // Same for servo motors
        this.pinMapping["SERVO_MOTOR_1"] = 40;
        this.pinMapping["SERVO_MOTOR_2"] = 41;
        this.pinMapping["SERVO_MOTOR_3"] = 19;
        this.pinMapping["SERVO_MOTOR_4"] = 18;
        this.pinMapping["SERVO_MOTOR_5"] = 17;
        this.pinMapping["SERVO_MOTOR_6"] = 16;
        // Same for leds, only save the index of the first LED, rest is after
        for (let i = 0 ; i < 8 ; ++i){
            this.pinMapping["LED" + i] = 32 + i;
        }
        
        // In case built-in components are directly programmed on the pins
        /*for (let i = 33 ; i < 45 ; i++){
            this.pinMapping[i + ""] = i;
        }*/

        this.pinMapping["LED13"] = 13;
        this.pinMapping["SOUND_1"] = 28;
        this.pinMapping["SONAR_1_TRIG"] = 25;
        this.pinMapping["SONAR_1_ECHO"] = 24;
        this.pinMapping["SONAR_2_TRIG"] = 27;
        this.pinMapping["SONAR_2_ECHO"] = 26;
        this.pinMapping["SERVO_1"] = 40;
        this.pinMapping["SERVO_2"] = 41;
        this.pinMapping["SERVO_3"] = 19;
        this.pinMapping["SERVO_4"] = 18;
        this.pinMapping["SERVO_5"] = 17;
        this.pinMapping["SERVO_6"] = 16;
        this.pinMapping["RGB_1_R"] = 11;
        this.pinMapping["RGB_1_G"] = 14;
        this.pinMapping["RGB_1_B"] = 15;
        this.pinMapping["RGB_2_R"] = 30;
        this.pinMapping["RGB_2_G"] = 29;
        this.pinMapping["RGB_2_B"] = 28;
        this.pinMapping["RGB_3_R"] = 27;
        this.pinMapping["RGB_3_G"] = 26;
        this.pinMapping["RGB_3_B"] = 25;
        this.pinMapping["MATRIX_1_D"] = 2;
        this.pinMapping["MATRIX_1_CS"] = 10;
        this.pinMapping["MATRIX_1_CLK"] = 13;
    
        this.lcdContent[0] = " ".repeat(16);
        this.lcdContent[1] = " ".repeat(16);

        this.resetBoard();
    }

    resetBoard(){
        this.lcdContent = new Array(2);
        this.lcdContent[0] = " ".repeat(16);
        this.lcdContent[1] = " ".repeat(16);

        for (let i = 0 ; i < 24 ; ++i){
            this.pins[this.pinMapping[i + ""]] = 0;
        }

        for (let i = 0 ; i < 8 ; ++i){
            this.pins[this.pinMapping["A" + i]] = 0;
        }

        this.pins[this.pinMapping["LCD_BACKLIGHT"]] = 0;
        // Set no frequency playing on BUZZER
        this.pins[this.pinMapping["BUZZER"]] = 0;
        
        //Set servo angles to 0 and DC speeds to 0
        this.pins[this.pinMapping["DC_MOTOR_1"]] = 0;
        this.pins[this.pinMapping["DC_MOTOR_2"]] = 0;
        this.pins[this.pinMapping["SERVO_MOTOR_1"]] = 0;
        this.pins[this.pinMapping["SERVO_MOTOR_2"]] = 0;
        // Turn leds off
        for (let i = 0 ; i < 8 ; ++i){
            this.pins[this.pinMapping["LED0"] + i] = 0;
        }
        // Turn led 13 off
        this.pins[this.pinMapping["LED13"]] = 0;
        // Set buttons to default on state
        this.pins[this.pinMapping["SW_N"]] = 1;
        this.pins[this.pinMapping["SW_E"]] = 1;
        this.pins[this.pinMapping["SW_S"]] = 1;
        this.pins[this.pinMapping["SW_W"]] = 1;
        this.pins[this.pinMapping["SW_C"]] = 1;
        if (this.scenarioSonarDistance !== null) {
            this.scenarioSonarDistance = 0;
        }
    }

    setTonePlaying(tone){
        this.setTonePlayingOnPin(tone, "BUZZER");
    }

    getTonePlaying(){
        return this.getTonePlayingOnPin("BUZZER");
    }

    setTonePlayingOnPin(tone, pinName){
        this.pins[this.pinMapping[pinName]] = tone;
    }

    getTonePlayingOnPin(pinName){
        return this.pins[this.pinMapping[pinName]];
    }


    setLcdContent(line, text){
        let textForLine = text;
        if (line < 0 || line > 1){
            return; // Not on the screen
        }
        if (text.length > 16){
            // Drop part of text if too long
            textForLine = text.substr(0, 16);
        }
        this.lcdContent[line] = textForLine;
    }

    getLcdContent(line){
        if (line < 0 || line > 1){
            throw new Error(BoardState.errors.lcdRow);
        }
        return this.lcdContent[line];
    }

    setBacklight(status){
        if (status == 1 || status == 0){
            this.pins[this.pinMapping["LCD_BACKLIGHT"]] = status;
        } else {
            throw new Error(BoardState.errors.backlight);
        }
    }

    getBackLightStatus(){
        return this.pins[this.pinMapping["LCD_BACKLIGHT"]];
    }

    setServoAngle(servoNr, angle){
        this.pins[this.pinMapping["SERVO_MOTOR_" + servoNr]] = angle;
    }

    getServoAngle(servoNr){
        return this.pins[this.pinMapping["SERVO_MOTOR_" + servoNr]];
    }

    setMotorSpeed(motorNr, speed){
        if (motorNr != 1 && motorNr != 2){
            throw new Error(BoardState.errors.motorNumber);
        }
        this.pins[this.pinMapping["DC_MOTOR_" + motorNr]] = Math.max(-255, Math.min(255, speed));
    }

    getMotorSpeed(motorNr){
        if (motorNr != 1 && motorNr != 2){
            throw new Error(BoardState.errors.motorNumber);
        }
        return this.pins[this.pinMapping["DC_MOTOR_" + motorNr]];
    }

    setLedState(index, state){
        if (index == 8){
            this.pins[this.pinMapping["LED13"]] = state; 
        } else {
            this.pins[this.pinMapping["LED" + index]] = state;
        }
    }

    getLedState(index){
        if (index == 8){
            return this.pins[this.pinMapping["LED13"]]; 
        } else {
            return this.pins[this.pinMapping["LED" + index]];
        }
    }

    setButtonState(index, state){
        let switchName = ButtonMap.mapIndexToButtonPinName(index);
        this.pins[this.pinMapping[switchName]] = state
    }

    getButtonState(index){
        let switchName = ButtonMap.mapIndexToButtonPinName(index);
        return this.pins[this.pinMapping[switchName]];
    }

    /** For a sonar that is connected to pins of its own (a part of the social robot). */
    setSonarDistance(trigPin, echoPin, dist){
        this.setIoPinState(trigPin, dist);
        this.setIoPinState(echoPin, dist);
    }

    /**
     * What a sonar block with these pins reads: the scenario's own sonar when it has one, else
     * the sonar part that is connected to the echo pin.
     */
    getSonarDistance(trigPin, echoPin){
        if (this.scenarioSonarDistance !== null) {
            return this.scenarioSonarDistance;
        }
        return this.getIoPinState(echoPin);
    }

    /** @param {number | null} dist - the distance in cm, or null when the scenario has no sonar */
    setScenarioSonarDistance(dist){
        this.scenarioSonarDistance = dist;
    }

    /** @returns {number} the distance of the scenario's own sonar in cm; 0 when it has none */
    getScenarioSonarDistance(){
        return this.scenarioSonarDistance === null ? 0 : this.scenarioSonarDistance;
    }

    setIoPinState(pinName, state){
        // Convert pin name to string
        let index = pinName + "";
        this.pins[this.pinMapping[index]] = state;
    }

    getIoPinState(pinName){
        // Convert pin name to string
        let index = pinName + "";
        return this.pins[this.pinMapping[index]];
    }

    isPWMPin(pinName){
        let index = pinName + "";
        let pin = this.pinMapping[index];
        if(pin == 15 || pin == 14 || pin == 11 || pin == 6 || pin == 5 || pin == 3){
            return true;
        } else {
            return false;
        }
    }

    setAnalogIoPinState(pinName, value){
        /*if (!`${pinName}`.startsWith("A")){
            throw new Error("Not a valid analog pin name!")
        }*/
        this.setIoPinState(pinName, value);
    }

    getAnalogIoPinState(pinName){
        /*if (!`${pinName}`.startsWith("A")){
            throw new Error("Not a valid analog pin name!")
        }*/
        return this.getIoPinState(pinName);
    }

    getPinMapping(){
        return this.pinMapping;
    }
}

export default BoardState;