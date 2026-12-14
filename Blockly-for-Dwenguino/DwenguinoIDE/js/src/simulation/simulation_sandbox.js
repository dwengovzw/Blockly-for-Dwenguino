import DwenguinoSimulationScenarioConveyor from "../scenario/conveyor/dwenguino_simulation_scenario_conveyor.js";
import PlotterConstants from "../scenario/plotter/plotter_constants.js"
import { DisplayDataTypesEnum, SocialRobotLedMatrix } from "../scenario/socialrobot/components/ledmatrix.js"

/**
 * Contains all the functions that can be executed by the code that was created by the students.
 * Block translations can use these functions. If extra bocks are added, this is the place to add the 
 * code behind those blocks.
*/
/** Functions of the sandbox that are not for the program: the simulator calls them itself. */
const NOT_FOR_THE_PROGRAM = ["constructor", "setCurrentScenario", "programFunctions", "update"];

class SimulationSandbox {
  boardState = null;
  currentScenario = null;
  constructor(boardState) {
    this.boardState = boardState;
  }

  /**
   * The functions the program can call, as DwenguinoSimulation.name(...): every function of this
   * class but the ones in NOT_FOR_THE_PROGRAM. The program gets these functions and nothing else of
   * this object. A wait is not among them: the runner does that itself (program_runner.ts).
   * @returns {Record<string, Function>} the functions by name, each bound to this sandbox
   */
  programFunctions() {
    const functions = {};
    for (const name of Object.getOwnPropertyNames(SimulationSandbox.prototype)) {
      if (!NOT_FOR_THE_PROGRAM.includes(name) && !name.startsWith("_") && typeof this[name] === "function") {
        functions[name] = this[name].bind(this);
      }
    }
    return functions;
  }

  setCurrentScenario(scenario){
    this.currentScenario = scenario;
  }

  /** @returns {boolean} true when the board has an LCD; else the user is told that it has none */
  _hasLcd() {
    if (this.boardState.has("lcd")) {
      return true;
    }
    this.boardState.addNote({ id: "missingPart", part: "lcd" });
    return false;
  }

  /** @returns {number} 1 for high, on or true; 0 for anything else */
  _level(state) {
    return state === "HIGH" || (state !== "LOW" && Number(state)) ? 1 : 0;
  }

  /** @returns what a part put on a pin, as the number a program compares with */
  _read(pin) {
    const value = this.boardState.input(pin);
    return typeof value === "boolean" ? Number(value) : value;
  }

  /** Clears the LCD: every row gets spaces. */
  clearLcd() {
    if (!this._hasLcd()) {
      return;
    }
    for (let i = 0; i < this.boardState.lcdRows; i++) {
      this.writeLcd(" ".repeat(16), i, 0);
    }
  }

  /**
   * Writes text on the LCD, on the given row and from the given column on.
   * @param {string} text - the text to write
   * @param {number} row - 0 or 1. As in the board's library, a row that does not exist is the
   *   last row; the user is told.
   * @param {number} column - 0 to 15: where the text starts on the row
   */
  writeLcd(text, row, column) {
    if (!this._hasLcd()) {
      return;
    }
    const rows = this.boardState.lcdRows;
    row = Number(row);
    if (!(row >= 0 && row < rows)) {
      this.boardState.addNote({ id: "lcdRow", row: row, rows: rows });
      row = rows - 1;
    }
    text = String(text);
    // Turn on lcd backlight
    this.boardState.setBacklight(1);
    // replace text in current content (if text is hello and then a is written this gives aello)
    let existingText = this.boardState.getLcdContent(row).substr(0, column);
    let spaces = 0;
    if (existingText.length < column){
      spaces = column - existingText.length;
    }
    let textAfter = this.boardState.getLcdContent(row).substr(text.length + column, 16);  // Get existing text after new text and keep it on the screen.
    text = existingText + " ".repeat(spaces) + text.substring(0, 16 - column) + textAfter;

    text = text.substring(0, 16); // remove content outside the lcd screen.
    
    this.boardState.setLcdContent(row, text);

  }

