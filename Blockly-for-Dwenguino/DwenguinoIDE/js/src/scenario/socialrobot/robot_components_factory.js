import SimulationCanvasRenderer from "./simulation_canvas_renderer.js"
import { EVENT_NAMES } from "../../logging/event_names.js"

import { CostumesEnum } from "./components/base_servo.js"
import { SocialRobotServo } from "./components/servo.js"
import { SocialRobotContinuousServo } from "./components/continuous_servo.js"
import { SocialRobotLed } from "./components/led.js"
import { SocialRobotLcd } from "./components/lcd.js"
import { SocialRobotSonar } from "./components/sonar.js"
import { SocialRobotPir } from "./components/pir.js"
import { SocialRobotSoundSensor } from "./components/sound_sensor.js"
import { SocialRobotLightSensor } from "./components/light_sensor.js"
import { SocialRobotRgbLed } from "./components/rgbled.js"
import { SocialRobotTouchSensor } from "./components/touch_sensor.js"
import { SocialRobotButton } from "./components/button.js"
import { SocialRobotLedMatrix } from "./components/ledmatrix.js"
import { SocialRobotLedMatrixSegment } from "./components/ledmatrix_segment.js"
import { SocialRobotBuzzer } from "./components/buzzer.js"
import BoardState from "../../simulation/board_state.js"
import { usedSlots, chooseFreePins } from "./default_pins.js"

/** The board's pin number for each pin name. */
const PIN_MAPPING = new BoardState().getPinMapping();
const slotOf = (pin) => PIN_MAPPING[pin + ""];

export { TypesEnum as TypesEnum, RobotComponentsFactory }

/**
 * The supported robot component types
 * @readonly
 * @enum {string}
 */
const TypesEnum = {
  SERVO: 'servo',
  CONTINUOUSSERVO: 'continuousservo',
  LED: 'led',
  RGBLED: 'rgbled',
  LEDMATRIX: 'ledmatrix',
  LEDMATRIXSEGMENT: 'ledmatrixsegment',
  TOUCH: 'touch',
  PIR: 'pir',
  SONAR: 'sonar',
  LCD: 'lcd',
  SOUND: 'sound',
  LIGHT: 'light',
  BUTTON: 'button',
  BUZZER: 'buzzer',
};
Object.freeze(TypesEnum);

/**
 * This factory produces robot components of certain types.
 * @param {SocialRobot} robot 
 */
class RobotComponentsFactory {
  logger = null;
  simulation_container = null;
  robotConfigurationChangedListeners = [];
 
  /**
   * 
   * @constructs
   * @param {DwenguinoScenarioUtils} scenarioUtils 
   * @param {DwenguinoEventLogger} logger 
   * @param {EventBus} eventBus 
   */
  constructor(scenarioUtils, logger, eventBus) {
    this.logger = logger;
    this._eventBus = eventBus;
    this._robot = [];
    this._numberOfComponentsOfType = {};
    this.scenarioUtils = scenarioUtils;
    this.renderer = new SimulationCanvasRenderer();

    for (const [type, t] of Object.entries(TypesEnum)) {
      this._numberOfComponentsOfType[t] = 0;
    }
  }

  /**
   * Add state changed listener, should fire when state that should be saved in the users account changes.
   * @param {*} listener 
   */
  addRobotConfigurationChangedListener(listener){
    this.robotConfigurationChangedListeners.push(listener);
  }

  removeRobotConfigurationChangedListeners(){
    this.robotConfigurationChangedListeners = [];
  }

  /**
  * Fire the state changed event to all listeners.
  */
  fireRobotConfigurationChanged(){
    for (let listener of this.robotConfigurationChangedListeners){
        listener();
    }
  }

  /***
   * @param { JQuery<HTMLElement> } simulation_container
   */
  setSimulationContainer(simulation_container){
    this.simulation_container = simulation_container;
  }
/**
 * Sets the state of the simulation
 * @param {*} isSimulationRunning true or false depending on if simulation is running or not.
 */
  setIsSimulationRunning(isSimulationRunning){
    for(var i = 0; i < this._robot.length; i++){
      this._robot[i].setIsSimulationRunning(isSimulationRunning);
    }
  }

  /**
   * 
   * @returns {RobotComponent[]} The array of RobotComponent objects in social robot scenario
   */
  getRobot(){
    return this._robot;
  }

  /**
   * Resets all social robot components to their initial state.
   */
  resetSocialRobot(){
    for(var i = 0; i < this._robot.length; i++){
      this._robot[i].reset();
    }
  }

  /**
   * The pins for a new part: the first of its preferred pins that no other part uses, or else
   * the first free pins it can be connected to (default_pins.js).
   * @param {RobotComponent} component - the new part, not yet added to the robot
   * @param {string[]} names - the names of its pins
   * @param {Array<Array<string | number>>} preferred - sets of pins in order of preference
   */
  freePins(component, names, preferred) {
    return chooseFreePins(names, preferred, component.getAllPossiblePins(), usedSlots(this._robot, slotOf), slotOf);
  }

  /**
   * Takes back what a part that could not be made left behind, so that the next part gets the
   * right number.
   * @param {TypesEnum} type
   * @param {number} count - the number of parts of this type before the attempt
   * @param {number} robotLength - the number of parts of the robot before the attempt
   */
  forgetFailedComponent(type, count, robotLength) {
    for (const component of this._robot.splice(robotLength)) {
      try {
        component.removeHtml();
      } catch (e) {
        // it was not on the page yet
      }
    }
    if (type in this._numberOfComponentsOfType) {
      this._numberOfComponentsOfType[type] = count;
    }
  }

