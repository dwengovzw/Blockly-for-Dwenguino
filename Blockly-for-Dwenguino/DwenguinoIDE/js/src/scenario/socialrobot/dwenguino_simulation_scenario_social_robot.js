import DwenguinoSimulationRobotComponentsMenu from "./dwenguino_simulation_robot_components_menu.js"
import DwenguinoSimulationScenario from "../dwenguino_simulation_scenario.js"
import SimulationCanvasRenderer from "./simulation_canvas_renderer.js"
import { TypesEnum, RobotComponentsFactory } from "./robot_components_factory.js"
import DwenguinoSimulationDraggable from "./dwenguino_simulation_draggable.js"
import {DwenguinoScenarioUtils} from "./dwenguino_scenario_utils.js"
import { EventsEnum } from "./scenario_event.js"
import {EventBus} from "./event_bus.js"
import { isSafeItem } from "./robot_design_guard.js"
export { DwenguinoSimulationScenarioSocialRobot }

/**
 * This class is the abstraction of the social robot simulator scenario.
 * It handles the layout and behaviour of a certain simulator scenario.
 * It provides a step function which uses and updates the state of the dwenguino board.
 * @extends DwenguinoSimulationScenario
 */
class DwenguinoSimulationScenarioSocialRobot extends DwenguinoSimulationScenario{
  simulationComponentsMenu = null;
  simulationRobotComponents = null;
  robotComponentsFactory = null;
  backgroundClassName = "";
  /**
   * The items of the design that could not be shown, as XML text. They stay in the design
   * (robotToXml), so that a design is never made smaller by showing it.
   */
  unshownItems = [];
  /** The parts that are not shown and that the user was last told about, as one text. */
  reportedItems = "";

  /** True while xmlToRobot replaces the robot's parts. */
  isShowingDesign = false;

  // For buzzer which is not an extra robot component
  audioStarted = false;
  prevFreq = 0;

  /**
   * 
   * @param {DwenguinoEventLogger} logger 
   */
  constructor(logger, name) {
    super(logger, name);

    // Event listener for saving the robot scenario to local storage
    this._eventBus = new EventBus();
    this._eventBus.registerEvent(EventsEnum.SAVE);
    this._eventBus.addEventListener(EventsEnum.SAVE, ()=>{ this.saveRobot()});
    this._eventBus.addEventListener(EventsEnum.SAVE, ()=>{ this.fireStateChangedEvent()}); // This is now done using the global state

    this.simulationRobotComponents = new DwenguinoSimulationDraggable(this, this._eventBus);
    this.simulationComponentsMenu = new DwenguinoSimulationRobotComponentsMenu(this._eventBus);

    this.initAudioContext();
    
  }

  setIsSimulationRunning(isSimulationRunning){
    super.setIsSimulationRunning(isSimulationRunning);
    if (this.robotComponentsFactory){
      this.robotComponentsFactory.setIsSimulationRunning(isSimulationRunning);
    }
  }


  resetScenario(){
    if (this.robotComponentsFactory){
      this.robotComponentsFactory.resetSocialRobot();
    }
  }


  /**
   * Initializes the simulator robot. This function also creates the SimulationCanvasRenderer, 
   * DenguinoScenarioUtils and RobotComponentsFactory.
   * This resets the simulation state.
   * 
   *
   * @param {DwenguinoBoardSimulation} boardState - Object that represents the state of the Dwenguino microcontroller.
   *
   */
  initSimulationState(boardState) {
    // init superclass
    super.initSimulationState(boardState);

    this.renderer = new SimulationCanvasRenderer();

    this.scenarioUtils = new DwenguinoScenarioUtils(this, this._eventBus);

    if (this.robotComponentsFactory){
      // The listeners first: emptying the factory that is replaced is not a change of the design.
      // A listener would answer it by showing the project's robot, before the display exists.
      this.robotComponentsFactory.removeRobotConfigurationChangedListeners();
      this.robotComponentsFactory.removeAllSocialRobotComponents();
    }
    this.robotComponentsFactory = new RobotComponentsFactory(this.scenarioUtils, this.logger, this._eventBus);
    this.robotComponentsFactory.addRobotConfigurationChangedListener(() => {
      this.fireStateChangedEvent();
    });

    this._eventBus.registerEvent(EventsEnum.CLEARCANVAS);
    this._eventBus.addEventListener(EventsEnum.CLEARCANVAS, (canvasId)=>{ this.renderer.clearCanvas(canvasId)});

    this._eventBus.registerEvent(EventsEnum.INITIALIZECANVAS);
    this._eventBus.addEventListener(EventsEnum.INITIALIZECANVAS, (component)=>{ this.renderer.initializeCanvas(this.robotComponentsFactory.getRobot(), component)});

  }

