/**
 * The scenario with only the board (REFACTORING_PLAN.md A12.4): the picture of the selected
 * board, with its LEDs, LCD, buttons, buzzer and a sonar the user sets with a slider. The
 * picture itself is scenario/dwenguino_board_simulation.js, which the other scenarios show too.
 */
import type BoardState from "../../simulation/board_state.ts";
import type { RunState, Scenario, ScenarioSettingsOfOne } from "../scenario.ts";
import type { JsonValue } from "../../../../../../shared/types/scenario_document.ts";
import DwenguinoBoardSimulation from "../dwenguino_board_simulation.js";

const PANE_ID = "db_simulator_top_pane";

class BoardScenario implements Scenario {
    readonly name: string;
    private picture: any;
    private pane: HTMLElement | null = null;

    constructor(logger: unknown, name: string) {
        this.name = name;
        this.picture = new DwenguinoBoardSimulation(logger);
    }

    init(board: BoardState, containerId: string): void {
        const container = document.getElementById(containerId);
        if (!container) {
            return;
        }
        container.replaceChildren();
        this.pane = document.createElement("div");
        this.pane.id = PANE_ID;
        this.pane.className = "sim_board_only";
        container.appendChild(this.pane);
        this.picture.resetScenario();
        this.picture.initSimulationState(board);
        this.picture.initSimulationDisplay(PANE_ID);
        document.getElementById("sim_board")?.classList.add("sim_board_row_placement");
        this.picture.updateScenarioDisplay(board);
    }

    update(dt: number, board: BoardState): void {
        this.picture.updateScenario(board);
    }

    render(board: BoardState): void {
        this.picture.updateScenarioDisplay(board);
    }

    reset(board: BoardState): void {
        this.picture.resetScenario();
    }

    setRunState(state: RunState): void {
        this.picture.setIsSimulationRunning(state === "running");
        this.picture.setIsSimulationPaused(state === "paused");
    }

    destroy(): void {
        this.picture.stopSound();
        this.pane?.remove();
        this.pane = null;
    }

    getSettings(): ScenarioSettingsOfOne {
        return {};
    }

    applySettings(settings: ScenarioSettingsOfOne): void {
    }

    getDocument(): JsonValue | null {
        return null;
    }

    applyDocument(data: JsonValue, version: number): void {
    }

    addStateHasChangedListener(listener: () => void): void {
        // Nothing of this scenario is saved, so nothing changes.
    }
}

export default BoardScenario;