  /** @returns {number} how many parts of this type the robot has */
  getNumberOf(type) {
    return this._numberOfComponentsOfType[type];
  }

  /**
   * Remove all social robot components from the scenario.
   */
  removeAllSocialRobotComponents(){
    let rbCopy = this._robot.slice();
    for(var i = 0; i < rbCopy.length; i++){
      this.removeRobotComponentWithTypeAndId(rbCopy[i].getType(), rbCopy[i].getId());
    }
    this.fireRobotConfigurationChanged();
  }

  /**
   * Update the state and other properties of the robot components when an update of
   * the Dwenguino Boardstate is received.
   * @param {BoardState} dwenguinoState 
   */
  updateScenarioState(dwenguinoState){
    for(var i = 0; i < this._robot.length; i++){
      let type = this._robot[i].getType();
      let pin = 0;
      let state = 0;
      switch (type) {
        case TypesEnum.SERVO:
          pin = this._robot[i].getPin();
          if(this._robot[i].getAngle() != dwenguinoState.getIoPinState(pin)){
            this._robot[i].setPrevAngle(this._robot[i].getAngle());
            this._robot[i].setAngle(dwenguinoState.getIoPinState(pin));
          }
          break;
        case TypesEnum.CONTINUOUSSERVO:
          pin = this._robot[i].getPin();
          if(this._robot[i].getSpeed() != dwenguinoState.getIoPinState(pin)){
            this._robot[i].setPrevSpeed(this._robot[i].getSpeed());
            this._robot[i].setSpeed(dwenguinoState.getIoPinState(pin));
          }
          this._robot[i].startInnerLoop();
          break;
        case TypesEnum.LED:
          pin = this._robot[i].getPin();
          this._robot[i].setState(dwenguinoState.getIoPinState(pin));  
          break;
        case TypesEnum.RGBLED:
          let redPin = this._robot[i].getPin(SocialRobotRgbLed.pinNames.redPin);
          let greenPin = this._robot[i].getPin(SocialRobotRgbLed.pinNames.greenPin); 
          let bluePin = this._robot[i].getPin(SocialRobotRgbLed.pinNames.bluePin);
          state = [dwenguinoState.getIoPinState(redPin), dwenguinoState.getIoPinState(greenPin), dwenguinoState.getIoPinState(bluePin)];
          this._robot[i].setState(state);
          break;
        case TypesEnum.LEDMATRIX:
          let dataPin = this._robot[i].getDataPin();
          state = dwenguinoState.getIoPinState(dataPin);
          this._robot[i].setState(state);
          break;
        case TypesEnum.LEDMATRIXSEGMENT:
          let segmentDataPin = this._robot[i].getDataPin();
          state = dwenguinoState.getIoPinState(segmentDataPin);
          this._robot[i].setState(state);
          break;
        case TypesEnum.TOUCH:
          pin = this._robot[i].getPin();
          if(this._robot[i].isStateUpdated()){
            dwenguinoState.setIoPinState(pin, this._robot[i].getState());
            this._robot[i]._stateUpdated = false;
          }
          break;
        case TypesEnum.BUTTON:
          pin = this._robot[i].getPin();
          if(this._robot[i].isStateUpdated()){
            dwenguinoState.setIoPinState(pin, this._robot[i].getState());
            this._robot[i]._stateUpdated = false;
          }
          break;
        case TypesEnum.PIR:
          pin = this._robot[i].getPin();
          if(this._robot[i].isStateUpdated()){
            dwenguinoState.setIoPinState(pin, this._robot[i].getState());
            this._robot[i]._stateUpdated = false;
          }
          break;
        case TypesEnum.SONAR:
          let echoPin = this._robot[i].getPin(SocialRobotSonar.pinNames.echoPin);
          let triggerPin = this._robot[i].getPin(SocialRobotSonar.pinNames.triggerPin);
          if(this._robot[i].isStateUpdated()){
            dwenguinoState.setIoPinState(echoPin, this._robot[i].getState());
            dwenguinoState.setIoPinState(triggerPin, this._robot[i].getState());
            this._robot[i]._stateUpdated = false;
          }
          break;
        case TypesEnum.LCD:
          this._robot[i].setState(dwenguinoState.getLcdContent(0), dwenguinoState.getLcdContent(1));
          break;
        case TypesEnum.SOUND:
          pin = this._robot[i].getPin(SocialRobotSoundSensor.pinNames.digitalPin);
          if(this._robot[i].isStateUpdated()){
            dwenguinoState.setIoPinState(pin, this._robot[i].getState());
            this._robot[i]._stateUpdated = false;
          }
          break;
        case TypesEnum.LIGHT:
          pin = this._robot[i].getPin();
          if(this._robot[i].isStateUpdated()){
            dwenguinoState.setIoPinState(pin, this._robot[i].getState());
            this._robot[i]._stateUpdated = false;
          }
          break;
        case TypesEnum.BUZZER:
           this._robot[i].setTone(dwenguinoState.getTonePlaying());

      }
    }
  }


  /**
   * Get the robot component in the simulation with a given type and id.
   * @param {TypesEnum} type 
   * @param {string} id 
   */
  getRobotComponentWithTypeAndId(type, id){
    for(let i = 0; i < this._robot.length; i++){
      if(this._robot[i].getType() == type && this._robot[i].getId() == id){
        return this._robot[i];
      }
    }
  }