  /**
   * Initializes the simulator social robot display.
   * @param {string | HTMLElement} containerIdSelector - The jquery selector of the conainer to put the robot display.
   *
   */
  initSimulationDisplay(containerIdSelector) {
    // init superclass
    super.initSimulationDisplay();

    // Clear the container and create top and bottom panes
    let container;
    if (typeof containerIdSelector === "string") {
      container = $(`#${containerIdSelector}`);
    } else {
      container = $(containerIdSelector);
    }
    container.empty();
    let top_pane = $("<div>").attr("id", "db_simulator_top_pane");
    let bottom_pane = $("<div>").attr("id", "db_simulator_bottom_pane");
    container.append(top_pane).append(bottom_pane);

    // Setup the components menu
    this.simulationComponentsMenu.setupEnvironment(this, {top_pane: top_pane, bottom_pane: bottom_pane});

    const simulationContainer = this.initSimulation(containerIdSelector);
    this.robotComponentsFactory.setSimulationContainer(simulationContainer);
    
    this.setBackground(simulationContainer);

    this.initScenarioOptions(simulationContainer);

    this.setSensorOptions(simulationContainer);

    // Load robot components from local storage if they are present
    this.loadRobot();

    // Only now, when the display is complete: a listener can answer by showing a design
    // (the project's robot), and its parts need every element made above.
    this.fireStateChangedEvent();
  }

  /**
   * @param { JQuery<HTMLElement> | null } simulationContainer
   */
  initScenarioOptions(simulation_container=null) {
    if (simulation_container === null) {
      simulation_container = $("#sim_container");
    }
    var self = this;

    var scenarioOptions = $("<div>").attr("id", "scenario_options");
    simulation_container.append(scenarioOptions);

    const load_scenario = $("<div>").attr("id", "load_scenario").attr("alt", "Load").attr("class", "social_robot_scenario_settings_button");
    load_scenario.append("<span class='fas fa-cloud-upload-alt'></span>");
    scenarioOptions.append(load_scenario);
    const save_scenario = $("<div>").attr("id", "save_scenario").attr("alt", "Save").attr("class", "social_robot_scenario_settings_button");
    save_scenario.append("<span class='fas fa-cloud-download-alt'></span>");
    scenarioOptions.append(save_scenario);
    const switch_background = $("<div>").attr("id", "switch_background").attr("alt", "Switch background").attr("class", "social_robot_scenario_settings_button");
    switch_background.append("<span class='fas fa-sync-alt'></span>");
    scenarioOptions.append(switch_background)

    load_scenario.click(function () {
      self.scenarioUtils.loadScenario();
    });

    save_scenario.click(function () {
      var data = self.loadToXml();
      self.scenarioUtils.saveScenario(data);
    });

    switch_background.click(function () {
      self.switchBackground();
    });

  }

  /**
   * 
   * @param {string | HTMLElement} containerIdSelector 
   */
  initSimulation(containerIdSelector) {

    let container;
    if (typeof containerIdSelector === "string") {
      container = $(`#${containerIdSelector}`);
    } else {
      container = $(containerIdSelector);
    }

    // Make the bottom pane larger
    $('#db_simulator_top_pane').css('height', '25%');
    $('#db_simulator_bottom_pane').css('height', '75%');

    // Load the simulation container
    var simulationContainer = $("<div>").attr("id", "sim_container").attr("style", "margin: auto");

    // Add resize listerner to the conainer and update width and height accordingly
    var self = this;
    new ResizeSensor(simulationContainer, function () {
      self.containerWidth = simulationContainer.width();
      self.containerHeight = simulationContainer.height();
    });

    container.append(simulationContainer);
    return simulationContainer;
  }


