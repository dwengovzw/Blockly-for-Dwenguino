import DwenguinoSimulationScenarioRidingRobot from "./dwenguino_simulation_scenario_riding_robot.js";
import { keepInField, distanceToWall } from "./wall_geometry.js";

/**
 * This Object is the abstraction of the riding robot simulator scenario.
 * It handles the layout and behaviour of a certain simulator scenario.
 * It provides a step function which uses and updates the state of the dwenguino board.
 * For example it uses the motor speed states to change the location of a robot or changes the sonar distance state depending on how far it is form an object.
 *
 * @extends DwenguinoSimulationScenarioRidingRobot
 */
class DwenguinoSimulationScenarioRidingRobotWithWall extends DwenguinoSimulationScenarioRidingRobot{

    constructor(logger, name){
        //call super prototype
        super(logger, name);
        this.dwenguinoBoardSimulation.setUseSonarSlider(false);
        //init robot state
        //this.initSimulationState(null);

    }

    /**
     * Initializes the simulator robot.
     * This resets the simulation state.
     *
     * @param {BoardState} boardState - The current state of the Dwenguino simulation board.
     *
     */
    initSimulationState(boardState){
        // init superclass
        super.initSimulationState(boardState);
    }

    /**
     * Initializes the simulator robot display.
     * This function puts all the nececary visuals inside the container with the id containerId.
     * Additionally, it sets up the state of the simulated robot.
     * The function also resets the internal state of the simulation so the display is initialized from its original position.
     *
     * @param {string} containerId - The jquery selector of the conainer to put the robot display.
     *
     */
    initSimulationDisplay(containerId) {
        // init superclass
        super.initSimulationDisplay(containerId);

        $("#sim_board").addClass("sim_board_row_placement");

        // Add a border to the container
        $("#sim_container")
            .css("border", "solid")
            .css("border-width", "3px")
            .css("border-color", "black")
            .css("max-width", "80%")
            .css("max-height", "80%")

        // Save the new container dimensions
        this.containerWidth = $("#sim_container").width();
        this.containerHeight = $("#sim_container").height();

    };

    /**
     * Updates the simulation state and display
     * This function updates the simulation state and display using the supplied board state.
     *
     * @param {BoardState} boardState - The state of the Dwenguino board.
     */
    updateScenario(boardState) {
        super.updateScenario(boardState);
    };

    /** 
     * Updates the simulation state
     * This function updates the simulation state using the supplied board state.
     *
     * @param {BoardState} boardState - The state of the Dwenguino board. It has the following structure:
     * {
     *   pins = new Array(33);
     *   pinMapping = {};
     *   lcdContent = new Array(2);
     *  }
     * @returns {BoardState} The updated Dwenguino board state.
     */
    updateScenarioState(boardState) {
        //super.updateScenarioState(boardState);
        
        var speed1 = boardState.getMotorSpeed(1);
        var speed2 = boardState.getMotorSpeed(2);

        // Save the current state of the robot into local variables.
        var x = this.robot.position.x;
        var y = this.robot.position.y;
        var angle = this.robot.position.angle;

        // decide on angle (in deg) and distance (in px) based on 2 motor speeds
        var distance = (speed1 + speed2) / 100;

        if (speed1 !== speed2) {
            angle += ((speed2 - speed1) / 30) % 360;
        }

        x += distance * Math.cos(Math.PI / 180 * angle);
        y += distance * Math.sin(Math.PI / 180 * angle);

        angle = ((angle % 360) + 360) % 360;  // Normalize angle

        // The walls stop the robot, and the sonar at the middle of its front measures the
        // distance to the wall it looks at (wall_geometry.js).
        const field = { width: this.containerWidth, height: this.containerHeight };
        if (field.width > 0 && field.height > 0) { // not while the simulator is hidden
            const place = keepInField(x, y, angle, this.robot.image, field);
            x = place.x;
            y = place.y;
            boardState.setScenarioSonarDistance(distanceToWall(x, y, angle, this.robot.image, field));
        }

        this.robot.position = {
            x: x,
            y: y,
            angle: angle
        };

        return boardState;
    };

    /** Updates the simulation display
     *  This function updates the simulation display using the supplied board state.
     *
     *  @param {BoardState} boardState - The state of the Dwenguino board.
     *
     */
    updateScenarioDisplay(boardState) {
        super.updateScenarioDisplay(boardState);
    };

    setIsSimulationRunning(isSimulationRunning){
        this.isSimulationRunning = isSimulationRunning;
        this.dwenguinoBoardSimulation.setIsSimulationRunning(isSimulationRunning);
    }
}

export default DwenguinoSimulationScenarioRidingRobotWithWall;