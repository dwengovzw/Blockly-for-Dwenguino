import BoardState from './board_state.js'
import SimulationSandbox from './simulation_sandbox.js'

/**
 * 
 */
class BaseSimulationRunner{
    board = null;
    debugger = null;
    simulationSandbox = null;
    currentScenario = null;
    speedDelay = 16;
    baseSpeedDelay = 16;
    isSimulationRunning = false;
    isSimulationPaused = false;
    isDebugging = false;
    /**
     * The wait the program is in: how long it is in all, and how much of it has passed. Kept
     * while the simulation is paused, so that the rest of the wait is done after resuming.
     */
    delay = { total: 0, elapsed: 0, lastTick: 0, stepsTaken: 0 };
    /** Every timer of the step loop carries the ticket it was made with; an older one does nothing. */
    loopTicket = 0;
    /** The error the program gave in the step that just ran, or null. */
    programError = null;
    /** True when the last run ended by itself (the program ended or gave an error). */
    endedByItself = false;
    /**
     * Called when a run ends by itself, with the error that ended it or null. Set by the
     * controls, which show the buttons and the message.
     * @type {((error: Error | null) => void) | null}
     */
    onRunEnded = null;
    constructor(){
        this.board = new BoardState();
        this.simulationSandbox = new SimulationSandbox(this.board);
        this.initDebuggerState();
    }

    /**
     * This function initializes the debugger state to prepare it for step by step execution.
     */
    initDebuggerState() {
        this.debugger = {
            debuggerjs: null,
            code: "",
            blocks: {
                lastBlocks: [null, null],
                lastColours: [-1, -1],
                blockMapping: {}
            }
        };
    }

    setCurrentScenario(scenario){
        // Cleanup and destroy the previous scenario if it exists
        if (this.currentScenario) {
            this.currentScenario.destroy();
        }
        
        this.cancelLoop();
        this.board.setScenarioSonarDistance(null);
        scenario.initSimulationState(this.board);
        this.currentScenario = scenario;
        this.simulationSandbox.setCurrentScenario(this.currentScenario);
        this.resetDebugger();
        this.resetDwenguino();
        this.initScenario();
    }

    getCurrentScenario(){
        return this.currentScenario;
    }

    /**
     * Resets and initializes the current scenario by resetting the Dwenguino board state and 
     * the simulation display. Ensures that all events and interactions with the Dwenguino
     * board and scenario are handled appropriately.
     */
    initScenario(){
        // reset scenario state
        this.currentScenario.initSimulationState(this.board);
        this.currentScenario.initSimulationDisplay("");
    }

    /**
     * Reset the debugger for next execution
     */
    resetDebugger(){
        // delete debugger
        this.debugger.debuggerjs = null;
        this.debugger.code = "";
        this.debugger.blocks.blockMapping = {};
    }

    /**
    * Resets the virtual board state. 
    * Notify the current scenario of the reset by passing the new board state.
    */
   resetDwenguino() {
        // Reset the board state
        this.board.resetBoard(); 
    }

    /**
     * Reset the current scenario to the initial state and update it based on the current board state.
     */
    resetScenario(){
         // A timer of the step loop that was already set does nothing anymore.
         this.cancelLoop();
         this.endedByItself = false;

         // update the current scenario so it resets its state based on the current board state.
         if (this.currentScenario) {
             this.currentScenario.resetScenario(); 
             this.currentScenario.updateScenarioDisplay(this.board);
         }
    }

    /*
    * initialize the debugging environment
    */
   createDebugger(options = {}) {
    return debugjs.createDebugger(options);
   }

   initDebugger(code) {
        // reset debugger
        this.resetDebugger();
        // initialize simulation
        this.resetDwenguino();
        // get code
        this.debugger.code = code;

        // create execution context
        let context = {
            DwenguinoSimulation: this.simulationSandbox
        }
        // Add pin names as variables to the execution context
        let pinMapping = this.board.getPinMapping()
        for (let key in pinMapping){
            context[key] = pinMapping[key];
        }

        // create debugger
        // Suppress console errors from debugjs about sandbox attribute
        // (debugjs has a bug where it uses 'unsafe-eval' as a sandbox flag)
        const originalError = console.error;
        console.error = function(...args) {
            if (args[0] && args[0].includes && args[0].includes("'unsafe-eval' is an invalid sandbox flag")) {
                return; // Suppress this specific error
            }
            originalError.apply(console, args);
        };
        
        this.debugger.debuggerjs = this.createDebugger({
            iframeParentElement: document.getElementById('debug'),
            // declare context that should be available in debugger
            sandbox: context
        });
        
        // Restore original console.error
        console.error = originalError;

        this.programError = null;
        this.endedByItself = false;
        this.simulationSandbox.takePendingSleep();
        this.debugger.debuggerjs.machine.on('error', (err) => {
            // Kept for step(), which ends the run and tells the user.
            this.programError = err instanceof Error ? err : new Error(String(err && err.message || err));
        });

        var filename = 'DwenguinoSimulation';
        this.debugger.debuggerjs.load(this.debugger.code, filename);

        // Performs a single step to start the debugging process, hihglights the setup loop block.
        this.stepMachine();
        
    }

    /** Runs one step of the program. An error of the program is kept in programError. */
    stepMachine() {
        try {
            this.debugger.debuggerjs.machine.step();
        } catch (err) {
            this.programError = err instanceof Error ? err : new Error(String(err));
        }
    }