  /** 
   * Updates the simulation state and display
   * This function updates the simulation state and display using the supplied board state.
   *
   * @param {BoardState} boardState - The state of the Dwenguino board.
   *
   */
  updateScenario(boardState) {
    super.updateScenario(boardState);
    this.updateScenarioState(boardState);
    this.updateScenarioDisplay(boardState);
  };

  /** 
   * Updates the simulation state
   * This function updates the simulation state with the help of the robotComponentsFactory,
   * using the supplied board state.
   *
   * @param {BoardState} boardState - The state of the Dwenguino board. 
   *
   */
  updateScenarioState(boardState) {
    super.updateScenarioState(boardState);
    this.robotComponentsFactory.updateScenarioState(boardState);
  };

  /** 
   * Updates the simulation display
   * This function updates the simulation display using the supplied board state. It requires
   * the SimulationCanvasRenderer to render the updated display.
   *
   * @param {BoardState} boardState - The state of the Dwenguino board.
   *
   */
  updateScenarioDisplay(boardState) {
    super.updateScenarioDisplay(boardState);
    this.renderer.render(this.robotComponentsFactory.getRobot());
  };

  renderAudio(boardState){
    // Play audio on the buzzer
    if(this.audiocontext){
      // If the buzzer is playing and the frequency has changed then stop the buzzer
      if(this.prevFreq !== 0 && this.prevFreq !== boardState.getTonePlaying()){
          this.osc.stop();
          this.osc.disconnect(this.audiocontext.destination);
          this.osc = null;
      }
      // If a new frequency needs to start playing
      if(boardState.getTonePlaying() !== this.prevFreq){
          this.osc = this.audiocontext.createOscillator();
          this.osc.frequency.value = boardState.getTonePlaying();
          this.osc.start(this.audiocontext.currentTime);
          this.osc.connect(this.audiocontext.destination);
          this.prevFreq = boardState.getTonePlaying();
      }
    }
  }

  initAudioContext(){
    if(this.audiocontext == null){
      try {
        this.audiocontext = new AudioContext();
    } catch (e) {
        console.log('Web Audio API is not supported in this browser');
    }
    }
  }

  /**
   * @param {JQuery<HTMLElement> | null} simulation_container
   */
  setSensorOptions(simulation_container=null) {
    if (simulation_container == null) {
      simulation_container = $('#sim_container');
    }
    if (!document.getElementById('sensor_options')) {
      var sensorOptions = $("<div>").attr("id", "sensor_options");
      simulation_container.append(sensorOptions);
    }
  }

  /**
   * @param {JQuery<HTMLElement> | null} simulation_container
   */
  setBackground(simulation_container=null) {
    if (simulation_container == null) {
      simulation_container = $('#sim_container');
    }
    const sim_background = $("<div>").attr("id", "sim_background").attr("class", "sim_element row");
    simulation_container.append(sim_background);
    sim_background.append("<div id='sim_background_img' class='background1'></div>");
    this.backgroundClassName = "background1";
    this._background = 1;
  };

  /**
   * 
   */
  switchBackground() {
    if (this._background < 3){
      this._background += 1;
    } else {
      this._background = 1;
    }

    document.getElementById('sim_background_img').className = "";
    document.getElementById('sim_background_img').className = 'background' + this._background;
    this.backgroundClassName = 'background' + this._background;
    this._eventBus.dispatchEvent(EventsEnum.SAVE);
    this.fireStateChangedEvent()
  }

