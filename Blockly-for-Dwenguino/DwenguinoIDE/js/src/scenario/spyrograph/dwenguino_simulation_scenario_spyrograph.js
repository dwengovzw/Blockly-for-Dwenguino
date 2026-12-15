import DwenguinoSimulationScenario from "../dwenguino_simulation_scenario.js"
import SpyrographGraphicsLib from "./spyrograph_graphics_lib.js"
import Point from "../../graphics_lib/point.js";
import DwenguinoBoardSimulation from "../dwenguino_board_simulation.js"
import { SpyrographDrawing } from "./spyrograph_drawing.ts";

/** Height / width of the room the drawing needs: the arms reach about as high as the base is wide. */
const FIELD_SHAPE = 1.05;

/** How fast a motor at the highest value turns its arm, in radians per second. */
const TURN_RATE = 1000 / (16 * 15);

/** The radius of a dot of the pen, in mm. */
const PEN_RADIUS = 1.6;

class DwenguinoSimulationScenarioSpyrograph extends DwenguinoSimulationScenario{
    startScale = 400;
    currentScale = 400;
    currentColor = "#4a9234";
    representationScale = {
        // The coordinates of the different joints (in mm)
        motorAxes: [[30, 30], [280, 30]],
        motorAngles: [0, 0], // Determined by the simulation
        // [Motor1 connector, motor2 connector, length to central hinge motor1, 
        // length to central hinge motor2, central hinge to point above motor1, central hinge to point above motor 2,
        // length from point above motor one to top hinge, length from point above motor 2 to top hinge, 
        //top hinge to drawing point]
        segmentLengths: [30, 20, 150, 170, 120, 150, 160, 150, 50],
        segmentCount: [3, 2, 15, 17, 12, 15, 14, 16, 5], 
        segmentRanges: [[2, 3], [2, 3], [10, 20], [10, 20], [5, 15], [5, 15], [5, 15], [5, 15], [0, 2]],
        segmentIncrement: 10,
        armWidth: 10,
        holeDiameter: 2.5,
        // The following values have to be calulated based on the values above
        hinges: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]]
    }

    drawingScale = {
        motorAxes: [[0, 0], [0, 0]],
        segmentLengths: [0, 0, 0, 0, 0, 0, 0, 0, 0],
        hinges: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]],
        armWidth: 0,
        holeDiameter: 10
    }

    canvases = [];
    contexts = [];
    canvasNames = {
        SPYROGRAPH_CANVAS: 0,
        SPYROGRAPH_DRAWING_CANVAS: 1,
    };
    container = null;
    /** What the pen drew, in the machine's millimetres; the drawing canvas is a picture of it. */
    drawing = new SpyrographDrawing();
    /** How many dots of the drawing are on the drawing canvas. */
    drawnDots = 0;

    graphicsLib = null;


    dwenguinoBoardSimulation = null;

    scaleFactorForDisplay = 0.8;
    
    constructor(logger, name){
        super(logger, name);
        //this.initSimulationState(null);
        this.graphicsLib = new SpyrographGraphicsLib();
        this.dwenguinoBoardSimulation = new DwenguinoBoardSimulation(logger);
    }

    /**
     * Resets the motors to their initial position and recalculates all other points based on that.
     */
    resetScenario(){
        for (let i = 0 ; i < 2 ; i++){
            this.representationScale.motorAngles[i] = 0;
        }
        this.calculateHingePoints();
        this.dwenguinoBoardSimulation.resetScenario();
    }

    initSimulationState(boardState){
        super.initSimulationState(boardState);
        this.representationScale.motorAngles = [0, 0] // Determined by the simulation
        this.dwenguinoBoardSimulation.initSimulationState(boardState);     
        this.updateScenarioState(boardState); // Do first redraw  
    }

    initSimulationDisplay(containerId){
        super.initSimulationDisplay(containerId);       // Removes the container
    
        // Remove previous canvas and context
        this.canvases = [];
        this.contexts = [];

        // The field with the drawing above, the board under it.
        const panes = this.makeFieldAndBoard(containerId);
        this.initDrawingEnvironment(panes.field.id);    // Setup drawing canvases
        this.drawnDots = 0;                             // The new canvas is empty: the drawing is drawn on it again
        this.createControlsMenu();                      // Create the controls for scaling segments and changing color
        this.convertToDisplayAndRender();               // Render the initial drawing

        // init board simulation
        this.dwenguinoBoardSimulation.initSimulationDisplay(panes.board.id);

        // Render on resize of the field: a canvas that gets another size is empty, so the whole
        // drawing is drawn again, at the new size. The observer goes when the user leaves the
        // scenario (destroy).
        this.stopObservingResize();
        this.resizeObserver = new ResizeObserver(() => {
            for (let i = 0 ; i < this.canvases.length ; ++i){
                this.sizeCanvas(this.canvases[i]);
            }
            this.drawnDots = 0;
            this.convertToDisplayAndRender();
        });
        this.resizeObserver.observe(panes.field);
    }

    stopObservingResize(){
        if (this.resizeObserver) {
            this.resizeObserver.disconnect();
            this.resizeObserver = null;
        }
    }

    /** The user goes to another scenario. */
    destroy(){
        super.destroy();
        this.stopObservingResize();
        this.dwenguinoBoardSimulation.destroy();
    }

    initDrawingEnvironment(containerId){
        this.container = $(`#${containerId}`);
        this.container.css({"position": "relative"});

        // Create two canvasses, one for the robot and one for the drawing it makes.
        let canvasIds = ["spyrograph_canvas", "spyrograph_drawing_canvas"];
        for (let id of canvasIds){
            this.setupCanvas(id, this.container);
        }       
    }

    /**
     * Adds canvas to dom and to the local array of canvases
     * @param {String} id the dom id the canvas should have
     */
    setupCanvas(id, container){
        let canvas = $("<canvas>").attr("id", id).css({"position": "absolute", "left": "10px", "top": 0})[0];
        let context = canvas.getContext("2d");
        this.sizeCanvas(canvas);
        this.canvases.push(canvas);
        this.contexts.push(context);
        this.container.append(canvas);
    }

    /**
     * Gives a canvas the size of the field. The drawing is scaled to the width of its canvas
     * and is about as high as it is wide: in a field that is lower than that, the canvas is
     * narrower than the field and stands in its middle, so that the whole drawing is in view.
     */
    sizeCanvas(canvas){
        const width = this.container.width();
        const height = this.container.height();
        const drawingWidth = Math.max(1, Math.min(width, Math.round(height / FIELD_SHAPE)));
        canvas.width = drawingWidth;
        canvas.height = height;
        canvas.style.left = Math.max(0, Math.round((width - drawingWidth) / 2)) + "px";
    }

    createControlsMenu(){
        // The colour and the two buttons, in a corner of the field: as wide as their texts
        // (css/style.css), so that the texts fit at every size of the field.
        let controlscontainer = $("<div>").addClass("sim_spyrograph_controls");

        // Create segment sliders
        //this.createSlidersForSegments(controlscontainer);

        // Create color picker
        let colorpicker = $("<input>").attr("type", "color").attr("id", "spyrograph_color").attr("value", this.currentColor)
            .attr("aria-label", DwengoUI.t('simulator.lineColour')).attr("title", DwengoUI.t('simulator.lineColour'));
        let self = this;
        colorpicker.on("change", function(event){
            self.currentColor = $(this).val();
            // The colour belongs to the project.
            self.fireStateChangedEvent();
        });
        controlscontainer.append(colorpicker);

        //Create clear button
        let clearbutton = $("<button>").attr("type", "button").attr("value", "Clear").text(DwengoUI.t('clear'));
        clearbutton.on("click", (evt) => {
            this.drawing.clear();
            this.clearDrawingCanvas();
        });
        controlscontainer.append(clearbutton);

        //Create save button
        let saveButton = $("<button>").attr("type", "button").attr("value", "Save").text(DwengoUI.t('save'));
        saveButton.on("click", (evt) => {
            // Clear drawing canvas
            var img = this.canvases[this.canvasNames.SPYROGRAPH_DRAWING_CANVAS].toDataURL('image/png');
            var link = document.createElement('a');
            link.download = 'tekening.png';
            link.href = img;
            link.click();
        });
        controlscontainer.append(saveButton);
        this.container.append(controlscontainer);
    }

    

    /** The project's settings of this scenario: the colour that is drawn with. */
    getSettings() {
        return { color: this.currentColor };
    }

    applySettings(settings) {
        if (settings && typeof settings.color === "string" && /^#[0-9a-fA-F]{6}$/.test(settings.color)) {
            this.currentColor = settings.color.toLowerCase();
            $("#spyrograph_color").val(this.currentColor);
        }
    }

    createSlidersForSegments(controlscontainer){
        for (let i = 0 ; i < this.representationScale.segmentLengths.length - 1 ; ++i){
             // Add sliders for adjusting the arm lengths
            let l1SliderContainer = $("<span>")
            let l1SliderLabel = $("<span>").html("l" + i);
            let l1Slider = $("<input>").attr("type", "range")
                .attr("min", this.representationScale.segmentRanges[i][0])
                .attr("max", this.representationScale.segmentRanges[i][1])
                .attr("value", this.representationScale.segmentCount[i]);
            l1Slider.css({"border-radius": "5px"});
            let self = this;
            l1Slider.on("change", function(event){
                let sliderValue = parseInt($(this).val());
                self.representationScale.segmentCount[i] = sliderValue;
                self.representationScale.segmentLengths[i] = self.representationScale.segmentIncrement*sliderValue;
                self.calculateHingePoints();
                self.convertToDisplayAndRender();
            });

            l1SliderContainer.append(l1SliderLabel);
            l1SliderContainer.append(l1Slider);
            controlscontainer.append(l1SliderContainer);
        }
    }

    /** A step of simulated time has passed (dt, in ms): the motors turn the arms, and the pen draws. */
    update(dt, boardState){
        for (let i = 0 ; i < 2 ; i++){
            this.representationScale.motorAngles[i] += boardState.getMotorSpeed(i+1) / 255 * TURN_RATE * dt / 1000;
        }
        this.calculateHingePoints();
        const pen = this.representationScale.hinges[5];
        this.drawing.add(pen[0], pen[1], this.currentColor);
        if (this.drawing.trim()) {
            this.drawnDots = 0; // the oldest dots are gone: the canvas shows the drawing anew
        }
        this.updateScenarioDisplay(boardState);
        this.dwenguinoBoardSimulation.updateScenario(boardState);
    }

    /** The older name of a step: one of 16 ms. */
    updateScenario(boardState){
        this.update(16, boardState);
    }

    /** The run stands still: the picture of the board shows the board as it is at this moment. */
    updateBoardDisplay(boardState) {
        this.dwenguinoBoardSimulation.updateScenarioDisplay(boardState);
    }

    /** Works out where the arms are for the angles of the motors. */
    updateScenarioState(boardState){
        super.updateScenarioState(boardState);
        this.calculateHingePoints();
    }

    calculateHingePoints(){
        //Calculate hinges for short arms attached to the motor.
        for (let i = 0 ; i < 2 ;i++){
            this.representationScale.hinges[i] = 
                [this.representationScale.motorAxes[i][0] + this.representationScale.segmentLengths[i]*Math.cos(this.representationScale.motorAngles[i]), 
                this.representationScale.motorAxes[i][1] + this.representationScale.segmentLengths[i]*Math.sin(this.representationScale.motorAngles[i])];
        }
        this.calulateFirstHingePoint();
        this.calculateCentralHingePoints();
        this.calculateFinalHingePoint();
    }

    calulateFirstHingePoint(){
        // These variables are used for clarity
        let l1 = this.representationScale.segmentLengths[2];
        let l2 = this.representationScale.segmentLengths[3];
        let x1 = this.representationScale.hinges[0][0];
        let y1 = this.representationScale.hinges[0][1];
        let x2 = this.representationScale.hinges[1][0];
        let y2 = this.representationScale.hinges[1][1];
        let hingepoint = this.calculateHingePoint(x1, y1, x2, y2, l1, l2);
        this.representationScale.hinges[2][0] = hingepoint[0];
        this.representationScale.hinges[2][1] = hingepoint[1];
    }

    calculateCentralHingePoints(){
        // Caculate the next point past the central hinge
        // Hinge above motor 1
        let l1 = this.representationScale.segmentLengths[3];
        let l2 = this.representationScale.segmentLengths[4];
        let x1 = this.representationScale.hinges[1][0];
        let y1 = this.representationScale.hinges[1][1];
        let x2 = this.representationScale.hinges[2][0];
        let y2 = this.representationScale.hinges[2][1];
        this.representationScale.hinges[3][0] = x1 + (l1+l2)*(x2-x1)/l1;
        this.representationScale.hinges[3][1] = y1 + (l1+l2)*(y2-y1)/l1;
        // Hinge above motor 2
        l1 = this.representationScale.segmentLengths[2];
        l2 = this.representationScale.segmentLengths[5];
        x1 = this.representationScale.hinges[0][0];
        y1 = this.representationScale.hinges[0][1];
        x2 = this.representationScale.hinges[2][0];
        y2 = this.representationScale.hinges[2][1];
        this.representationScale.hinges[4][0] = x1 + (l1+l2)*(x2-x1)/l1;
        this.representationScale.hinges[4][1] = y1 + (l1+l2)*(y2-y1)/l1;
    }

    calculateFinalHingePoint(){
        // Second central hinge point
        let x1 = this.representationScale.hinges[3][0];
        let y1 = this.representationScale.hinges[3][1];
        let x2 = this.representationScale.hinges[4][0]
        let y2 = this.representationScale.hinges[4][1]
        let l1 = this.representationScale.segmentLengths[6]
        let l2 = this.representationScale.segmentLengths[7]
        let hingepoint = this.calculateHingePoint(x1, y1, x2, y2, l1, l2);
        this.representationScale.hinges[5][0] = hingepoint[0];
        this.representationScale.hinges[5][1] = hingepoint[1];
    }

    calculateHingePoint(x1, y1, x2, y2, l1, l2){
        let p = l2*l2-l1*l1-x2*x2+x1*x1-y2*y2+y1*y1;
        let q = 2*(x1-x2);
        let a = ((4*(y2-y1)*(y2-y1))/(q*q))+1;
        let tellerA = (4*(y2-y1)*(y2-y1)) + q*q;
        let noemerA = q*q;
        let b = ((4*p*(y2-y1))/(q*q))-((4*x1*(y2-y1))/q)-(2*y1);
        let c = ((p*p)/(q*q))-((2*x1*p)/q)+(x1*x1)+(y1*y1)-(l1*l1);

        let y31 = (-1*b + Math.sqrt(b*b-4*a*c))*noemerA/(2*tellerA);
        let y32 = (-1*b - Math.sqrt(b*b-4*a*c))*noemerA/(2*tellerA);

        let x31 = (2*y31*(y2-y1) + p)/q;
        let x32 = (2*y32*(y2-y1) + p)/q;


        if (y31 > y32){
            return [x31, y31];
        }else{
            return [x32, y32];
        }
    }

  
    updateScenarioDisplay(boardState){
        super.updateScenarioDisplay(boardState);
        this.convertToDisplayAndRender();
    }

    convertToDisplayAndRender(){
        this.scaleRepresentationToDrawing(this.canvases[this.canvasNames.SPYROGRAPH_CANVAS].width);  // Rescale based on canvas width
        this.mirrorDisplayVertically(this.canvases[this.canvasNames.SPYROGRAPH_CANVAS].height);
        // Next time the screen gets repainted the render function 
        // will be called before the screen is repainted
        window.requestAnimationFrame(() => { this.render() });
    }

    clearDrawingCanvas(){
        const canvas = this.canvases[this.canvasNames.SPYROGRAPH_DRAWING_CANVAS];
        this.contexts[this.canvasNames.SPYROGRAPH_DRAWING_CANVAS].clearRect(0, 0, canvas.width, canvas.height);
        this.drawnDots = 0;
    }

    /**
     * Puts the dots of the drawing that are not yet on the drawing canvas on it. A dot is kept
     * in the machine's millimetres and drawn at the size of the canvas, as the arms are (see
     * scaleHingePoints and mirrorDisplayVertically).
     */
    paintDrawing(){
        const canvas = this.canvases[this.canvasNames.SPYROGRAPH_DRAWING_CANVAS];
        const context = this.contexts[this.canvasNames.SPYROGRAPH_DRAWING_CANVAS];
        if (this.drawnDots === 0) {
            context.clearRect(0, 0, canvas.width, canvas.height);
        }
        const factor = canvas.width * this.scaleFactorForDisplay / this.startScale; // pixels per mm
        const radius = Math.max(1, PEN_RADIUS * factor);
        for (const dot of this.drawing.from(this.drawnDots)) {
            context.fillStyle = dot.color;
            context.beginPath();
            context.arc(dot.x * factor, canvas.height - dot.y * factor, radius, 0, 2 * Math.PI);
            context.closePath();
            context.fill();
        }
        this.drawnDots = this.drawing.length;
    }

    mirrorDisplayVertically(currentHeight){
        for (let i = 0 ; i < this.drawingScale.motorAxes.length ; ++i){
            this.drawingScale.motorAxes[i][1] = -1*this.drawingScale.motorAxes[i][1] + currentHeight;
        }
        for (let i = 0 ; i < this.drawingScale.hinges.length ; ++i ){
            this.drawingScale.hinges[i][1] = -1*this.drawingScale.hinges[i][1] + currentHeight; 
        }
    }

    scaleRepresentationToDrawing(currentWidth){
        this.scaleSegementLengths(currentWidth);
        this.scaleHingePoints(currentWidth);
        this.scaleArmProperties(currentWidth);
    }

    scaleArmProperties(screenwidth){
        this.drawingScale.armWidth = this.representationScale.armWidth/this.startScale*screenwidth;
        this.drawingScale.holeDiameter = this.representationScale.holeDiameter/this.startScale*screenwidth;
    }

    scaleHingePoints(screenwidth){
        let scale = screenwidth * this.scaleFactorForDisplay;
        for (let i = 0 ; i < this.representationScale.motorAxes.length ; ++i){
            for (let j = 0 ; j < this.representationScale.motorAxes[i].length ; ++j){
                this.drawingScale.motorAxes[i][j] = this.representationScale.motorAxes[i][j]/this.startScale*scale;
            }
        }
        for (let i = 0 ; i < this.representationScale.hinges.length ; ++i){
            for (let j = 0 ; j < this.representationScale.hinges[i].length ; ++j){
                this.drawingScale.hinges[i][j] = this.representationScale.hinges[i][j]/this.startScale*scale;
            }
        }
    }

    scaleSegementLengths(screenwidth){
        let scale = screenwidth * this.scaleFactorForDisplay;
        for (let i = 0 ; i < this.representationScale.motorAxes.length ; i++){
            for (let j = 0 ; j < this.representationScale.motorAxes[i].length ; j++){
                this.drawingScale.motorAxes[i][j] = this.representationScale.motorAxes[i][j]/this.startScale*scale;
            }
        }
        for (let i = 0 ; i < this.representationScale.segmentLengths.length ; i++){
            this.drawingScale.segmentLengths[i] = this.representationScale.segmentLengths[i]/this.startScale*scale
        }
        this.currentScale = scale;
    }

    render(){
        let canvasWidth = this.canvases[this.canvasNames.SPYROGRAPH_CANVAS].width;
        let canvasHeight = this.canvases[this.canvasNames.SPYROGRAPH_CANVAS].height;
        // Clear canvas
        this.contexts[this.canvasNames.SPYROGRAPH_CANVAS].clearRect(
            0, 
            0, 
            canvasWidth, 
            canvasHeight);
        
        this.contexts[this.canvasNames.SPYROGRAPH_CANVAS].fillStyle = "#000000";
        this.graphicsLib.drawBasePlate(
            this.contexts[this.canvasNames.SPYROGRAPH_CANVAS],
            new Point(this.drawingScale.motorAxes[0][0], this.drawingScale.motorAxes[0][1]),
            new Point(this.drawingScale.motorAxes[1][0], this.drawingScale.motorAxes[1][1])
        );

        
        this.contexts[this.canvasNames.SPYROGRAPH_CANVAS].fillStyle = "#FF0000";
        let allHinges = this.drawingScale.hinges.concat(this.drawingScale.motorAxes);
        for (let i = 0 ; i < allHinges.length ;i++){
            this.contexts[this.canvasNames.SPYROGRAPH_CANVAS].beginPath();
            this.contexts[this.canvasNames.SPYROGRAPH_CANVAS].arc(
                allHinges[i][0], 
                allHinges[i][1], 3, 0, 360);
            this.contexts[this.canvasNames.SPYROGRAPH_CANVAS].closePath();
            this.contexts[this.canvasNames.SPYROGRAPH_CANVAS].fill();
        }

        // Draw the arms
        this.graphicsLib.drawRobotArm(
            this.contexts[this.canvasNames.SPYROGRAPH_CANVAS], 
            new Point(this.drawingScale.motorAxes[0][0], this.drawingScale.motorAxes[0][1]),
            new Point(this.drawingScale.hinges[0][0], this.drawingScale.hinges[0][1]),
            this.representationScale.segmentCount[0],
            this.drawingScale.armWidth,
            this.drawingScale.holeDiameter);
        this.graphicsLib.drawRobotArm(
            this.contexts[this.canvasNames.SPYROGRAPH_CANVAS], 
            new Point(this.drawingScale.motorAxes[1][0], this.drawingScale.motorAxes[1][1]),
            new Point(this.drawingScale.hinges[1][0], this.drawingScale.hinges[1][1]),
            this.representationScale.segmentCount[1],
            this.drawingScale.armWidth,
            this.drawingScale.holeDiameter);
        this.graphicsLib.drawRobotArm(
            this.contexts[this.canvasNames.SPYROGRAPH_CANVAS], 
            new Point(this.drawingScale.hinges[0][0], this.drawingScale.hinges[0][1]),
            new Point(this.drawingScale.hinges[4][0], this.drawingScale.hinges[4][1]),
            this.representationScale.segmentCount[2] + this.representationScale.segmentCount[5],
            this.drawingScale.armWidth,
            this.drawingScale.holeDiameter);
        this.graphicsLib.drawRobotArm(
            this.contexts[this.canvasNames.SPYROGRAPH_CANVAS], 
            new Point(this.drawingScale.hinges[1][0], this.drawingScale.hinges[1][1]),
            new Point(this.drawingScale.hinges[3][0], this.drawingScale.hinges[3][1]),
            this.representationScale.segmentCount[3] + this.representationScale.segmentCount[4],
            this.drawingScale.armWidth,
            this.drawingScale.holeDiameter);
        this.graphicsLib.drawRobotArm(
            this.contexts[this.canvasNames.SPYROGRAPH_CANVAS], 
            new Point(this.drawingScale.hinges[3][0], this.drawingScale.hinges[3][1]),
            new Point(this.drawingScale.hinges[5][0], this.drawingScale.hinges[5][1]),
            this.representationScale.segmentCount[6],
            this.drawingScale.armWidth,
            this.drawingScale.holeDiameter);
        this.graphicsLib.drawRobotArm(
            this.contexts[this.canvasNames.SPYROGRAPH_CANVAS], 
            new Point(this.drawingScale.hinges[4][0], this.drawingScale.hinges[4][1]),
            new Point(this.drawingScale.hinges[5][0], this.drawingScale.hinges[5][1]),
            this.representationScale.segmentCount[7],
            this.drawingScale.armWidth,
            this.drawingScale.holeDiameter);


        
        // The dots the pen made since the last picture.
        this.paintDrawing();
    }

    setIsSimulationRunning(isSimulationRunning){
        this.isSimulationRunning = isSimulationRunning;
        this.dwenguinoBoardSimulation.setIsSimulationRunning(isSimulationRunning);
    }

    setIsSimulationPaused(isSimulationPaused){
        super.setIsSimulationPaused(isSimulationPaused);
        this.dwenguinoBoardSimulation.setIsSimulationPaused(isSimulationPaused);
    }
}

export default DwenguinoSimulationScenarioSpyrograph;