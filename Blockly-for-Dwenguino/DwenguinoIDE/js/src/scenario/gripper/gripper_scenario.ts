/**
 * The gripper scenario (REFACTORING_PLAN.md A17): a gripper of the Grip->IT kit above a table
 * with an object (a cube, or one of the soft objects of objects.ts), on an arm that does a fixed pick and place. The program moves the fingers with the
 * servos of the board; the arm waits twice for the button of the gripper, which the user presses
 * in the pane and the program reads on a pin; or, when the user chooses so, it sends "close" and
 * "open" itself as the real arm does over Bluetooth (A17.5). A program can also read the sensor
 * module of the first finger. Which gripper is built, the object, the three numbers of the task and what
 * gives the signal are settings of the project. The gripper itself is gripper_kit.ts (data and formulas), the
 * arm's motion and the result pick_place.ts, what happens to gripper and cube gripper_scene.ts
 * (the physics), the picture gripper_view.ts; this file joins them to the board and the pane.
 */
import type BoardState from "../../simulation/board_state.ts";
import type { RunState, Scenario, ScenarioSettingsOfOne } from "../scenario.ts";
import type { JsonValue } from "../../../../../../shared/types/scenario_document.ts";
import DwenguinoBoardSimulation from "../dwenguino_board_simulation.js";
import { makeFieldAndBoard } from "../field_and_board.ts";
import { DEFAULT_GRIPPER, FINGERTIPS, FINGER_COUNTS, MECHANISMS, gripperFrom, type GripperConfig } from "./gripper_kit.ts";
import GripperScene, { SIGNALS, usualDown, type SceneState, type Signal } from "./gripper_scene.ts";
import { NUMBER_LIMITS, type TaskNumbers } from "./pick_place.ts";
import { OBJECT_NAMES, objectFrom, type ObjectName } from "./objects.ts";
import { loadKitModel } from "./kit_model.ts";
import type GripperView from "./gripper_view.ts";

declare const settings: { basepath: string };
declare const DwengoUI: { t(id: string): string };

const MODEL = "DwenguinoIDE/models/gripper_kit.glb";
/** The most simulated time the scene follows in one go (seconds): at a high speed of the simulator it falls behind instead of holding up the page. */
const MOST_AT_ONCE = 0.1;
/**
 * The button of the gripper: a push button between this pin and ground, read with a pull-up as
 * the other buttons, so a program reads 0 while it is pressed. The pin is a placeholder until the
 * kit's wiring for the competition is known; the text "gripper.button_pin" names it too.
 */
export const BUTTON = { pin: "D4", pressed: 0, released: 1 };

/** The three numbers as the user sets them, in millimetres; `down` only when the user chose it. */
type Chosen = { offsetX: number; offsetY: number; down?: number };
const whole = (value: unknown, low: number, high: number): number | undefined =>
    typeof value === "number" && Number.isFinite(value) ? Math.round(Math.min(high, Math.max(low, value))) : undefined;
const MOST_OFFSET = NUMBER_LIMITS.offset * 1000, DOWN_FROM = NUMBER_LIMITS.down[0] * 1000, DOWN_TO = NUMBER_LIMITS.down[1] * 1000;

class GripperScenario implements Scenario {
    readonly name: string;
    private readonly picture: any;
    private readonly listeners: (() => void)[] = [];
    private config: GripperConfig = { ...DEFAULT_GRIPPER };
    private chosen: Chosen = { offsetX: 0, offsetY: 0 };
    private signal: Signal = "button";
    private object: ObjectName = "cube";
    private scene = new GripperScene(this.config);
    private running = false;
    private board: BoardState | null = null;
    /** How many servo connectors the board has. */
    private servos = 0;
    private panes: { field: HTMLElement; board: HTMLElement } | null = null;
    private view: GripperView | null = null;
    private note: HTMLElement | null = null;
    private choice: HTMLElement | null = null;
    private hint: HTMLElement | null = null;
    private status: HTMLElement | null = null;
    private button: HTMLButtonElement | null = null;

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
        panes.field.append(stage, this.makeChoice(), this.makeTaskBar());