  /**
   * 
   */
  backgroundToXml() {
    let data = '';
        
    data = data.concat("<Item ");
    data = data.concat(" Type='", "background", "'");
    data = data.concat(" Class='", this.backgroundClassName, "'");
    data = data.concat(" Id='", this._background, "'");
    data = data.concat("></Item>");
    return data;
  }

  /**
   * Resets the robot components of the simulation container to their initial state. This function doesn't
   * remove the components from the container or move them around, but merely puts them in their initial off state.
   * @param {string} containerIdSelector 
   */
  resetSocialRobot(containerIdSelector) {
    this.robotComponentsFactory.resetSocialRobot();
    this.fireStateChangedEvent()
  };

  removeSocialRobotComponents(){
    this.robotComponentsFactory.removeAllSocialRobotComponents();
    this.unshownItems = [];
    this.fireStateChangedEvent()
  }

  /**
   * Add a robot component of the specified type to the simulation container.
   * @param {TypesEnum} type 
   */
  addRobotComponent(type) {
    this.robotComponentsFactory.addRobotComponent(type);
    this.fireStateChangedEvent()
  };

  /**
   * Remove the lastly created robot component of the specified type from the simulation container.
   *
   * @param {TypesEnum} type 
   */
  removeRobotComponent(type) {
    this.robotComponentsFactory.removeRobotComponent(type);
    this.renderer.render(this.robotComponentsFactory.getRobot());
    this.fireStateChangedEvent()
  };

  /**
   * Changes the color of led canvas i to the given color.
   *
   * @param {int} i 
   * @param {string} color 
   */
  setLedColor(i, color) {
    let led = this.robotComponentsFactory.getRobotComponentWithTypeAndId(TypesEnum.LED, i);
    if(led !== undefined){
      led.setOnColor(color);
    }
    this.fireStateChangedEvent()
  }

  /*********************
   *  XML HANDLING     *
   ********************/

  /**
   * Writes the current scenario state to an Xml document and return it.
   */
  loadToXml() {
    return this.robotToXml();
  }

  /**
   * Convert the current robot config to xml format
   */
  robotToXml(){
    let data = '<xml xmlns="http://www.w3.org/1999/xhtml">';
    data = data.concat(this.backgroundToXml());

    let robot = this.robotComponentsFactory.getRobot();

    for(var i = 0; i < robot.length; i++){
      data = data.concat(robot[i].toXml());
    }
    data = data.concat(this.unshownItems.join(''));
    data = data.concat('</xml>');
    return data;
  }

  /**
   * Shows the background of a design. The design can be applied before the scenario is drawn: then
   * there is no image yet, and the scenario must still remember which background it is, or the
   * copy it keeps of the design would have none. A design without a valid background keeps the one
   * that is shown.
   * @param {string | null} id - the Id of the design's background: 1, 2 or 3
   * @param {string | null} className - its Class; read when the Id is not valid
   */
  showBackground(id, className) {
    let number = parseInt(id);
    if (!(number >= 1 && number <= 3)) {
      number = parseInt((/^background([1-3])$/.exec(className || "") || [])[1]);
    }
    if (!(number >= 1 && number <= 3)) {
      return;
    }
    this._background = number;
    this.backgroundClassName = 'background' + number;
    $('#sim_background_img').removeClass().addClass(this.backgroundClassName);
  }

  /**
   * Converts an robot xml string into a robot on the screen
   * @param {string} xml - the xml string to be converted
   */
  xmlToRobot(xml){
    // Text that is not a design throws here, before anything of the shown robot is touched.
    var data = this.scenarioUtils.textToDom(xml);

    // Removing the old parts and adding the new ones is one change: a listener hears of it when
    // it is complete. A listener that answered a step of it by showing a design would add that
    // design's parts to the parts of this one.
    this.isShowingDesign = true;
    try {
      this.robotComponentsFactory.removeAllSocialRobotComponents();
      this.simulationComponentsMenu.resetButtons()
      this.clearRobot();
      this.unshownItems = [];

      // Elements only: the server's empty design has line breaks between its tags.
      for (const xmlChild of Array.from(data.children)) {
        let type = xmlChild.getAttribute('Type');
        if (type === 'background') {
          this.showBackground(xmlChild.getAttribute('Id'), xmlChild.getAttribute('Class'));
        } else if (!this.showItem(xmlChild, type)) {
          // One item that cannot be shown does not stop the others, and it is not lost.
          this.unshownItems.push(new XMLSerializer().serializeToString(xmlChild));
        }
      }
    } finally {
      this.isShowingDesign = false;
    }
    this.saveRobot();
    this.fireStateChangedEvent()
    this.reportUnshownItems();
  }