  /**
   * Remove the robot component from the simulation with a given type and id.
   * @param {TypesEnum} type 
   * @param {string} id 
   */
  removeRobotComponentWithTypeAndId(type, id){
    let component = this.getRobotComponentWithTypeAndId(type, id);
    //component.reset();
    component.removeHtml();

    let remainingComponents = []
    for(let i = 0; i < this._robot.length; i++){
      if(this._robot[i].getType() == type && this._robot[i].getId() == id){
        this.decrementNumberOf(type);
      } else {
        remainingComponents.push(this._robot[i]);
      }
    }
    this._robot = remainingComponents;
    this.fireRobotConfigurationChanged();
  }
  
  /**
   * Add a new robot component with a certain type and a unique id to the social robot simulation. 
   * The robot component is instanciated with the default properties.
   * @param {TypesEnum} type 
   */
  addRobotComponent(type) {
    switch (type) {
      case TypesEnum.SERVO:
        this.addServo();
        break;
      case TypesEnum.CONTINUOUSSERVO:
        this.addContinuousServo();
        break;
      case TypesEnum.LED:
        this.addLed();
        break;
      case TypesEnum.RGBLED:
        this.addRgbLed();
        break;
      case TypesEnum.LEDMATRIX:
        this.addLedmatrix();
        break;
      case TypesEnum.LEDMATRIXSEGMENT:
        this.addLedmatrixSegment();
        break;  
      case TypesEnum.TOUCH:
        this.addTouchSensor();
        break;
      case TypesEnum.BUTTON:
        this.addButton();
        break;
      case TypesEnum.PIR:;
        this.addPir();
        break;
      case TypesEnum.SONAR:
        this.addSonar();
        break;
      case TypesEnum.LCD:
        this.addLcd();
        break;
      case TypesEnum.SOUND:
        this.addSoundSensor();
        break;
      case TypesEnum.LIGHT:
        this.addLightSensor();
        break;
      case TypesEnum.BUZZER:
        this.addBuzzer();
        break;
    }
    this.fireRobotConfigurationChanged();
  }

  /**
   * Remove the most recently created robot component of the specified type from the simulation.
   * @param {TypesEnum} type 
   */
  removeRobotComponent(type) {
    switch (type) {
      case TypesEnum.SERVO:
        this.removeServo();
        break;
      case TypesEnum.CONTINUOUSSERVO:
        this.removeContinuousServo();
        break;
      case TypesEnum.LED:
        this.removeLed();
        break;
      case TypesEnum.RGBLED:
        this.removeRgbLed();
        break;
      case TypesEnum.LEDMATRIX:
        this.removeLedmatrix();
        break;
      case TypesEnum.LEDMATRIXSEGMENT:
        this.removeLedmatrixSegment();
        break;
      case TypesEnum.TOUCH:
        this.removeTouchSensor();
        break;
      case TypesEnum.BUTTON:
        this.removeButton();
        break;
      case TypesEnum.PIR:
        this.removePir();
        break;
      case TypesEnum.SONAR:
        this.removeSonar();
        break;
      case TypesEnum.LCD:
        this.removeLcd();
        break;
      case TypesEnum.SOUND:
        this.removeSoundSensor();
        break;
      case TypesEnum.LIGHT:
        this.removeLightSensor();
        break;
      case TypesEnum.BUZZER:
        this.removeBuzzer();
        break;
    }
    this.fireRobotConfigurationChanged();
  }

  /**
   * Add a robot component to the simulation scenario from a data object containing one robot component
   * in XML format.
   * @param {Object} data - Data object containing one robot component in XML format.
   */
  addRobotComponentFromXml(data){
    let type = data.getAttribute('Type');
    switch (type) {
      case TypesEnum.SERVO:
        this.addServoFromXml(data);
        break;
      case TypesEnum.CONTINUOUSSERVO:
        this.addContinuousServoFromXml(data);
        break;
      case TypesEnum.LED:
        this.addLedFromXml(data);
        break;
      case TypesEnum.RGBLED:
        this.addRgbLedFromXml(data);
        break;
      case TypesEnum.LEDMATRIX:
        var offsetLeft = parseFloat(data.getAttribute('OffsetLeft'));
        var offsetTop = parseFloat(data.getAttribute('OffsetTop'));
        var dataPin = data.getAttribute('DataPin');
        var csPin = data.getAttribute('csPin');
        var clkPin = data.getAttribute('clkPin');
        var htmlClasses = data.getAttribute('Classes');
        this.addLedmatrix(dataPin, csPin, clkPin, true, 0, 0, offsetLeft, offsetTop, htmlClasses);
        break;
      case TypesEnum.LEDMATRIXSEGMENT:
        var offsetLeft = parseFloat(data.getAttribute('OffsetLeft'));
        var offsetTop = parseFloat(data.getAttribute('OffsetTop'));
        var dataPin = data.getAttribute('DataPin');
        var csPin = data.getAttribute('csPin');
        var clkPin = data.getAttribute('clkPin');
        var htmlClasses = data.getAttribute('Classes');
        this.addLedmatrixSegment(dataPin, csPin, clkPin, true, 0, 0, offsetLeft, offsetTop, htmlClasses);
        break;
      case TypesEnum.TOUCH:
        this.addTouchSensorFromXml(data);
        break;
      case TypesEnum.BUTTON:
        this.addButtonFromXml(data);
        break;
      case TypesEnum.PIR:
        this.addPirFromXml(data);
        break;
      case TypesEnum.SONAR:
        this.addSonarFromXml(data);
        break;
      case TypesEnum.LCD:
        var offsetLeft = parseFloat(data.getAttribute('OffsetLeft'));
        var offsetTop = parseFloat(data.getAttribute('OffsetTop'));
        var htmlClasses = data.getAttribute('Classes');
        this.addLcd(true, offsetLeft, offsetTop, htmlClasses);
        break;
      case TypesEnum.SOUND:
        this.addSoundSensorFromXml(data);
        break;
      case TypesEnum.LIGHT:
        this.addLightSensorFromXml(data);
        break;
      case TypesEnum.BUZZER:
        this.addBuzzerFromXml(data);
    }
    this.fireRobotConfigurationChanged();
  }