  /**
   * Makes a pin high or low.
   * @param {string} pin - the name of the pin, such as D13, LED3 or SW_N
   * @param {number} state - 1 for high, 0 for low
   */
  digitalWrite(pin, state) {
    this.boardState.output(pin, "level", this._level(state));
  }

  /**
   * Puts a value between off and on on a pin. A pin without PWM is low below 128 and high from
   * 128 on, as on the board.
   * @param {string} pin - the name of the pin
   * @param {number} value - 0 to 255
   */
  analogWrite(pin, value) {
    value = Math.max(0, Math.min(255, Number(value) || 0));
    if (this.boardState.isPWMPin(pin)) {
      this.boardState.output(pin, "pwm", value);
    } else {
      this.boardState.output(pin, "level", value >= 128 ? 1 : 0);
    }
  }

  /**
   * Reads a pin.
   * @param {string} pin - the name of the pin; for a button SW_N, SW_E, SW_S, SW_W or SW_C
   * @returns {number} for a button: 1 when it is not pressed, 0 when it is pressed
   */
  digitalRead(pin) {
    return this._read(pin);
  }

  /** Reads the value a part puts on a pin. */
  analogRead(pin) {
    return this._read(pin);
  }

  /**
   * Sets the eight LEDs at once.
   * @param {number} bin - one bit per LED: 0b00000001 turns LED 0 on, 0b11111111 all of them
   */
  setLeds(bin) {
    //Convert number to binary string
    bin = bin.toString(2);

    // Turn all leds off
    for (var i = 0; i < 8; i++) {
      this.boardState.setLedState(i, 0);
    }
    // Turn on the respective leds
    var diff = 8 - bin.length;
    if (diff < 0) {
      diff = 0
    }
    for (var i = 0; i < Math.min(bin.length, 8); i++) {
      this.boardState.setLedState(7-(diff + i), parseInt(bin[i]))
    }
  }

  /**
   * Plays a tone on a pin; the board's buzzer is on the pin BUZZER.
   * @param {string} pin - the name of the pin
   * @param {number} frequency - in Hz
   */
  tone(pin, frequency) {
    this.boardState.output(pin, "tone", Number(frequency) || 0);
  }

  /** Stops the tone on a pin. */
  noTone(pin) {
    this.boardState.output(pin, "tone", 0);
  }

  /**
   * Sets the servo on a servo connector of the board to an angle.
   * @param {number} channel - the connector: 1 or 2
   * @param {number} angle - between 0 and 180
   */
  servo(channel, angle) {
    this.boardState.setServoAngle(channel, Math.max(0, Math.min(180, angle)));
  }

  /**
   * Sets the servo on the given pin to an angle.
   * @param {string} pin - the name of the pin
   * @param {number} angle
   */
  servoWithPin(pin, angle) {
    this.boardState.output(pin, "servo", angle);
  }

  /**
   * Sets the continuous servo on the given pin to a speed.
   * @param {string} pin - the name of the pin
   * @param {number} speed
   */
  continuousServoWithPin(pin, speed) {
    this.boardState.output(pin, "servo", speed);
  }

  /**
   * Turns a motor at a speed.
   * @param {number} channel - motor 1 or 2
   * @param {number} speed - between -255 and 255
   */
  startDcMotor(channel, speed) {
    this.boardState.setMotorSpeed(channel, Math.max(-255, Math.min(255, speed)));
  }

  /**
   * The distance a sonar measures.
   * @param {string} trigPin - the name of the pin of its trigger
   * @param {string} echoPin - the name of the pin of its echo
   * @returns {number} the distance in cm
   */
  sonar(trigPin, echoPin) {
    return Math.round(this.boardState.sonar(trigPin, echoPin));
  }

  /** What a PIR sensor on this pin gives; 0 without one. */
  pir(trigPin) {
    return this._read(trigPin);
  }

  soundSensor(pin){
    return this._read(pin);
  }

  touchSensor(pin){
    return this._read(pin);
  }

  lightSensor(pin){
    return this._read(pin);
  }

  readButton(pin){
    return this._read(pin);
  }

