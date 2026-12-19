/**
 * The gripper scenario (REFACTORING_PLAN.md A17): a gripper of the Grip->IT kit above a table
 * with a cube, moved by the servos of the board. Which gripper is built is a setting of the
 * project. The gripper itself is gripper_kit.ts (data and formulas), what happens to it and the
 * cube gripper_scene.ts (the physics), its picture gripper_view.ts; this file joins them to the
 * board and the pane. The arm and the task come in A17.4.
 */
import type BoardState from "../../simulation/board_state.ts";
import type { RunState, Scenario, ScenarioSettingsOfOne } from "../scenario.ts";
import type { JsonValue } from "../../../../../../shared/types/scenario_document.ts";
import DwenguinoBoardSimulation from "../dwenguino_board_simulation.js";
import { makeFieldAndBoard } from "../field_and_board.ts";
import { DEFAULT_GRIPPER, FINGERTIPS, FINGER_COUNTS, MECHANISMS, gripperFrom, type GripperConfig } from "./gripper_kit.ts";
import GripperScene, { type SceneState } from "./gripper_scene.ts";
import { loadKitModel } from "./kit_model.ts";
import type GripperView from "./gripper_view.ts";

declare const settings: { basepath: string };
declare const DwengoUI: { t(id: string): string };

const MODEL = "DwenguinoIDE/models/gripper_kit.glb";
/** The most simulated time the scene follows in one go (seconds): at a high speed of the simulator it falls behind instead of holding up the page. */
const MOST_AT_ONCE = 0.1;

class GripperScenario implements Scenario {
    readonly name: string;
    private readonly picture: any;
    private readonly listeners: (() => void)[] = [];
    private config: GripperConfig = { ...DEFAULT_GRIPPER };
    private scene = new GripperScene(this.config);
    /** How many servo connectors the board has. */
    private servos = 0;
    private panes: { field: HTMLElement; board: HTMLElement } | null = null;
    private view: GripperView | null = null;
    private note: HTMLElement | null = null;
    private choice: HTMLElement | null = null;
    private hint: HTMLElement | null = null;

    constructor(logger: unknown, name: string) {
        this.name = name;
        this.picture = new DwenguinoBoardSimulation(logger);
    }

    /** The gripper that is built and what it and the cube are doing, for checks and tests. */
    getGripper(): { config: GripperConfig } & SceneState {
        return { config: { ...this.config }, ...this.scene.state() };
    }

    init(board: BoardState, containerId: string): void {
        const container = document.getElementById(containerId);
        if (!container) {
            return;
        }
        container.replaceChildren();
        const panes = makeFieldAndBoard(containerId);
        this.panes = panes;
        const stage = document.createElement("div");
        stage.className = "sim_gripper_stage";
        this.note = document.createElement("p");
        this.note.className = "sim_gripper_note";
        this.note.setAttribute("role", "status");
        this.note.textContent = DwengoUI.t("gripper.loading");
        stage.appendChild(this.note);
        panes.field.append(stage, this.makeChoice());

        this.servos = board.definition.parts.servos.length;
        this.scene = new GripperScene(this.config);
        this.tellShared();
        this.picture.resetScenario();
        this.picture.initSimulationState(board);
        this.picture.initSimulationDisplay(panes.board.id);

        // The model and three.js are fetched when the scenario is first shown, and kept.
        Promise.all([loadKitModel(settings.basepath + MODEL), import(/* webpackChunkName: "scenario-gripper-view" */ "./gripper_view.ts")])
            .then(([meshes, module]) => {
                if (this.panes !== panes) {
                    return; // The user left the scenario while it loaded.
                }
                try {
                    this.view = new module.default(stage, meshes, DwengoUI.t("gripper.view"));
                } catch (error) {
                    this.say(DwengoUI.t("gripper.no3d"));
                    return;
                }
                this.say("");
                this.show();
            })
            .catch(() => {
                if (this.panes === panes) {
                    this.say(DwengoUI.t("gripper.noModel"));
                }
            });
    }

    update(dt: number, board: BoardState): void {
        const servos = Math.max(1, board.definition.parts.servos.length);
        // Finger 1 is on the board's first servo connector, as in the kit's sketch; on a board
        // with fewer servo connectors than fingers they share.
        this.scene.setServos(Array.from({ length: this.config.fingers }, (_, finger) => board.getServoAngle((finger % servos) + 1)));
        this.scene.advance(Math.min(dt / 1000, MOST_AT_ONCE));
        this.show();
        this.picture.updateScenario(board);
    }

    render(board: BoardState): void {
        this.show();
        this.picture.updateScenarioDisplay(board);
    }

