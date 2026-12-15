/**
 * The functions of the board that a program can call: the code behind the blocks, in the
 * simulator. A new block of the board gets its function here.
 *
 * A scenario can add functions of its own (the colour sensor of the conveyor): its manifest
 * names them and its folder holds them (scenario/scenario.ts). The program can call every one of
 * them in every scenario; in another scenario than its own a function does nothing, and the user
 * is told.
 */
import { isOffered } from "./scenario_registry.ts";

/** Functions of the sandbox that are not for the program: the simulator calls them itself. */
const NOT_FOR_THE_PROGRAM = ["constructor", "setCurrentScenario", "programFunctions"];

class SimulationSandbox {
  boardState = null;
  /** The functions the scenario that is shown adds, by name. */
  scenarioFunctions = {};
  /** Every function a scenario adds, with the manifest of that scenario. */
  scenarioFunctionOwners = new Map();

  /**
   * @param {import("./board_state.ts").default} boardState
   * @param {Map<string, import("../scenario/scenario.ts").ScenarioManifest>} [scenarioFunctionOwners] -
   *   every function a scenario adds, with its scenario (scenario_registry.ts)
   */
  constructor(boardState, scenarioFunctionOwners = new Map()) {
    this.boardState = boardState;
    this.scenarioFunctionOwners = scenarioFunctionOwners;
  }

  /**
   * The functions the program can call, as DwenguinoSimulation.name(...): every function of this
   * class but the ones in NOT_FOR_THE_PROGRAM, and every function a scenario adds. The program
   * gets these functions and nothing else of this object. A wait is not among them: the runner
   * does that itself (program_runner.ts).
   * @returns {Record<string, Function>} the functions by name
   */
  programFunctions() {
    const functions = {};
    for (const name of Object.getOwnPropertyNames(SimulationSandbox.prototype)) {
      if (!NOT_FOR_THE_PROGRAM.includes(name) && !name.startsWith("_") && typeof this[name] === "function") {
        functions[name] = this[name].bind(this);
      }
    }
    for (const name of this.scenarioFunctionOwners.keys()) {
      if (functions[name]) {
        throw new Error(`A scenario cannot add the function ${name}: the board has it`);
      }
      functions[name] = (...args) => this._callScenario(name, args);
    }
    return functions;
  }

  /**
   * Another scenario is shown.
   * @param {Record<string, Function>} [functions] - the functions it adds for the program
   */
  setCurrentScenario(functions = {}) {
    this.scenarioFunctions = functions;
  }

  /**
   * Calls a function of a scenario. In another scenario it does nothing and gives 0; the user
   * is told which scenario the block is for, or that it has none the user can choose.
   */
  _callScenario(name, args) {
    const own = this.scenarioFunctions[name];
    if (typeof own === "function") {
      return own(...args);
    }
    const owner = this.scenarioFunctionOwners.get(name);
    // A scenario that is hidden on this site is not named: the user could not choose it.
    this.boardState.addNote({ id: "otherScenario", scenario: owner && isOffered(owner) ? owner.name : null });
    return 0;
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
    const value = this.boardState.inputAnalog(pin);
    return typeof value === "boolean" ? Number(value) : value;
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

  /**
   * Reads the pin state for the button on the given pin.
   * @param {Integer} pin 
   */
  readButtonValue(pin) {
    return this._read(pin);
  };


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