  /**
   * Sets the colour of an RGB LED.
   * @param {Array<string>} pins - the names of its three pins: red, green, blue
   * @param {Array<number>} rgbColor - three values between 0 and 255
   */
  rgbLed(pins,rgbColor){
    this.analogWrite(pins[0], rgbColor[0]);
    this.analogWrite(pins[1], rgbColor[1]);
    this.analogWrite(pins[2], rgbColor[2]);
    return;
  }

  ledmatrixDisplaySegment(data){
    let dataObject = {
      "dataType" : DisplayDataTypesEnum.SEGMENT,
      "data" : data
    };
    this.boardState.output("MATRIX_1_D", "data", dataObject);
  }

  clearLedmatrixDisplaySegment(segment){
    let dataObject = {
      "dataType" : DisplayDataTypesEnum.SEGMENT,
      "data" : [segment, SocialRobotLedMatrix.getEmptyLedMatrix()[0]]
    };
    this.boardState.output("MATRIX_1_D", "data", dataObject);
  }

  clearLedmatrixDisplay(){
    let dataObject = {
      "dataType" : DisplayDataTypesEnum.DISPLAY,
      "data" : SocialRobotLedMatrix.getEmptyLedMatrix()
    };
    this.boardState.output("MATRIX_1_D", "data", dataObject);
  }

  stepmotorQueue = [];
  servoAngleQueue = [];
  colorQueue = [];
  // The drawing robot's motors and pen are on no pin of the board: the board keeps their values by name.
  stepperKeys = ["stepper0", "stepper1"];
  penPositionKeys = ["penX", "penY"];
  drawingActive = false;

  /**
   * 
   * @param {Number} channel The pin on which the stepper motor is connected.
   * @param {Number} direction The direction of the step positive = right, negative = left.
   */
  stepperMotorStep(channel, direction) {
    let step = (direction > 0) ? 1 : -1;
    // The block names the motors 33 and 34.
    const key = this.stepperKeys[Number(channel) - 33];
    if (key) {
      this.boardState.setScenarioValue(key, this.boardState.getScenarioValue(key) + step);
    }
  }

  stepMotorSteps(channel, steps) {
    for (let i = 0; i < Math.abs(steps); ++i) {
      this.stepperMotorStep(channel, steps);
    }
  }

  stepMotorsTo(increments) {
    let newPosition  = [0, 0];
    for (let i = 0 ; i < newPosition.length ; ++i){
      newPosition[i] = this.boardState.getScenarioValue(this.penPositionKeys[i]) + increments[i];
    }
    let steps = this.coordinatesToSteps(newPosition);
    for (let i = 0; i < steps.length; ++i) {
      this.boardState.setScenarioValue(this.stepperKeys[i], steps[i]);
    }
  }

  coordinatesToSteps(coords){
    let l1 = Math.sqrt(coords[0]**2 + coords[1]**2);
    let l2 = Math.sqrt(coords[1]**2 + (PlotterConstants.motorDistance - coords[0])**2);
    let steplength = 2*Math.PI*PlotterConstants.motorRadius/PlotterConstants.nrOfSteps;
    l1 /= steplength;
    l2 /= steplength;
    
    return [l1, l2]
  }

  drawRobotCheckPosition(position) {
    var sc = DwenguinoSimulation.currentScenario;
    if (position[0] < sc.paper.position.x || position[0] > sc.paper.position.x + sc.paper.width || position[1] < sc.paper.position.y || position[1] > sc.paper.position.y + sc.paper.height) {
      if (!window.stepMotorError) {
        alert(DwengoUI.t('bounds'));
        DwenguinoSimulation.handleSimulationStop();
        window.stepMotorError = true;
      }
    }
  };


  drawRobotLine(x, y, screenCoord) {
    if (screenCoord) { //if the coordinates are taken from the screen
      x += 20;
      y += 40;
    }

    // Find the starting position
    let currentPosition  = [0, 0];
    for (let i = 0 ; i < currentPosition.length ; ++i){
      currentPosition[i] = this.boardState.getScenarioValue(this.penPositionKeys[i]);
    }
    var pStart = currentPosition;

    // Find all the points between start and end
    let angle  = Math.atan((y - pStart[1])/(x - pStart[0]));
    let length = Math.sqrt((pStart[0] - x)**2 + (pStart[1] - y)**2);
    let xIncrement = Math.cos(angle);
    let yIncrement = Math.sin(angle);
    this.update(length, xIncrement, yIncrement);
    this.drawingActive = true;

  };