    reset(board: BoardState): void {
        // The fingers open and the cube is back in its place.
        this.scene = new GripperScene(this.config);
        this.picture.resetScenario();
        this.show();
    }

    setRunState(state: RunState): void {
        this.picture.setIsSimulationRunning(state === "running");
        this.picture.setIsSimulationPaused(state === "paused");
    }

    destroy(): void {
        this.picture.destroy();
        this.view?.destroy();
        this.view = null;
        this.panes?.field.remove();
        this.panes?.board.remove();
        this.panes = null;
        this.note = null;
        this.choice = null;
        this.hint = null;
    }

    getSettings(): ScenarioSettingsOfOne {
        return { mechanism: this.config.mechanism, fingers: this.config.fingers, fingertip: this.config.fingertip };
    }

    applySettings(values: ScenarioSettingsOfOne): void {
        this.build(gripperFrom(values.mechanism, values.fingers, values.fingertip));
    }

    getDocument(): JsonValue | null {
        return null;
    }

    applyDocument(data: JsonValue, version: number): void {
    }

    addStateHasChangedListener(listener: () => void): void {
        this.listeners.push(listener);
    }

    /** Builds another gripper: its fingers start open. */
    private build(config: GripperConfig): void {
        this.config = config;
        this.scene = new GripperScene(config);
        for (const select of this.choice?.querySelectorAll("select") ?? []) {
            select.value = String(this.config[select.name as keyof GripperConfig]);
            // The flexible arm is a finger of its own, without a tip.
            select.disabled = select.name === "fingertip" && config.mechanism === "flexible";
        }
        this.tellShared();
        this.show();
    }

    private show(): void {
        const state = this.scene.state();
        this.view?.show(this.config, state);
        // The scene as numbers, for checks and for tools that read the page.
        if (this.panes) {
            const data = this.panes.field.dataset;
            data.gripper = `${this.config.mechanism} ${this.config.fingers} ${this.config.fingertip}`;
            data.angles = state.angles.map((angle) => angle.toFixed(1)).join(" ");
            // In whole millimetres (and no "-0").
            const millimetres = (value: number) => String(Math.round(value * 1000) || 0);
            data.lifted = millimetres(state.lifted);
            data.object = state.object.centre.map(millimetres).join(" ");
            data.held = String(state.held);
        }
    }

    private say(text: string): void {
        if (this.note) {
            this.note.textContent = text;
            this.note.hidden = text === "";
        }
    }

    /** Says, where the gripper is chosen, that fingers share a servo on this board. */
    private tellShared(): void {
        if (this.hint) {
            this.hint.hidden = this.servos === 0 || this.servos >= this.config.fingers;
        }
    }

    /** The choice of gripper: closed until the user opens it. */
    private makeChoice(): HTMLElement {
        const details = document.createElement("details");
        details.className = "sim_gripper_choice";
        details.dataset.picture = "no";
        const summary = document.createElement("summary");
        summary.textContent = DwengoUI.t("gripper.choose");
        details.appendChild(summary);
        const add = (name: keyof GripperConfig, label: string, options: [string, string][]) => {
            const row = document.createElement("label");
            const text = document.createElement("span");
            text.textContent = DwengoUI.t(label);
            const select = document.createElement("select");
            select.name = name;
            for (const [value, shown] of options) {
                select.add(new Option(shown, value));
            }
            select.value = String(this.config[name]);
            select.addEventListener("change", () => {
                const chosen = { ...this.config, [name]: name === "fingers" ? Number(select.value) : select.value };
                this.build(gripperFrom(chosen.mechanism, chosen.fingers, chosen.fingertip));
                this.listeners.forEach((listener) => listener());
            });
            row.append(text, select);
            details.appendChild(row);
        };
        add("mechanism", "gripper.mechanism", MECHANISMS.map((value) => [value, DwengoUI.t(`gripper.mechanism_${value}`)]));
        add("fingers", "gripper.fingers", FINGER_COUNTS.map((value) => [String(value), String(value)]));
        add("fingertip", "gripper.fingertip", FINGERTIPS.map((value) => [value, DwengoUI.t(`gripper.fingertip_${value}`)]));
        this.hint = document.createElement("p");
        this.hint.className = "sim_gripper_hint";
        this.hint.textContent = DwengoUI.t("gripper.shared");
        this.hint.hidden = true;
        details.appendChild(this.hint);
        this.choice = details;
        for (const select of details.querySelectorAll("select")) {
            select.disabled = select.name === "fingertip" && this.config.mechanism === "flexible";
        }
        return details;
    }
}

export default GripperScenario;
