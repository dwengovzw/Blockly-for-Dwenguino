/**
 * Runs the program of the workspace in the simulator (REFACTORING_PLAN.md, A12.2).
 *
 * It joins three things: the program (program_runner.ts, which owns the simulated clock), the
 * board with the functions the program calls (board_state.ts, simulation_sandbox.js), and the
 * scenario that shows it. The board is the one that is selected in the IDE. Once per frame of
 * the browser it lets the program advance, gives the scenario its steps, and shows the block the
 * program is at and what the board has to say about the program (its notes).
 *
 * The states: stopped, running, paused, or ended by itself (the program ended or gave an error;
 * the board and the scenario then stay as they were, and the next start clears them).
 */
import BoardState, { type BoardNote } from "./board_state.ts";
import type { BoardKey } from "../../../../../shared/types/boards";
import { selectedBoard } from "./selected_board.ts";
import SimulationSandbox from "./simulation_sandbox.js";
import { ProgramRunner, ProgramSyntaxError, type Pace } from "./program_runner.ts";
import { generateProgram } from "./program_code.ts";

/** Simulated time is "slower than the clock" below this share of real time, and normal again above the second. */
const SLOW_BELOW = 0.9;
const NORMAL_ABOVE = 0.97;
/** The real time over which the share is measured, in ms. */
const SLOW_WINDOW_MS = 500;
/** So many measurements in a row must be slow: one frame that hangs is not a slow computer. */
const SLOW_WINDOWS = 2;
/** A frame this long is a tab that was hidden or a computer that slept, not a slow computer. */
const HIDDEN_FRAME_MS = 1000;

/** How the runner asks for its next frame; a test gives its own. */
export interface FrameClock {
    now(): number;
    request(callback: () => void): void;
}

const browserClock: FrameClock = {
    now: () => performance.now(),
    request: (callback) => {
        if (typeof requestAnimationFrame === "function") {
            requestAnimationFrame(() => callback());
        } else {
            setTimeout(callback, 16);
        }
    },
};

class SimulationRunner {
    board: BoardState;
    simulationSandbox: any;
    currentScenario: any = null;
    logger: any;
    workspace: any;
    simulationViewContainerId = "db_simulator_panes";

    isSimulationRunning = false;
    isSimulationPaused = false;
    /** True when the last run ended by itself (the program ended or gave an error). */
    endedByItself = false;
    /** The speed the user chose. */
    pace: Pace = "realtime";
    /**
     * Called when a run ends by itself, with the error that ended it or null. Set by the
     * controls, which show the buttons and the message.
     */
    onRunEnded: ((error: Error | null) => void) | null = null;
    /** Called when simulated time starts to run slower than the clock, and when it keeps up again. */
    onSlowMotion: ((slow: boolean) => void) | null = null;
    /** Called when the notes of the board change: all notes of this run, or none after a start or a stop. */
    onNotes: ((notes: BoardNote[]) => void) | null = null;

    program: ProgramRunner;
    private clock: FrameClock;
    /** Every frame that was asked for carries the ticket it was asked with; an older one does nothing. */
    private frameTicket = 0;
    private lastFrameTime = 0;
    private shownBlock: string | null = null;
    private slowWindow = { real: 0, simulated: 0 };
    private slowWindows = 0;
    private slow = false;
    private shownNotes = 0;

    constructor(logger: any, workspace: any, clock: FrameClock = browserClock) {
        this.logger = logger;
        this.workspace = workspace;
        this.clock = clock;
        this.board = new BoardState(selectedBoard());
        this.simulationSandbox = new SimulationSandbox(this.board);
        this.program = new ProgramRunner({
            functions: this.simulationSandbox.programFunctions(),
            constants: BoardState.pinConstants(),
            scenarioStep: () => this.scenarioStep(),
            now: () => this.clock.now(),
        });
        this.board.setClock(() => this.program.simTime);
    }

    /**
     * Another board is selected: a run stops, and the scenario is shown again with that board.
     */
    setBoard(board: BoardKey): void {
        if (board === this.board.boardKey) {
            return;
        }
        this.cancelFrames();
        this.setIsSimulationRunning(false);
        this.setIsSimulationPaused(false);
        this.setSlow(false);
        this.endedByItself = false;
        this.board.setBoard(board);
        this.showBlock(null);
        this.showNotes();
        if (this.currentScenario) {
            this.setCurrentScenario(this.currentScenario);
        }
    }

