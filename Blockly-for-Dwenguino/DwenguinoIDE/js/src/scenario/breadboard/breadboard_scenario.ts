/**
 * The breadboard (REFACTORING_PLAN.md A12.7): the Dwengo expansion shield with its breadboard
 * above, the selected board under it. The user builds a circuit on it, which is the scenario's
 * document and is saved with the project.
 *
 * The circuit and what can be done with it are in circuit.ts and editing.ts; the editor on the
 * page is <dwengo-breadboard-editor> (dashboards/js/src/components/ide/breadboard_editor.ts).
 * This file puts the two in the simulator. The circuit does not react to the program yet: the
 * solver is A12.8 and the run A12.9.
 */
import type BoardState from "../../simulation/board_state.ts";
import type { RunState, Scenario, ScenarioSettingsOfOne } from "../scenario.ts";
import type { JsonValue } from "../../../../../../shared/types/scenario_document.ts";
import DwenguinoBoardSimulation from "../dwenguino_board_simulation.js";
import { makeFieldAndBoard } from "../field_and_board.ts";
import { EMPTY_CIRCUIT, fromDocument, isEmpty, toDocument, type Circuit } from "./circuit.ts";

/** What this file uses of <dwengo-breadboard-editor>. */
interface EditorElement extends HTMLElement {
    circuit: Circuit;
}

class BreadboardScenario implements Scenario {
    readonly name: string;
    private readonly picture: any;
    private circuit: Circuit = EMPTY_CIRCUIT;
    private editor: EditorElement | null = null;
    private panes: { field: HTMLElement; board: HTMLElement } | null = null;
    private readonly listeners: (() => void)[] = [];
    private readonly onCircuitChange = (event: Event): void => {
        this.circuit = (event as CustomEvent<{ circuit: Circuit }>).detail.circuit;
        this.listeners.forEach((listener) => listener());
    };

    constructor(logger: unknown, name: string) {
        this.name = name;
        this.picture = new DwenguinoBoardSimulation(logger);
    }

    /** The circuit as it is now. */
    getCircuit(): Circuit {
        return this.circuit;
    }

    init(board: BoardState, containerId: string): void {
        const container = document.getElementById(containerId);
        if (!container) {
            return;
        }
        container.replaceChildren();
        this.panes = makeFieldAndBoard(containerId);
        this.panes.field.classList.add("sim_breadboard_field");

        this.editor = document.createElement("dwengo-breadboard-editor") as EditorElement;
        this.editor.id = "sim_breadboard";
        this.editor.circuit = this.circuit;
        this.editor.addEventListener("circuit-change", this.onCircuitChange);
        this.panes.field.appendChild(this.editor);

        this.picture.resetScenario();
        this.picture.initSimulationState(board);
        this.picture.initSimulationDisplay(this.panes.board.id);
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
        this.picture.destroy();
        this.editor?.removeEventListener("circuit-change", this.onCircuitChange);
        this.panes?.field.remove();
        this.panes?.board.remove();
        this.panes = null;
        this.editor = null;
    }

    getSettings(): ScenarioSettingsOfOne {
        return {};
    }

    applySettings(settings: ScenarioSettingsOfOne): void {
    }

    getDocument(): JsonValue | null {
        return isEmpty(this.circuit) ? null : (toDocument(this.circuit) as unknown as JsonValue);
    }

    applyDocument(data: JsonValue, version: number): void {
        this.circuit = fromDocument(data, version);
        if (this.editor) {
            this.editor.circuit = this.circuit;
        }
    }

    addStateHasChangedListener(listener: () => void): void {
        this.listeners.push(listener);
    }
}

export default BreadboardScenario;