  update(stepsLeft, xIncrement, yIncrement){
    if (stepsLeft > 0){
      this.stepMotorsTo([xIncrement, yIncrement]);
      this.currentScenario.updateScenario(this.boardState);
      setTimeout(() => {this.update(stepsLeft-1, xIncrement, yIncrement)}, 30);
    }else{
      this.drawingActive = false;
    }
  }



  drawRobotLowerStylus() {
    this.boardState.setScenarioValue("stylus", 0);

  };

  drawRobotLiftStylus() {
    this.boardState.setScenarioValue("stylus", 90);

  };

  changeColor(color) {
    this.boardState.setScenarioValue("color", color);

  };


  /**
   * Set's the colors for the 5 leds on the ledstrip. This is only possible in the conveyor scenario.
   * If the color-value for a led is 0 or less than 0, the led is turned off.
   * @param {Array} colors - An array with the color-values for all 5 leds.
   */
  ledStrip(colors) {
    
    if (this.currentScenario instanceof DwenguinoSimulationScenarioConveyor) {  //DwenguinoSimulationScenarioConveyor
      for (let i = 0; i < colors.length; i++) { 
        if(colors[i] > 0) {
          var b = Math.trunc(colors[i] / 65536);
          var g = Math.trunc((colors[i] - b * 65536)/256);
          var r = Math.trunc((colors[i] - b * 65536 - g * 256));
          this.currentScenario.state.leds[i].on = true;
          this.currentScenario.state.leds[i].r = r;
          this.currentScenario.state.leds[i].g = g;
          this.currentScenario.state.leds[i].b = b;
        } else {
          this.currentScenario.state.leds[i].on = false;   
        }     
      }
    }
  };

  /**
   * Get the color of the RGB color sensor on the given pin. This is only possible in the conveyor scenario.
   * @param {Integer} pin 
   */
  rgbColorSensor(pin) {
    if (this.currentScenario instanceof DwenguinoSimulationScenarioConveyor) { 
      var col = this.currentScenario.getColorSensorOnPin(pin);
      return col[0] + 256* col[1] + 65536 * col[2];
    }
    return 0;
  };


  /**
   * Reads the pin state for the button on the given pin.
   * @param {Integer} pin 
   */
  readButtonValue(pin) {
    return this._read(pin);
  };


  /**
   * Returns true if both colors are similar. For the colors to be similar, 
   * all 3 RGB-values need to be around the same value (within a range defined by diff);
   * @param {Integer} colA - The first color-value
   * @param {Integer} colB - The second color-value
   * @param {Integer} diff - The max difference between the RGB-values for both colors.
   * @returns 
   */
  areColorsSimilar(colA, colB, diff){
    var bA = Math.trunc(colA / 65536);
    var gA = Math.trunc((colA - bA * 65536)/256);
    var rA = Math.trunc(colA - bA * 65536 - gA * 256);

    var bB = Math.trunc(colB / 65536);
    var gB = Math.trunc((colB - bB * 65536)/256);
    var rB = Math.trunc(colB - bB * 65536 - gB * 256);

    return Math.abs(bA - bB) <= diff && Math.abs(gA - gB) <= diff && Math.abs(rA - rB) <= diff
  }

  /**
   * Set the seed for the seeded pseudo-random number generator.
   * Uses a simple mulberry32 algorithm so results are reproducible.
   * @param {number} seed
   */
  setRandomSeed(seed) {
    this._randomSeed = seed | 0;
  }

  /** Seeded PRNG (mulberry32). Returns a float in [0, 1). */
  _seededRandom() {
    let t = (this._randomSeed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  mathRandomInt(a, b) {
    if (a > b) {
      // Swap a and b to ensure a is smaller.
      var c = a;
      a = b;
      b = c;
    }
    var rand = this._randomSeed !== undefined ? this._seededRandom() : Math.random();
    return Math.floor(rand * (b - a + 1) + a);
  }

}



export default SimulationSandbox;