    /** Calls fn after ms, unless the loop was cancelled or started again in between. */
    schedule(fn, ms) {
        const ticket = this.loopTicket;
        setTimeout(() => {
            if (ticket === this.loopTicket) {
                fn();
            }
        }, ms);
    }

    /** Stops every timer of the step loop that is still to come, and forgets the wait. */
    cancelLoop() {
        this.loopTicket++;
        this.delay = { total: 0, elapsed: 0, lastTick: 0, stepsTaken: 0 };
        this.simulationSandbox.takePendingSleep();
    }

    /** @returns {boolean} true when the program is in a wait that is not over yet */
    isWaiting() {
        return this.delay.elapsed < this.delay.total;
    }

    /**
     * Goes on after a pause: with the rest of the wait the program was in, or else with the
     * next step.
     */
    resume() {
        this.loopTicket++; // a timer from before the pause does nothing anymore
        if (this.isWaiting()) {
            this.delay.lastTick = this.now();
            this.performDelayLoop(false);
        } else {
            this.step();
        }
    }

    /** The time in milliseconds; a function of its own so that a test can set the clock. */
    now() {
        return performance.now();
    }

    /**
     * Ends the run because the program ended or gave an error. The board and the scenario stay
     * as they are, so that the user sees where the program stopped; the next start resets them.
     * @param {Error | null} error
     */
    endRun(error) {
        this.cancelLoop();
        this.endedByItself = true;
        this.setIsSimulationRunning(false);
        this.setIsSimulationPaused(false);
        if (this.onRunEnded) {
            this.onRunEnded(error);
        }
    }

    /**
    * While the simulation is running, this function keeps being called with "speeddelay" timeouts in between
    * @param {boolean} once 
    */
   step(once = false) {
        if(!this.isDebugging && (this.isSimulationPaused || !this.isSimulationRunning)) {
            return;
        }

        if (once) {
            // A step does not wait: the rest of a wait the program was in is skipped.
            this.cancelLoop();
        }

        if(this.debugger.debuggerjs && !this.programError){
            // Execute the next step. The sandbox environment will update the board state
            this.stepMachine();
        }

        if (this.programError) {
            const error = this.programError;
            this.programError = null;
            // Show what the program did up to the error.
            this.currentScenario.updateScenarioDisplay(this.board);
            this.endRun(error);
            return;
        }

        // Update the scenario View
        this.currentScenario.updateScenario(this.board);

        // Did the program ask to wait in this step?
        const delayTime = this.simulationSandbox.takePendingSleep();
        if (delayTime <= 0 || once) {
            if (!once){
                this.schedule(() => this.step(), this.speedDelay);
            } else {
                this.setIsSimulationPaused(true);
            }
        } else {
            this.delay = { total: delayTime, elapsed: 0, lastTick: this.now(), stepsTaken: 0 };
            this.schedule(() => this.performDelayLoop(false), Math.min(this.speedDelay, delayTime));
        }
        this.checkForEnd();
    }

    /**
   *  This function iterates until the delay has passed
   * @param {boolean} once 
   */
  performDelayLoop(once) {
        // While paused the wait stands still: this.delay keeps how far it is, and resume() goes on.
        if (this.isSimulationPaused || !this.isSimulationRunning) {
            return;
        }

        // The wait is measured with the clock, not by counting timers (a timer of 16 ms takes
        // longer than 16 ms). A tab in the background gets few timers: it waits longer instead of
        // catching up in one burst.
        const now = this.now();
        const maxCatchUp = 4 * this.baseSpeedDelay;
        this.delay.elapsed += Math.min(Math.max(now - this.delay.lastTick, 0), maxCatchUp);
        this.delay.lastTick = now;

        // The program stands still, the scenario goes on: one update per 16 ms of the wait, as
        // many as were due since the last timer.
        const elapsed = Math.min(this.delay.elapsed, this.delay.total);
        const stepsDue = Math.floor(elapsed / this.baseSpeedDelay);
        while (this.delay.stepsTaken < stepsDue) {
            this.delay.stepsTaken++;
            if (this.currentScenario) {
                this.currentScenario.updateScenario(this.board);
            }
        }

        if (this.isWaiting()) {
            const rest = this.delay.total - this.delay.elapsed;
            this.schedule(() => this.performDelayLoop(once), Math.min(this.speedDelay, rest));
        } else {
            this.delay = { total: 0, elapsed: 0, lastTick: 0, stepsTaken: 0 };
            this.step();
        }
    }

    /**
    * Displays the values of the variables during the simulation
    */
    handleScope() {
        var scope = this.debugger.debuggerjs.machine.getCurrentStackFrame().scope;
        for (var i in scope) {
            var item = scope[i];
            var value = this.debugger.debuggerjs.machine.$runner.gen.stackFrame.evalInScope(item.name);
        }
    }

    /**
    * Checks if the simulation has been interrupted
    */
    checkForEnd() {
        if ((this.isSimulationRunning || this.isSimulationPaused) &&
            this.debugger.debuggerjs.machine.halted) {
            this.endRun(null);
        }
    }

    setIsSimulationRunning(isSimulationRunning){
        this.isSimulationRunning = isSimulationRunning;
        if (this.currentScenario) {
            this.currentScenario.setIsSimulationRunning(this.isSimulationRunning);
        }
    }

    setIsSimulationPaused(isSimulationPaused){
        this.isSimulationPaused = isSimulationPaused;
        if (this.currentScenario) {
            this.currentScenario.setIsSimulationPaused(this.isSimulationPaused);
        }
    }

    setIsDebugging(isDebugging){
        this.isDebugging = isDebugging;
    }
}

export default BaseSimulationRunner;