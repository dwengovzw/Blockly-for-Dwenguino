/**
 * The breadboard (REFACTORING_PLAN.md A12.7): the Dwengo expansion shield with its breadboard
 * above, the selected board under it. The user builds a circuit on it, which is the scenario's
 * document and is saved with the project.
 *
 * The circuit and what can be done with it are in circuit.ts and editing.ts; the editor on the
 * page is <dwengo-breadboard-editor> (dashboards/js/src/components/ide/breadboard_editor.ts).
 * This file puts the two in the simulator.
 *
 * While a program runs or is paused, the circuit works (A12.9): every step of the scenario the
 * pins the program drives are the sources of the circuit, the circuit is solved (live.ts), the
 * pins it puts a voltage on are what the program reads, and the editor shows the result. After
 * Stop the circuit is a drawing again.
 */
import type BoardState from "../../simulation/board_state.ts";
import type { RunState, Scenario, ScenarioSettingsOfOne } from "../scenario.ts";
import type { JsonValue } from "../../../../../../shared/types/scenario_document.ts";
import DwenguinoBoardSimulation from "../dwenguino_board_simulation.js";
import { makeFieldAndBoard } from "../field_and_board.ts";
import { EMPTY_CIRCUIT, fromDocument, isEmpty, toDocument, type Circuit } from "./circuit.ts";
import { SOCKETS } from "./expansion_board.ts";
import { LiveSolver } from "./live.ts";
import type { LiveView } from "./live_view.ts";
import type { PartInputs } from "./parts/part.ts";
import type { CountedList, Picture } from "../../project/picture/sheet.ts";
import { partsList } from "./parts_list.ts";
import { PARTS } from "./parts/index.ts";
import { BOARDS } from "../../../../../../shared/types/boards";
import { inlineImages, standaloneCopy, svgText } from "../../project/picture/svg_copy.ts";

/** What this file uses of <dwengo-breadboard-editor>. */
interface EditorElement extends HTMLElement {
    circuit: Circuit;
    /** The circuit at work; null when no program runs. */
    live: LiveView | null;
    /** Lets `take` read the shield's drawing without the marks of editing. */
    plainShield<T>(take: (shield: SVGSVGElement, size: { width: number; height: number }) => T): Promise<T>;
}

/** The size of a pitch of the shield in a picture, in CSS pixels. */
const PICTURE_PITCH = 20;

/** The pins of the board that have a socket on the shield, by their net there (D13, A0). */
const SHIELD_PINS: string[] = [...new Set(SOCKETS.map((socket) => socket.net).filter((net): net is string => net !== null && /^(D|A)\d+$/.test(net)))];

/** A number as short as the editor shows it, so that a view that looks the same is the same. */
const rounded = (key: string, value: unknown): unknown => (typeof value === "number" ? Math.round(value * 1e4) / 1e4 : value);

class BreadboardScenario implements Scenario {
    readonly name: string;
    private readonly picture: any;
    private circuit: Circuit = EMPTY_CIRCUIT;
    private editor: EditorElement | null = null;
    private fixed = false;
    private hidden: string[] = [];
    private panes: { field: HTMLElement; board: HTMLElement } | null = null;
    private readonly listeners: (() => void)[] = [];
    private board: BoardState | null = null;
    private runState: RunState = "stopped";
    private readonly solver = new LiveSolver();
    /** What the user does to the parts now (a button held down); not saved. */
    private inputs: Record<string, PartInputs> = {};
    /** The LEDs that got too much current in this run. */
    private broken = new Set<string>();
    /** The pins the circuit puts a voltage on, with what a part of the board had put on them before. */
    private fed = new Map<string, unknown>();
    private shownView = "";
    private readonly onCircuitChange = (event: Event): void => {
        this.circuit = (event as CustomEvent<{ circuit: Circuit }>).detail.circuit;
        // A changed circuit is a new one: its LEDs are whole, and no button is held down.
        this.broken.clear();
        this.inputs = {};
        this.listeners.forEach((listener) => listener());
        this.work();
    };
    private readonly onPartInput = (event: Event): void => {
        const { part, inputs } = (event as CustomEvent<{ part: string; inputs: PartInputs }>).detail;
        this.inputs = { ...this.inputs, [part]: inputs };
        this.work();
    };