        this.servos = board.definition.parts.servos.length;
        this.board = board;
        this.tellButton();
        this.scene = this.makeScene();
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
        this.board = board;
        this.tellButton();
        this.show();
        this.picture.updateScenario(board);
    }

    render(board: BoardState): void {
        this.show();
        this.picture.updateScenarioDisplay(board);
    }

    reset(board: BoardState): void {
        // The arm is back at its start, the fingers open and the cube in its place.
        this.scene = this.makeScene();
        this.board = board;
        this.tellButton();
        this.picture.resetScenario();
        this.show();
    }

    setRunState(state: RunState): void {
        this.running = state === "running";
        // Also at Start, after the board was cleared: the program's first read finds the button released.
        this.tellButton();
        this.show();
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
        this.board = null;
        this.note = null;
        this.choice = null;
        this.hint = null;
        this.status = null;
        this.button = null;
    }

    /** Puts the button of the gripper on its pin of the board. */
    private tellButton(): void {
        this.board?.setInput(BUTTON.pin, this.scene.buttonDown() ? BUTTON.pressed : BUTTON.released);
    }

    /** The user presses the button of the gripper (the pane's button, and tests). */
    pressButton(): void {
        if (this.running && this.scene.press()) {
            this.show();
        }
    }

    getSettings(): ScenarioSettingsOfOne {
        return { mechanism: this.config.mechanism, fingers: this.config.fingers, fingertip: this.config.fingertip, ...this.chosen, signal: this.signal, object: this.object };
    }

    applySettings(values: ScenarioSettingsOfOne): void {
        const down = whole(values.down, DOWN_FROM, DOWN_TO);
        this.chosen = {
            offsetX: whole(values.offsetX, -MOST_OFFSET, MOST_OFFSET) ?? 0,
            offsetY: whole(values.offsetY, -MOST_OFFSET, MOST_OFFSET) ?? 0,
            ...(down === undefined ? {} : { down }),
        };
        this.signal = values.signal === "bluetooth" ? "bluetooth" : "button";
        this.object = objectFrom(values.object);
        this.build(gripperFrom(values.mechanism, values.fingers, values.fingertip));
    }

    // What a program can ask (index.ts gives these to it).

    /** The arm has said "close" over Bluetooth and not yet "open". */
    armAsksClose(): boolean {
        return this.scene.closeAsked();
    }

    /** The pressure sensor of the first finger: 0 to 4095. */
    pressure(): number {
        return this.scene.pressure();
    }

    /** The distance sensor of the first finger: millimetres. */
    distance(): number {
        return this.scene.distance();
    }

    getDocument(): JsonValue | null {
        return null;
    }

    applyDocument(data: JsonValue, version: number): void {
    }

    addStateHasChangedListener(listener: () => void): void {
        this.listeners.push(listener);
    }

    /** The three numbers of the task, in metres. */
    private numbers(): Partial<TaskNumbers> {
        const { offsetX, offsetY, down } = this.chosen;
        return { offsetX: offsetX / 1000, offsetY: offsetY / 1000, ...(down === undefined ? {} : { down: down / 1000 }) };
    }

    private makeScene(): GripperScene {
        return new GripperScene(this.config, { object: this.object, numbers: this.numbers(), signal: this.signal });
    }

    /** Builds another gripper, or the same one for other numbers: the task starts again. */
    private build(config: GripperConfig): void {
        this.config = config;
        this.scene = this.makeScene();
        for (const select of this.choice?.querySelectorAll("select") ?? []) {
            select.value = select.name === "signal" ? this.signal : select.name === "object" ? this.object : String(this.config[select.name as keyof GripperConfig]);
            // The flexible arm is a finger of its own, without a tip.
            select.disabled = select.name === "fingertip" && config.mechanism === "flexible";
        }
        for (const input of this.choice?.querySelectorAll("input") ?? []) {
            // Until the user chooses how far down, it is what is usual for the gripper.
            input.value = String(this.chosen[input.name as keyof Chosen] ?? Math.round(usualDown(config) * 1000));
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
            data.wrist = state.wrist.map(millimetres).join(" ");
            data.object = state.object.centre.map(millimetres).join(" ");
            data.objectName = state.object.name;
            data.damage = `${state.damage.state} ${state.damage.millimetres}`;
            data.held = String(state.held);
            data.phase = state.phase;
            data.result = state.result?.outcome ?? "";
            data.signal = this.signal;
            data.closeAsked = String(state.closeAsked);
            data.pressure = String(state.pressure);
            data.distance = String(state.distance);
        }
        if (this.status) {
            let text = DwengoUI.t(state.result ? `gripper.result_${state.result.outcome}`
                : state.waiting === "grasp" ? "gripper.status_waitGrasp"
                : state.waiting === "release" ? "gripper.status_waitRelease"
                : this.running || state.phase !== "start" ? "gripper.status_moving" : "gripper.status_ready");
            // What the run did to an object that can be damaged: a word, and how far its shape stays off.
            const damage = state.result?.damage;
            if (damage && this.object !== "cube") {
                text += ` ${DwengoUI.t(`gripper.damage_${damage.state}`)}${damage.state === "whole" ? "" : ` (${damage.millimetres} mm)`}.`;
            }
            // Only a change is written, so that a screen reader says it once.
            if (this.status.textContent !== text) {
                this.status.textContent = text;
            }
        }
        // Not `disabled`: the button keeps the focus of someone who presses it with the keyboard.
        this.button?.setAttribute("aria-disabled", String(!(this.running && state.waiting)));
        if (this.button) {
            // An arm that sends its commands itself has no use for the button.
            this.button.hidden = this.signal === "bluetooth";
        }
    }

    /** The task below the picture: what the arm is doing or what the run came to, and the button of the gripper. */
    private makeTaskBar(): HTMLElement {
        const bar = document.createElement("div");
        bar.className = "sim_gripper_task";
        bar.dataset.picture = "no";
        this.status = document.createElement("p");
        this.status.setAttribute("role", "status");
        this.button = document.createElement("button");
        this.button.type = "button";
        this.button.textContent = DwengoUI.t("gripper.button");
        this.button.title = DwengoUI.t("gripper.button_pin");
        this.button.addEventListener("click", () => this.pressButton());
        bar.append(this.status, this.button);
        return bar;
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

    /** A choice that is not about the gripper itself: `choose` takes the value, and the task starts again. */
    private addSelect(to: HTMLElement, name: string, label: string, options: [string, string][], value: string, choose: (value: string) => void): void {
        const row = document.createElement("label");
        const text = document.createElement("span");
        text.textContent = DwengoUI.t(label);
        const select = document.createElement("select");
        select.name = name;
        for (const [option, shown] of options) {
            select.add(new Option(shown, option));
        }
        select.value = value;
        select.addEventListener("change", () => {
            choose(select.value);
            this.build(this.config);
            this.listeners.forEach((listener) => listener());
        });
        row.append(text, select);
        to.appendChild(row);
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
        const number = (name: keyof Chosen, label: string, low: number, high: number) => {
            const row = document.createElement("label");
            const text = document.createElement("span");
            text.textContent = DwengoUI.t(label);
            const input = document.createElement("input");
            input.type = "number";
            input.name = name;
            input.min = String(low);
            input.max = String(high);
            input.step = "1";
            input.value = String(this.chosen[name] ?? Math.round(usualDown(this.config) * 1000));
            input.addEventListener("change", () => {
                // An empty field: 0 for the start, and for the way down what is usual for the gripper.
                const value = input.value.trim() === "" ? undefined : whole(Number(input.value), low, high);
                const chosen: Chosen = { ...this.chosen, [name]: value };
                if (value === undefined) {
                    delete chosen[name];
                }
                this.chosen = { ...chosen, offsetX: chosen.offsetX ?? 0, offsetY: chosen.offsetY ?? 0 };
                this.build(this.config);
                this.listeners.forEach((listener) => listener());
            });
            row.append(text, input);
            details.appendChild(row);
        };
        this.addSelect(details, "object", "gripper.object", OBJECT_NAMES.map((value) => [value, DwengoUI.t(`gripper.object_${value}`)]), this.object, (value) => {
            this.object = objectFrom(value);
        });
        number("offsetX", "gripper.offsetX", -MOST_OFFSET, MOST_OFFSET);
        number("offsetY", "gripper.offsetY", -MOST_OFFSET, MOST_OFFSET);
        number("down", "gripper.down", DOWN_FROM, DOWN_TO);
        this.addSelect(details, "signal", "gripper.signal", SIGNALS.map((value) => [value, DwengoUI.t(`gripper.signal_${value}`)]), this.signal, (value) => {
            this.signal = value === "bluetooth" ? "bluetooth" : "button";
        });
        const pin = document.createElement("p");
        pin.className = "sim_gripper_hint";
        pin.textContent = DwengoUI.t("gripper.button_pin");
        details.appendChild(pin);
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