  /**
    * Add a new servo to the simulation container using default or custom values for the properties.
    * @param {int} pin 
    * @param {CostumesEnum} costume 
    * @param {int} angle 
    * @param {boolean} visible 
    * @param {int} x 
    * @param {int} y 
    * @param {int} width 
    * @param {int} height 
    * @param {int} offsetLeft 
    * @param {int} offsetTop 
    * @param {string} htmlClasses 
    */
  addServo(pin=0, costume=CostumesEnum.PLAIN, angle=0, visible=true, width=100, height=100, offsetLeft=5, offsetTop=5, htmlClasses='sim_canvas servo_canvas'){

    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.addRobotComponent, TypesEnum.SERVO));
    this.incrementNumberOf(TypesEnum.SERVO);
    let id = this._numberOfComponentsOfType[TypesEnum.SERVO];

    let servo = new SocialRobotServo(this.simulation_container);
    // The servos of the robot are on the connectors SERVO_3 to SERVO_6 by default.
    let pins = this.freePins(servo, [SocialRobotServo.pinNames.digitalPin],
      [['SERVO_3'], ['SERVO_4'], ['SERVO_5'], ['SERVO_6']]);
    servo.initComponent(this._eventBus, id, pins, costume, angle, visible, width, height, offsetLeft, offsetTop, htmlClasses);
    this._robot.push(servo);

    this.renderer.initializeCanvas(this._robot, servo); 
  }

  addServoFromXml(xml){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.addRobotComponent, TypesEnum.SERVO));
    this.incrementNumberOf(TypesEnum.SERVO);
    let id = this._numberOfComponentsOfType[TypesEnum.SERVO];

    let servo = new SocialRobotServo(this.simulation_container);
    servo.initComponentFromXml(this._eventBus, id, xml);
    this._robot.push(servo);

    this.renderer.initializeCanvas(this._robot, servo);
  }

  /**
   * Remove the most recently created servo from the simulation container.
   */
  removeServo(){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.removeRobotComponent, TypesEnum.SERVO));

    let id = this._numberOfComponentsOfType[TypesEnum.SERVO];
    this.removeRobotComponentWithTypeAndId(TypesEnum.SERVO, id);
  }


    /**
    * Add a new servo to the simulation container using default or custom values for the properties.
    * @param {int} pin 
    * @param {CostumesEnum} costume 
    * @param {int} angle 
    * @param {boolean} visible 
    * @param {int} x 
    * @param {int} y 
    * @param {int} width 
    * @param {int} height 
    * @param {int} offsetLeft 
    * @param {int} offsetTop 
    * @param {string} htmlClasses 
    */
     addContinuousServo(pin=0, costume=CostumesEnum.PLAIN, speed=0, visible=true, width=100, height=100, offsetLeft=5, offsetTop=5, htmlClasses='sim_canvas continuous_servo_canvas'){

      this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.addRobotComponent, TypesEnum.CONTINUOUSSERVO));
      this.incrementNumberOf(TypesEnum.CONTINUOUSSERVO);
      let id = this._numberOfComponentsOfType[TypesEnum.CONTINUOUSSERVO];
  
      let servo = new SocialRobotContinuousServo(this.simulation_container);
      let pins = this.freePins(servo, [SocialRobotContinuousServo.pinNames.digitalPin],
        [['SERVO_5'], ['SERVO_6'], ['SERVO_3'], ['SERVO_4']]);
      servo.initComponent(this._eventBus, id, pins, costume, speed, visible, width, height, offsetLeft, offsetTop, htmlClasses);
      this._robot.push(servo);
  
      this.renderer.initializeCanvas(this._robot, servo); 
    }
  
    addContinuousServoFromXml(xml){
      this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.addRobotComponent, TypesEnum.CONTINUOUSSERVO));
      this.incrementNumberOf(TypesEnum.CONTINUOUSSERVO);
      let id = this._numberOfComponentsOfType[TypesEnum.CONTINUOUSSERVO];
  
      let servo = new SocialRobotContinuousServo(this.simulation_container);
      servo.initComponentFromXml(this._eventBus, id, xml);
      this._robot.push(servo);
  
      this.renderer.initializeCanvas(this._robot, servo);
    }
  
    /**
     * Remove the most recently created servo from the simulation container.
     */
    removeContinuousServo(){
      this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.removeRobotComponent, TypesEnum.CONTINUOUSSERVO));
  
      let id = this._numberOfComponentsOfType[TypesEnum.CONTINUOUSSERVO];
      this.removeRobotComponentWithTypeAndId(TypesEnum.CONTINUOUSSERVO, id);
    }


  /**
   * 
   * @param {int} pin 
   * @param {int} state 
   * @param {boolean} visible 
   * @param {int} radius 
   * @param {int} x 
   * @param {int} y 
   * @param {int} offsetLeft 
   * @param {int} offsetTop 
   * @param {string} onColor 
   * @param {string} offColor 
   * @param {string} borderColor 
   * @param {string} htmlClasses 
   */
  addLed(pin=0, state=0, visible=true, radius=10, x=0, y=0, offsetLeft=5, offsetTop=5, onColor='red', offColor='gray', borderColor='black', htmlClasses='sim_canvas led_canvas') {
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.addRobotComponent, TypesEnum.LED));
    this.incrementNumberOf(TypesEnum.LED);
    let id = this._numberOfComponentsOfType[TypesEnum.LED];

    let led = new SocialRobotLed(this.simulation_container);
    let pins = this.freePins(led, [SocialRobotLed.pinNames.digitalPin],
      [['LED0'], ['LED1'], ['LED2'], ['LED3'], ['LED4'], ['LED5'], ['LED6'], ['LED7'], ['LED13']]);
    led.initComponent(onColor, offColor, this._eventBus, id, pins, state, visible, radius, offsetLeft, offsetTop, htmlClasses);
    this._robot.push(led);

    this.renderer.initializeCanvas(this._robot, led); 
  }

  addLedFromXml(xml){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.addRobotComponent, TypesEnum.LED));
    this.incrementNumberOf(TypesEnum.LED);
    let id = this._numberOfComponentsOfType[TypesEnum.LED];

    let led = new SocialRobotLed(this.simulation_container);
    led.initComponentFromXml(this._eventBus, id, xml);
    this._robot.push(led);

    this.renderer.initializeCanvas(this._robot, led); 
  }

  /**
   * Remove the most recently created LED from the simulation container.
   */
  removeLed(){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.removeRobotComponent, TypesEnum.LED));

    let id = this._numberOfComponentsOfType[TypesEnum.LED];
    this.removeRobotComponentWithTypeAndId(TypesEnum.LED, id);
  }

  /**
   * 
   * @param {int} pin 
   * @param {int} state 
   * @param {boolean} visible 
   * @param {int} radius 
   * @param {int} x 
   * @param {int} y 
   * @param {int} offsetLeft 
   * @param {int} offsetTop 
   * @param {string} offColor 
   * @param {string} borderColor 
   * @param {string} htmlClasses 
   */
  addRgbLed(redPin='11', greenPin='14', bluePin='15', state=[0,0,0], visible=true, radius=10, x=0, y=0, offsetLeft=5, offsetTop=5, htmlClasses='sim_canvas rgbled_canvas') {
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.addRobotComponent, TypesEnum.RGBLED));
    this.incrementNumberOf(TypesEnum.RGBLED);
    let id = this._numberOfComponentsOfType[TypesEnum.RGBLED];

    let rgbled = new SocialRobotRgbLed(this.simulation_container);
    let pins = this.freePins(rgbled,
      [SocialRobotRgbLed.pinNames.redPin, SocialRobotRgbLed.pinNames.greenPin, SocialRobotRgbLed.pinNames.bluePin],
      [['RGB_1_R', 'RGB_1_G', 'RGB_1_B'], ['RGB_2_R', 'RGB_2_G', 'RGB_2_B'], ['RGB_3_R', 'RGB_3_G', 'RGB_3_B']]);
    rgbled.initComponent(this._eventBus, id, pins, state, visible, radius, offsetLeft, offsetTop, htmlClasses);
    
    this._robot.push(rgbled);

    this.renderer.initializeCanvas(this._robot, rgbled); 
  }

  addRgbLedFromXml(xml){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.addRobotComponent, TypesEnum.RGBLED));
    this.incrementNumberOf(TypesEnum.RGBLED);
    let id = this._numberOfComponentsOfType[TypesEnum.RGBLED];

    let led = new SocialRobotRgbLed(this.simulation_container);
    led.initComponentFromXml(this._eventBus, id, xml);
    this._robot.push(led);

    this.renderer.initializeCanvas(this._robot, led); 
  }

  /**
   * Remove the most recently created LED from the simulation container.
   */
  removeRgbLed(){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.removeRobotComponent, TypesEnum.RGBLED));

    let id = this._numberOfComponentsOfType[TypesEnum.RGBLED];
    this.removeRobotComponentWithTypeAndId(TypesEnum.RGBLED, id);
  }

  addLedmatrix(dataPin='2', csPin='10', clkPin='13', visible=true, x=0, y=0, offsetLeft=5, offsetTop=5, htmlClasses='sim_canvas ledmatrix_canvas') {
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.addRobotComponent, TypesEnum.LEDMATRIX));
    this.incrementNumberOf(TypesEnum.LEDMATRIX);
    let id = this._numberOfComponentsOfType[TypesEnum.LEDMATRIX];

    let ledmatrix = new SocialRobotLedMatrix(this._eventBus, id, dataPin, csPin, clkPin, visible, x, y, offsetLeft, offsetTop, htmlClasses, this.simulation_container, this.simulation_container);
    this._robot.push(ledmatrix);

    this.renderer.initializeCanvas(this._robot, ledmatrix);
  }

  removeLedmatrix(){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.removeRobotComponent, TypesEnum.LEDMATRIX));
  
    let id = this._numberOfComponentsOfType[TypesEnum.LEDMATRIX];
    this.removeRobotComponentWithTypeAndId(TypesEnum.LEDMATRIX, id);
  }

  addLedmatrixSegment(dataPin='2', csPin='10', clkPin='13', visible=true, x=0, y=0, offsetLeft=5, offsetTop=5, htmlClasses='sim_canvas ledmatrixsegment_canvas') {
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.addRobotComponent, TypesEnum.LEDMATRIXSEGMENT));
    this.incrementNumberOf(TypesEnum.LEDMATRIXSEGMENT);
    let id = this._numberOfComponentsOfType[TypesEnum.LEDMATRIXSEGMENT];

    let ledmatrix = new SocialRobotLedMatrixSegment(this._eventBus, id, dataPin, csPin, clkPin, visible, x, y, offsetLeft, offsetTop, htmlClasses, this.simulation_container);
    this._robot.push(ledmatrix);

    this.renderer.initializeCanvas(this._robot, ledmatrix);
  }

  removeLedmatrixSegment(){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.removeRobotComponent, TypesEnum.LEDMATRIXSEGMENT));
  
    let id = this._numberOfComponentsOfType[TypesEnum.LEDMATRIXSEGMENT];
    this.removeRobotComponentWithTypeAndId(TypesEnum.LEDMATRIXSEGMENT, id);
  }

  /**
   * Add a new touch sensor to the simulation container.
   * @param {int} pin 
   * @param {int} state 
   * @param {boolean} visible 
   * @param {int} width 
   * @param {int} height 
   * @param {int} offsetLeft 
   * @param {int} offsetTop 
   * @param {string} htmlClasses 
   */
  addTouchSensor(pin=12, state=0, visible=true, width=60, height=60, offsetLeft=5, offsetTop=5, htmlClasses='sim_canvas touch_canvas'){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.addRobotComponent, TypesEnum.TOUCH));
    this.incrementNumberOf(TypesEnum.TOUCH);
    let id = this._numberOfComponentsOfType[TypesEnum.TOUCH];

    let touchSensor = new SocialRobotTouchSensor(this.simulation_container);
    let pins = this.freePins(touchSensor, [SocialRobotTouchSensor.pinNames.digitalPin],
      [[pin], [pin + 1], [pin + 2], [pin + 3]]);
    touchSensor.initComponent(this._eventBus, id, pins, state, visible, width, height, offsetLeft, offsetTop, htmlClasses);
    this._robot.push(touchSensor);

    this.renderer.initializeCanvas(this._robot, touchSensor); 
  }

  addTouchSensorFromXml(xml){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.addRobotComponent, TypesEnum.TOUCH));
    this.incrementNumberOf(TypesEnum.TOUCH);
    let id = this._numberOfComponentsOfType[TypesEnum.TOUCH];

    let touchSensor = new SocialRobotTouchSensor(this.simulation_container);
    touchSensor.initComponentFromXml(this._eventBus, id, xml);
    this._robot.push(touchSensor);

    this.renderer.initializeCanvas(this._robot, touchSensor); 
  }

  /**
   * Remove the most recently created PIR sensor from the simulation container.
   */
  removeTouchSensor(){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.removeRobotComponent, TypesEnum.TOUCH));

    let id = this._numberOfComponentsOfType[TypesEnum.TOUCH];
    this.removeRobotComponentWithTypeAndId(TypesEnum.TOUCH, id);
  }

    /**
   * Add a new button to the simulation container.
   * @param {int} pin 
   * @param {int} state 
   * @param {boolean} visible 
   * @param {int} width 
   * @param {int} height 
   * @param {int} offsetLeft 
   * @param {int} offsetTop 
   * @param {string} htmlClasses 
   */
  addButton(pin=12, visible=true, width=50, height=50, offsetLeft=5, offsetTop=5, htmlClasses='sim_canvas button_canvas', state=0){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.addRobotComponent, TypesEnum.BUTTON));
    this.incrementNumberOf(TypesEnum.BUTTON);
    let id = this._numberOfComponentsOfType[TypesEnum.BUTTON];

    let button = new SocialRobotButton(this.simulation_container);
    let pins = this.freePins(button, [SocialRobotButton.pinNames.digitalPin],
      [['SW_S'], ['SW_W'], ['SW_N'], ['SW_E'], ['SW_C']]);
    button.initComponent(this._eventBus, id, pins, state, visible, width, height, offsetLeft, offsetTop, htmlClasses);
    this._robot.push(button);

    this.renderer.initializeCanvas(this._robot, button); 
  }

  addButtonFromXml(xml){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.addRobotComponent, TypesEnum.BUTTON));
    this.incrementNumberOf(TypesEnum.BUTTON);
    let id = this._numberOfComponentsOfType[TypesEnum.BUTTON];

    let button = new SocialRobotButton(this.simulation_container);
    button.initComponentFromXml(this._eventBus, id, xml);
    this._robot.push(button);

    this.renderer.initializeCanvas(this._robot, button);
  }

  /**
   * Remove the most recently created button from the simulation container.
   */
  removeButton(){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.removeRobotComponent, TypesEnum.BUTTON));

    let id = this._numberOfComponentsOfType[TypesEnum.BUTTON];
    this.removeRobotComponentWithTypeAndId(TypesEnum.BUTTON, id);
  }

  /**
   * Add a new PIR sensor to the simulation container.
   * @param {int} pin 
   * @param {int} state 
   * @param {boolean} visible 
   * @param {int} width 
   * @param {int} height 
   * @param {int} offsetLeft 
   * @param {int} offsetTop 
   * @param {string} htmlClasses 
   */
  addPir(pin=12, state=0, visible=true, width=75, height=75, offsetLeft=0, offsetTop=0, htmlClasses='sim_canvas pir_canvas'){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.addRobotComponent, TypesEnum.PIR));
    this.incrementNumberOf(TypesEnum.PIR);
    let id = this._numberOfComponentsOfType[TypesEnum.PIR];

    let pir = new SocialRobotPir(this.simulation_container);
    let pins = this.freePins(pir, [SocialRobotPir.pinNames.digitalPin],
      [[pin], [pin + 1], [pin + 2], [pin + 3]]);
    pir.initComponent(this._eventBus, id, pins, state, visible, width, height, offsetLeft, offsetTop, htmlClasses);
    this._robot.push(pir);

    this.renderer.initializeCanvas(this._robot, pir); 
  }

  addPirFromXml(xml){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.addRobotComponent, TypesEnum.PIR));
    this.incrementNumberOf(TypesEnum.PIR);
    let id = this._numberOfComponentsOfType[TypesEnum.PIR];

    let pir = new SocialRobotPir(this.simulation_container);
    pir.initComponentFromXml(this._eventBus, id, xml);
    this._robot.push(pir);

    this.renderer.initializeCanvas(this._robot, pir);
  }

  /**
   * Remove the most recently created PIR sensor from the simulation container.
   */
  removePir(){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.removeRobotComponent, TypesEnum.PIR));

    let id = this._numberOfComponentsOfType[TypesEnum.PIR];
    this.removeRobotComponentWithTypeAndId(TypesEnum.PIR, id);
  }

  /**
   * Add a new SONAR sensor to the simulation container.
   * 
   * @param {int} echoPin 
   * @param {int} triggerPin 
   * @param {int} state 
   * @param {boolean} visible 
   * @param {int} width 
   * @param {int} height 
   * @param {int} offsetLeft 
   * @param {int} offsetTop 
   * @param {string} htmlClasses 
   */
  addSonar(echoPin=12, triggerPin=1, state=0, visible=true, width=100, height=58, offsetLeft=5, offsetTop=5, htmlClasses='sim_canvas sonar_canvas'){

    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.addRobotComponent, TypesEnum.SONAR));
    this.incrementNumberOf(TypesEnum.SONAR);
    let id = this._numberOfComponentsOfType[TypesEnum.SONAR];

    let sonar = new SocialRobotSonar(this.simulation_container);
    // A third and a fourth sonar get the first free pins of the board.
    let pins = this.freePins(sonar, [SocialRobotSonar.pinNames.triggerPin, SocialRobotSonar.pinNames.echoPin],
      [['SONAR_1_TRIG', 'SONAR_1_ECHO'], ['SONAR_2_TRIG', 'SONAR_2_ECHO']]);
    sonar.initComponent(this._eventBus, id, pins, state, visible, width, height, offsetLeft, offsetTop, htmlClasses);
    this._robot.push(sonar);

    this.renderer.initializeCanvas(this._robot, sonar);
  }

  addSonarFromXml(xml){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.addRobotComponent, TypesEnum.SONAR));
    this.incrementNumberOf(TypesEnum.SONAR);
    let id = this._numberOfComponentsOfType[TypesEnum.SONAR];

    let sonar = new SocialRobotSonar(this.simulation_container);
    sonar.initComponentFromXml(this._eventBus, id, xml);
    this._robot.push(sonar);

    this.renderer.initializeCanvas(this._robot, sonar);
  }
  
  /**
   * Remove the most recently created SONAR sensor from the simulation container.
   */
  removeSonar(){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.removeRobotComponent, TypesEnum.SONAR));

    let id = this._numberOfComponentsOfType[TypesEnum.SONAR];
    this.removeRobotComponentWithTypeAndId(TypesEnum.SONAR, id);
  }

  /**
   * Add a new decoration component to the simulation container.
   * @param {boolean} visible 
   * @param {int} offsetLeft 
   * @param {int} offsetTop 
   * @param {string} htmlClasses 
   */
  addLcd(visible=true, offsetLeft=5, offsetTop=5, htmlClasses=''){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.addRobotComponent, TypesEnum.LCD));
    this.incrementNumberOf(TypesEnum.LCD);
    let id = this._numberOfComponentsOfType[TypesEnum.LCD];

    let lcd = new SocialRobotLcd(this._eventBus, id, visible, offsetLeft, offsetTop, htmlClasses, this.simulation_container);
    this._robot.push(lcd);
  }
  

  /**
  * Remove the most recently created decoration element from the simulation container.
  */
  removeLcd(){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.removeRobotComponent, TypesEnum.Lcd));
    
    let id = this._numberOfComponentsOfType[TypesEnum.LCD];
    this.removeRobotComponentWithTypeAndId(TypesEnum.LCD, id);
  }


  /**
   * Add a new Sound sensor to the simulation container.
    * @param {int} pin 
    * @param {int} state 
    * @param {boolean} visible 
    * @param {int} width 
    * @param {int} height 
    * @param {int} offsetLeft 
    * @param {int} offsetTop 
    * @param {string} htmlClasses 
    */
  addSoundSensor(digitalPin=15, state=0, visible=true, width=100, height=42, offsetLeft=5, offsetTop=5, htmlClasses='sim_canvas sound_canvas'){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.addRobotComponent, TypesEnum.SOUND));
    this.incrementNumberOf(TypesEnum.SOUND);
    let id = this._numberOfComponentsOfType[TypesEnum.SOUND];
    let soundSensor = new SocialRobotSoundSensor(this.simulation_container);
    let pins = this.freePins(soundSensor, [SocialRobotSoundSensor.pinNames.digitalPin], [['SOUND_1']]);
    soundSensor.initComponent(this._eventBus, id, pins, state, visible, width, height, offsetLeft, offsetTop, htmlClasses);
    this._robot.push(soundSensor);

    this.renderer.initializeCanvas(this._robot, soundSensor); 
  }

  addSoundSensorFromXml(xml){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.addRobotComponent, TypesEnum.SOUND));
    this.incrementNumberOf(TypesEnum.SOUND);
    let id = this._numberOfComponentsOfType[TypesEnum.SOUND];
    
    let soundSensor = new SocialRobotSoundSensor(this.simulation_container);
    soundSensor.initComponentFromXml(this._eventBus, id, xml);
    this._robot.push(soundSensor);

    this.renderer.initializeCanvas(this._robot, soundSensor); 
  }

  /**
   * Remove the most recently created Sound sensor from the simulation container.
   */
  removeSoundSensor(){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.removeRobotComponent, TypesEnum.SOUND));

    let id = this._numberOfComponentsOfType[TypesEnum.SOUND];
    this.removeRobotComponentWithTypeAndId(TypesEnum.SOUND, id);
  }

    /**
   * Add a new Light sensor to the simulation container.
   * @param {int} pin 
   * @param {int} state 
   * @param {boolean} visible 
   * @param {int} width 
   * @param {int} height 
   * @param {int} offsetLeft 
   * @param {int} offsetTop 
   * @param {string} htmlClasses 
   */
  addLightSensor(pin=6, state=0, visible=true, width=100, height=45, offsetLeft=5, offsetTop=5, htmlClasses='sim_canvas light_canvas'){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.addRobotComponent, TypesEnum.LIGHT));
    this.incrementNumberOf(TypesEnum.LIGHT);
    let id = this._numberOfComponentsOfType[TypesEnum.LIGHT];

    let lightSensor = new SocialRobotLightSensor(this.simulation_container);
    let pins = this.freePins(lightSensor, [SocialRobotLightSensor.pinNames.digitalPin],
      [[pin + 1], [pin + 2], [pin + 3]]);
    lightSensor.initComponent(this._eventBus, id, pins, state, visible, width, height, offsetLeft, offsetTop, htmlClasses);
    this._robot.push(lightSensor);

    this.renderer.initializeCanvas(this._robot, lightSensor); 
  }

  addLightSensorFromXml(xml){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.addRobotComponent, TypesEnum.LIGHT));
    this.incrementNumberOf(TypesEnum.LIGHT);
    let id = this._numberOfComponentsOfType[TypesEnum.LIGHT];
    
    let lightSensor = new SocialRobotLightSensor(this.simulation_container);
    lightSensor.initComponentFromXml(this._eventBus, id, xml);
    this._robot.push(lightSensor);

    this.renderer.initializeCanvas(this._robot, lightSensor); 
  }

  /**
   * Remove the most recently created Light sensor from the simulation container.
   */
  removeLightSensor(){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.removeRobotComponent, TypesEnum.LIGHT));

    let id = this._numberOfComponentsOfType[TypesEnum.LIGHT];
    this.removeRobotComponentWithTypeAndId(TypesEnum.LIGHT, id);
  }

  /**
   * Add new buzzer component to the scenario
   */

   addBuzzer(pin=0, radius=50, offsetLeft=5, offsetTop=5, htmlClasses='sim_canvas buzzer_canvas'){

    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.addRobotComponent, TypesEnum.BUZZER));
    this.incrementNumberOf(TypesEnum.BUZZER);
    let id = this._numberOfComponentsOfType[TypesEnum.BUZZER];

    let pins = {}
    pins[SocialRobotBuzzer.pinNames.digitalPin] = "BUZZER";
    let state = 0; // no tone
    
    let buzzer = new SocialRobotBuzzer(this.simulation_container);
    buzzer.initComponent(this._eventBus, id, pins, state, true, radius, offsetLeft, offsetTop, htmlClasses);
    this._robot.push(buzzer);

    this.renderer.initializeCanvas(this._robot, buzzer); 
  }

  addBuzzerFromXml(xml){
    this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.addRobotComponent, TypesEnum.BUZZER));
    this.incrementNumberOf(TypesEnum.BUZZER);
    let id = this._numberOfComponentsOfType[TypesEnum.BUZZER];

    let buzzer = new SocialRobotBuzzer(this.simulation_container);
    buzzer.initComponentFromXml(this._eventBus, id, xml);
    this._robot.push(buzzer);

    this.renderer.initializeCanvas(this._robot, buzzer);
  }

   /**
   * Remove the most recently created buzzer from the simulation container.
   */
    removeBuzzer(){
      this.logger.recordEvent(this.logger.createEvent(EVENT_NAMES.removeRobotComponent, TypesEnum.BUZZER));
  
      let id = this._numberOfComponentsOfType[TypesEnum.BUZZER];
      let buzzer = this.getRobotComponentWithTypeAndId(TypesEnum.BUZZER, id);
      buzzer.killComponentAudio();
      this.removeRobotComponentWithTypeAndId(TypesEnum.BUZZER, id);
    }

  /**
   * Increment the number of a certain robot component in the scenario.
   * @param {TypesEnum} type 
   */
  incrementNumberOf(type) {
    this._numberOfComponentsOfType[type] += 1;
  }

  /**
   * Decrement the number of a certain robot component in the scenario.
   * @param {TypesEnum} type 
   */
  decrementNumberOf(type) {
    this._numberOfComponentsOfType[type] -= 1;
  }

}

export default RobotComponentsFactory;