    constructor(logger: unknown, name: string) {
        this.name = name;
        this.picture = new DwenguinoBoardSimulation(logger);
        // The only sonars here are the ones on the breadboard.
        this.picture.setShowsSonar(false);
        this.picture.setUseSonarSlider(false);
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
        this.editor.fixed = this.fixed;
        this.editor.hiddenParts = this.hidden;
        this.editor.live = null;
        this.editor.addEventListener("circuit-change", this.onCircuitChange);
        this.editor.addEventListener("part-input", this.onPartInput);
        this.panes.field.appendChild(this.editor);
        this.board = board;
        this.shownView = "";

        this.picture.resetScenario();
        this.picture.initSimulationState(board);
        this.picture.initSimulationDisplay(this.panes.board.id);
        this.picture.updateScenarioDisplay(board);
    }

    update(dt: number, board: BoardState): void {
        this.board = board;
        // The picture first: it puts the board's own buttons on their pins every step, and the
        // circuit has the last word on the pins it reaches.
        this.picture.updateScenario(board);
        this.work();
    }

    render(board: BoardState): void {
        this.board = board;
        this.work();
        this.picture.updateScenarioDisplay(board);
    }

    reset(board: BoardState): void {
        this.broken.clear();
        this.inputs = {};
        this.fed.clear(); // the board is new: nothing of the circuit is on its pins
        this.picture.resetScenario();
    }

    setRunState(state: RunState): void {
        this.runState = state;
        this.picture.setIsSimulationRunning(state === "running");
        this.picture.setIsSimulationPaused(state === "paused");
        this.work();
    }

    /** The circuit as it works at this moment; null when no program runs. For tests. */
    getLive(): LiveView | null {
        return this.shownView ? (JSON.parse(this.shownView) as LiveView) : null;
    }

    /**
     * Solves the circuit for what the board's pins do now, gives the pins their voltages and the
     * editor its view. Without a run the circuit does nothing.
     */
    private work(): void {
        const board = this.board;
        if (!board) {
            return;
        }
        if (this.runState === "stopped") {
            this.picture.setExtraFrequency(0);
            this.unfeed(board, new Set());
            this.show(null);
            return;
        }
        const duties: Record<string, number> = {};
        const signals: Record<string, { kind: "servo" | "tone"; value: number }> = {};
        const read = new Set<string>();
        const pins = SHIELD_PINS.filter((pin) => board.pinOf(pin) !== null);
        for (const pin of pins) {
            const duty = board.outputDuty(pin);
            const signal = board.outputSignal(pin);
            if (duty !== null) {
                duties[pin] = duty;
            } else if (signal && (signal.kind === "tone" || signal.kind === "servo")) {
                // A tone is high half of the time; the pulses for a servo are short: the pin counts as low.
                const value = Number(signal.value) || 0;
                signals[pin] = { kind: signal.kind, value };
                duties[pin] = signal.kind === "tone" && value > 0 ? 0.5 : 0;
            }
            if (board.isUsedAs(pin, "input")) {
                read.add(pin);
            }
        }
        // The pins of the board's own buttons have a pull-up resistor on the board.
        const buttonPins = new Set(Object.values(board.definition.parts.buttons || {}).map((name) => board.pinOf(name)));
        const pullups = pins.filter((pin) => !(pin in duties) && buttonPins.has(board.pinOf(pin)));

        const result = this.solver.solve(this.circuit, { board: board.boardKey, duties, pullups, read, signals, inputs: this.inputs, broken: this.broken });
        this.broken = result.broken;

        // The sonars on the breadboard are the only ones: the program reads their distance on their pins.
        board.setScenarioSonarDistance(null);
        board.clearSonarDistances();
        for (const sonar of result.sonars) {
            board.setSonarDistance(sonar.trig, sonar.echo, sonar.distance);
        }
        // A buzzer on the breadboard sounds through the board's sound, when the board's own buzzer is silent.
        const sounding = this.circuit.parts.find((part) => part.type === "buzzer" && (result.view.parts[part.id]?.signal ?? 0) > 0);
        this.picture.setExtraFrequency(sounding ? result.view.parts[sounding.id].signal : 0);

        // What the program reads: the voltage of the circuit, on the pins the circuit reaches.
        const feeding = new Set<string>();
        for (const pin of pins) {
            const { volt, loose } = result.pins[pin] ?? { volt: null, loose: false };
            const inUse = this.inUse(pin);
            if (pin in duties || !inUse || (volt === null && !loose)) {
                continue;
            }
            if (!this.fed.has(pin)) {
                this.fed.set(pin, board.inputOn(pin));
            }
            feeding.add(pin);
            board.setInputVolt(pin, volt ?? 0); // a loose pin reads 0, and the user is told
        }
        this.unfeed(board, feeding);
        this.show(result.view);
    }