    /** One step of the scenario: the board closes its step first (how bright each LED was). */
    private scenarioStep(): void {
        this.board.tick();
        if (this.currentScenario) {
            this.currentScenario.updateScenario(this.board);
        }
    }

    /** The run stands still: the scenario shows the board as it is at this moment. */
    private showStandstill(): void {
        this.board.settle();
        if (this.currentScenario && typeof this.currentScenario.updateBoardDisplay === "function") {
            this.currentScenario.updateBoardDisplay(this.board);
        }
    }

    setCurrentScenario(scenario: any): void {
        if (this.currentScenario) {
            this.currentScenario.destroy();
        }
        this.cancelFrames();
        this.board.setScenarioSonarDistance(null);
        scenario.initSimulationState(this.board);
        this.currentScenario = scenario;
        this.simulationSandbox.setCurrentScenario(this.currentScenario);
        this.resetDwenguino();
        this.initScenario();
    }

    getCurrentScenario(): any {
        return this.currentScenario;
    }

    initScenario(): void {
        this.currentScenario.initSimulationState(this.board);
        this.currentScenario.initSimulationDisplay(this.simulationViewContainerId);
    }

    /** Puts the simulated board back in its first state, and shows no block as running and no note. */
    resetDwenguino(): void {
        this.board.resetBoard();
        this.showBlock(null);
        this.showNotes();
    }

    /** Puts the scenario back in its first state and shows it. */
    resetScenario(): void {
        this.cancelFrames();
        this.endedByItself = false;
        if (this.currentScenario) {
            this.currentScenario.resetScenario();
            this.currentScenario.updateScenarioDisplay(this.board);
        }
    }

    /** Sets the speed; it also holds for a run that is going on. */
    setPace(pace: Pace): void {
        this.pace = pace;
        this.setSlow(false);
        this.slowWindow = { real: 0, simulated: 0 };
        this.slowWindows = 0;
    }

    /**
     * Start: runs the program of the workspace from its beginning.
     * @returns false when the program cannot be read; onRunEnded was then called with the cause
     */
    start(): boolean {
        if (!this.load()) {
            return false;
        }
        this.setIsSimulationRunning(true);
        this.setIsSimulationPaused(false);
        this.requestFrames();
        return true;
    }

    /** Pause: the program and the scenario stand still; a wait keeps the time it has left. */
    pause(): void {
        this.cancelFrames();
        this.setIsSimulationPaused(true);
        this.setIsSimulationRunning(false);
        this.showStandstill();
    }

    /** Goes on after a pause. */
    resume(): void {
        this.setIsSimulationRunning(true);
        this.setIsSimulationPaused(false);
        this.requestFrames();
    }

    /**
     * Step: runs one block and pauses before the next. From stopped it starts the program and
     * pauses before its first block. A block that waits is played; a step during that wait cuts
     * the wait short.
     */
    stepOnce(): void {
        this.cancelFrames();
        if (!this.isSimulationRunning && !this.isSimulationPaused && !this.load()) {
            return;
        }
        this.setIsSimulationPaused(true);
        this.setIsSimulationRunning(false);
        this.program.step();
        this.afterProgram();
        if (this.program.stepping) {
            this.requestFrames(); // the block waits: the wait is played
        }
    }

    /** Stop: ends the run and clears the board and the scenario. */
    stop(): void {
        this.cancelFrames();
        this.setIsSimulationRunning(false);
        this.setIsSimulationPaused(false);
        this.setSlow(false);
        this.resetDwenguino();
        this.resetScenario();
    }

    setIsSimulationRunning(isSimulationRunning: boolean): void {
        this.isSimulationRunning = isSimulationRunning;
        if (this.currentScenario) {
            this.currentScenario.setIsSimulationRunning(this.isSimulationRunning);
        }
    }

    setIsSimulationPaused(isSimulationPaused: boolean): void {
        this.isSimulationPaused = isSimulationPaused;
        if (this.currentScenario) {
            this.currentScenario.setIsSimulationPaused(this.isSimulationPaused);
        }
    }