  /** Not while a design is being shown: see xmlToRobot. */
  fireStateChangedEvent() {
    if (this.isShowingDesign) {
      return;
    }
    super.fireStateChangedEvent();
  }

  /**
   * Adds one item of a design to the robot.
   * @param {Element} item
   * @param {string | null} type - its Type
   * @returns {boolean} false when the item is of an unknown type, has a value that is not
   *   trusted (robot_design_guard.js), or could not be made
   */
  showItem(item, type) {
    if (!Object.values(TypesEnum).includes(type) || !isSafeItem(item)) {
      return false;
    }
    const factory = this.robotComponentsFactory;
    const count = factory.getNumberOf(type);
    const robotLength = factory.getRobot().length;
    try {
      factory.addRobotComponentFromXml(item);
    } catch (e) {
      console.error("A part of the robot design could not be shown", e);
      factory.forgetFailedComponent(type, count, robotLength);
      return false;
    }
    this.simulationComponentsMenu.changeValue(type, 1);
    return true;
  }

  /**
   * Tells the user that the design has parts that are not shown: once for the same parts, also
   * when the design is shown again (after another scenario, or from the copy this tab keeps).
   */
  reportUnshownItems() {
    const items = this.unshownItems.join('');
    if (items === '' || this.reportedItems === items) {
      return;
    }
    this.reportedItems = items;
    console.warn(`${this.unshownItems.length} item(s) of the robot design are not shown`);
    if (window.DwengoUI && window.DwengoUI.showDialog) {
      window.DwengoUI.showDialog({
        id: "robotDesignModal",
        title: DwengoUI.t('simulator.scenario_socialrobot'),
        body: DwengoUI.t('socialRobotPartsNotShown'),
        width: "32rem",
      });
    }
  }

   /**********************
   *  LOCAL STORAGE     *
   **********************/
  /**
   * Converts the robot to xml and saves it into the local storage of the browser
   * @param {boolean} permanent 
   * @param {string} uniqeIdentifier 
   */
  saveRobot(permanent = false, uniqeIdentifier = ""){
    let storageKey = permanent ? "permanentDwenguinoSocialRobot" + uniqeIdentifier : "dwenguinoSocialRobot" + uniqeIdentifier;
    console.log("%c saving robot", "color: green");
    let storage = window.sessionStorage;
    if (storage) {
      let robotXml = this.robotToXml();
      storage.setItem(storageKey, robotXml)
    }
  }
  /**
   * Check the local storage if an item exists and load the xml
   * @param {boolean} permanent 
   * @param {string} uniqeIdentifier 
   */
  loadRobot(permanent = false, uniqeIdentifier = ""){
    let storageKey = permanent ? "permanentDwenguinoSocialRobot" + uniqeIdentifier : "dwenguinoSocialRobot" + uniqeIdentifier;
    console.log("%c loading robot", "color: green");
    let storage = window.sessionStorage;
    if (storage) {
      let robotXml = storage.getItem(storageKey);
      if (robotXml){
        this.xmlToRobot(robotXml);
      }
    }
  }
  /**
   * Removes the localstorage entry for the robot
   * @param {string} uniqeIdentifier 
   */
  clearRobot(uniqeIdentifier = ""){
    let storageKey = "dwenguinoSocialRobot" + uniqeIdentifier;
    console.log("%c clearing robot", "color: green");
    let storage = window.sessionStorage;
    if (storage) {
      storage.removeItem(storageKey);
    }
  }

}

export default DwenguinoSimulationScenarioSocialRobot;