    /** True when a wire or a part is connected to this pin. */
    private inUse(pin: string): boolean {
        if (this.usedFor !== this.circuit) {
            const nets = new Set<string | null>();
            const add = (id: string): void => { nets.add(SOCKETS.find((socket) => socket.id === id)?.net ?? null); };
            this.circuit.wires.forEach((wire) => { add(wire.from); add(wire.to); });
            this.circuit.parts.forEach((part) => part.at.forEach(add));
            this.usedNets = nets;
            this.usedFor = this.circuit;
        }
        return this.usedNets.has(pin);
    }
    private usedNets = new Set<string | null>();
    private usedFor: Circuit | null = null;

    /** The pins the circuit no longer reaches get back what the board itself had on them. */
    private unfeed(board: BoardState, keep: Set<string>): void {
        for (const [pin, before] of this.fed) {
            if (!keep.has(pin)) {
                this.fed.delete(pin);
                if (before === null || before === undefined) {
                    board.clearInput(pin);
                } else {
                    board.setInput(pin, before);
                }
            }
        }
    }

    /** Gives the editor the view, when it differs from the one it has. */
    private show(view: LiveView | null): void {
        const text = view ? JSON.stringify(view, rounded) : "";
        if (text !== this.shownView) {
            this.shownView = text;
            if (this.editor) {
                this.editor.live = view;
            }
        }
    }

    /** The shield with the circuit as it is now, as a drawing (A15.1); the board next to it is not in it. */
    async getPicture(): Promise<Picture | null> {
        if (!this.editor) {
            return null;
        }
        const copied = await this.editor.plainShield((shield, size) => ({ size, copy: standaloneCopy(shield.querySelector("g") as Element) }));
        if (!copied.copy) {
            return null;
        }
        await inlineImages(copied.copy);
        const { width, height } = copied.size;
        return { width, height, body: svgText(copied.copy), shown: { width: width * PICTURE_PITCH, height: height * PICTURE_PITCH } };
    }

    /** The parts of the tray, for a lesson's choice (A15.7). */
    getPalette(): { name: string; label: string }[] {
        return PARTS.map((part) => ({ name: part.type, label: DwengoUI.t(part.label) }));
    }

    setHidden(names: string[]): void {
        this.hidden = names;
        if (this.editor) {
            this.editor.hiddenParts = names;
        }
    }

    /** The circuit of a starter project (A15.6): shown and at work, not changed. */
    setFixed(fixed: boolean): void {
        this.fixed = fixed;
        if (this.editor) {
            this.editor.fixed = fixed;
        }
    }

    /** The kit for this circuit (A15.2): the board with its shield, the parts counted, the wires. */
    getPartsList(): CountedList | null {
        const text = (id: string): string => DwengoUI.t(id);
        const board = this.board ? BOARDS[this.board.boardKey].label : "";
        return {
            title: text("breadboard.list_title"),
            lines: [{ count: 1, name: text("breadboard.list_board").replace("%1", board) }, ...partsList(this.circuit, text)],
        };
    }

    destroy(): void {
        this.picture.destroy();
        this.editor?.removeEventListener("circuit-change", this.onCircuitChange);
        this.editor?.removeEventListener("part-input", this.onPartInput);
        if (this.board) {
            this.unfeed(this.board, new Set());
        }
        this.board = null;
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
        this.broken.clear();
        this.inputs = {};
        if (this.editor) {
            this.editor.circuit = this.circuit;
        }
        this.work();
    }

    addStateHasChangedListener(listener: () => void): void {
        this.listeners.push(listener);
    }
}

export default BreadboardScenario;