    /** Clears what the last run left, and puts the program of the workspace at its start. */
    private load(): boolean {
        this.cancelFrames();
        this.resetDwenguino();
        if (this.endedByItself) {
            this.resetScenario();
        }
        this.endedByItself = false;
        this.setSlow(false);
        this.slowWindow = { real: 0, simulated: 0 };
        this.slowWindows = 0;
        try {
            this.program.load(generateProgram(this.workspace));
        } catch (error) {
            if (error instanceof ProgramSyntaxError) {
                this.showBlock(error.blockId);
            }
            this.endRun(error instanceof Error ? error : new Error(String(error)));
            return false;
        }
        return true;
    }

    private requestFrames(): void {
        const ticket = ++this.frameTicket;
        this.lastFrameTime = this.clock.now();
        this.clock.request(() => this.frame(ticket));
    }

    /** A frame that was asked for does nothing anymore. */
    private cancelFrames(): void {
        this.frameTicket++;
    }

    private frame(ticket: number): void {
        if (ticket !== this.frameTicket) {
            return;
        }
        const now = this.clock.now();
        const real = now - this.lastFrameTime;
        this.lastFrameTime = now;
        this.program.frame(real, this.pace);
        this.watchPace();
        this.afterProgram();
        // A run goes on until it is paused, stopped or ended; a step until its wait is over.
        if (ticket === this.frameTicket && (this.isSimulationRunning || this.program.stepping)) {
            this.clock.request(() => this.frame(ticket));
        }
    }

    /** Shows where the program is, and ends the run when the program has ended. */
    private afterProgram(): void {
        this.showBlock(this.program.currentBlock);
        this.showNotes();
        if (this.program.ended) {
            // Show what the program did up to its end: it can end before the scenario's first
            // step, and only a step of the scenario redraws the board.
            this.board.settle();
            if (this.currentScenario) {
                this.currentScenario.updateScenario(this.board);
            }
            this.endRun(this.program.error);
        } else if (!this.isSimulationRunning && !this.program.stepping) {
            this.showStandstill(); // a step is done
        }
    }

    /** Tells the controls when the board has other notes than the ones that are shown. */
    private showNotes(): void {
        const notes = this.board.getNotes();
        if (notes.length !== this.shownNotes) {
            this.shownNotes = notes.length;
            if (this.onNotes) {
                this.onNotes(notes);
            }
        }
    }

    /**
     * Ends the run because the program ended or gave an error. The board and the scenario stay
     * as they are, so that the user sees where the program stopped; the next start clears them.
     */
    private endRun(error: Error | null): void {
        this.cancelFrames();
        this.endedByItself = true;
        this.setIsSimulationRunning(false);
        this.setIsSimulationPaused(false);
        this.setSlow(false);
        if (this.onRunEnded) {
            this.onRunEnded(error);
        }
    }

    /** Tells the user when simulated time runs slower than the clock, in real time only. */
    private watchPace(): void {
        if (this.pace !== "realtime" || this.program.stepping || this.program.lastFrame.real > HIDDEN_FRAME_MS) {
            return;
        }
        this.slowWindow.real += this.program.lastFrame.real;
        this.slowWindow.simulated += this.program.lastFrame.simulated;
        if (this.slowWindow.real >= SLOW_WINDOW_MS) {
            const share = this.slowWindow.simulated / this.slowWindow.real;
            if (share < SLOW_BELOW) {
                this.slowWindows++;
                if (this.slowWindows >= SLOW_WINDOWS) {
                    this.setSlow(true);
                }
            } else {
                this.slowWindows = 0;
                if (share > NORMAL_ABOVE) {
                    this.setSlow(false);
                }
            }
            this.slowWindow = { real: 0, simulated: 0 };
        }
    }

    private setSlow(slow: boolean): void {
        if (slow !== this.slow) {
            this.slow = slow;
            if (this.onSlowMotion) {
                this.onSlowMotion(slow);
            }
        }
    }

    /** Marks the block the program is at in the workspace; null marks none. */
    private showBlock(id: string | null): void {
        if (id === this.shownBlock) {
            return;
        }
        this.shownBlock = id;
        if (this.workspace && typeof this.workspace.highlightBlock === "function") {
            this.workspace.highlightBlock(id);
        }
    }
}

export default SimulationRunner;
