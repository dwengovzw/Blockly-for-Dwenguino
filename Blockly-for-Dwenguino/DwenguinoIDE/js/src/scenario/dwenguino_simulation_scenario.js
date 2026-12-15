/**
 * This class is the abstraction of a simulator scenario.
 * It handles the layout and behaviour of a certain simulator scenario.
 * It provides a step function which uses and updates the state of the dwenguino board.
 * For example it uses the motor speed states to change the location of a robot or changes the sonar distance state depending on how far it is form an object.
 *
 * This class has a dependency on the translation files in the /msg folder
 * This class has a dependency on the JQuery library
 */
import { getAudioContext } from "./utilities/audio.js"

class DwenguinoSimulationScenario {

    isSimulationRunning = false;
    isSimulationPaused = false;
    logger = null;

    audiocontext = null;
    osc = null;
    name = ""

    stateChangedListeners = [];

    editorState = null;

    constructor(logger, name="") {
        this.logger = logger;
        this.name = name;
    }

    // ------------------------------------------------------------------------------------------
    // The contract of a scenario (scenario.ts). The simulator calls only these; a scenario of
    // before A12.4 gets them here, on top of its older methods further down.
    // ------------------------------------------------------------------------------------------

    /** Shows the scenario in the container, in its first state, for this board. */
    init(boardState, containerId) {
        this.initSimulationState(boardState);
        this.initSimulationDisplay(containerId);
    }

    /** A step of simulated time has passed. The older scenarios move a fixed step, whatever dt is. */
    update(dt, boardState) {
        this.updateScenario(boardState);
    }

    /** Shows the scenario and the board as they are at this moment, without a step. */
    render(boardState) {
        this.updateScenarioDisplay(boardState);
        this.updateBoardDisplay(boardState);
    }

    /** Back to the first state. */
    reset(boardState) {
        this.resetScenario();
    }

    /** @param {"stopped" | "running" | "paused"} state */
    setRunState(state) {
        this.setIsSimulationRunning(state === "running");
        this.setIsSimulationPaused(state === "paused");
    }

    /** What the user built in the scenario; null: nothing, or a scenario without a document. */
    getDocument() {
        return null;
    }

    /** Takes over the document of a project that is opened. */
    applyDocument(data, version) {
    }

    /**
     * Add state changed listener, should fire when state that should be saved in the users account changes.
     * @param {*} listener 
     */
    addStateHasChangedListener(listener){
        this.stateChangedListeners.push(listener);
    }

    /**
     * Fire the state changed event to all listeners.
     */
    fireStateChangedEvent(){
        for (let listener of this.stateChangedListeners){
            listener();
        }
    }

    /**
     * What the user has set in this scenario that belongs to the project (REFACTORING_PLAN.md
     * A11.5): it is saved with the project and is in the project file. Plain values only: text,
     * numbers, true/false, or a list of those. {} for a scenario without settings. What the
     * program makes (a drawing) and what is only tried out (the sonar slider) are not settings.
     * A scenario that changes a setting calls fireStateChangedEvent().
     * @returns {Object}
     */
    getSettings() {
        return {};
    }

    /**
     * Takes over the settings of a project that is opened. This can be before the scenario is
     * drawn, and the values come from a file or a server: use only what is valid, keep the rest.
     * @param {Object} settings - what getSettings() returned when the project was saved
     */
    applySettings(settings) {
    }

    /**
    * Initializes the simulator robot.
    * This resets the simulation state.
    *
    * @param {BoardState} boardState - The state of the Dwenguino board.
    *
    */
    initSimulationState(boardState) {
    }

    /** 
    * Initializes the simulator robot display.
    * This function puts all the nececary visuals inside the container with the id containerId.
    * Additionally, it sets up the state of the simulated robot.
    *
    * @param {string} containerId - The id of the conainer to put the robot display.
    *
    */
    initSimulationDisplay(containerId) {
        // Clear the container
        $(`#${containerId}`).empty();
    }

    /**
     * Makes the two parts of a scenario with a field (REFACTORING_PLAN.md A12.5): the field
     * above, and under it the pane for the picture of the board. Their place and size are in
     * css/style.css.
     * @param {string} containerId
     * @returns {{ field: HTMLElement, board: HTMLElement }}
     */
    makeFieldAndBoard(containerId) {
        const field = document.createElement("div");
        field.id = "sim_field_pane";
        field.className = "sim_field_pane";
        const board = document.createElement("div");
        board.id = "sim_board_pane";
        board.className = "sim_board_pane";
        document.getElementById(containerId).append(field, board);
        return { field, board };
    }


    /** 
    * This function updates the simulation state and display using the supplied board state.
    *
    * @param {BoardState} boardState - The state of the Dwenguino board.
    *
    */
    updateScenario(dwenguinoState) {
    }

    /**
    * This function updates the simulation state using the supplied board state.
    *
    * @param {BoardState} boardState - The state of the Dwenguino board.
    *
    */
    updateScenarioState(dwenguinoState) {
    }

    /**
    * This function updates the simulation display using the supplied board state.
    *
    * @param {BoardState} boardState - The state of the Dwenguino board.
    *
    */
    updateScenarioDisplay(dwenguinoState) {
    }

    /**
     * The run stands still (a pause, a step that is done): shows the board as it is at this
     * moment, without a step of the scenario. A scenario with a picture of the board passes this
     * on to it.
     *
     * @param {BoardState} boardState - The state of the Dwenguino board.
     */
    updateBoardDisplay(boardState) {
    }

    setIsSimulationRunning(isSimulationRunning){
        this.isSimulationRunning = isSimulationRunning;
    }

    getIsSimulationRunning() {
        return this.isSimulationRunning;
    }

    /**
     * Paused means: a program was started and stands still, after Pause or between two steps.
     * A scenario that shows the board passes this on to it.
     */
    setIsSimulationPaused(isSimulationPaused){
        this.isSimulationPaused = isSimulationPaused;
    }

    getIsSimulationPaused() {
        return this.isSimulationPaused;
    }

    /** @returns {boolean} true while a program was started and not stopped: running or paused */
    hasProgram() {
        return this.isSimulationRunning || this.isSimulationPaused;
    }

    /**
     * Resets the internal state of the scenario. 
     * f.e. reset the social robot components to their original position or move the drawing robot arms to their start posistion.
     */
    resetScenario(){

    }

    /**
     * Set the editor state
     * @param {Object} editorState
     */
    setEditorState(editorState){
        this.editorState = editorState;
    }

    /**
     * Takes the audio context of the page (utilities/audio.js); it is shared with the other
     * scenarios and parts.
     */
    initAudioContext(){
        this.audiocontext = getAudioContext();
    }

    /**
     * Cleanup and destroy the scenario.
     * Called when the user switches away from this scenario.
     * Subclasses should override this to dispose of resources (event listeners, timers, WebGL resources, etc).
     */
    destroy(){
        // Default implementation - subclasses should override to clean up their resources
    }

}

export default DwenguinoSimulationScenario;