/**
 * <dwengo-breadboard-editor>: the Dwengo expansion shield with its breadboard, on which the user
 * builds a circuit (REFACTORING_PLAN.md A12.7).
 *
 * The shield, the circuit, the parts and what every action does are in
 * DwenguinoIDE/js/src/scenario/breadboard/ (expansion_board.ts, circuit.ts, parts/, editing.ts),
 * without the page and with tests. This element draws an Editing and passes the user's actions
 * on: a tool from the bar, then a socket (pointer, finger, or the arrow keys and Enter).
 *
 * The scenario sets `circuit`; the element fires "circuit-change" with {circuit} after every
 * change by the user.
 */
import { LitElement, css, html, svg, nothing, type PropertyValues, type TemplateResult } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { unsafeSVG } from "lit/directives/unsafe-svg.js";
import { localized, msg, str } from "@lit/localize";
import { t } from "../../localization/ide_text";
import {
    LAYOUT, LEFT_COLUMNS, RIGHT_COLUMNS, ROWS, SHIELD, SOCKETS, nearestSocket, neighbour, socket, type Direction, type Socket,
} from "../../../../../DwenguinoIDE/js/src/scenario/breadboard/expansion_board";
import {
    EMPTY_CIRCUIT, WIRE_COLORS, findItem, footprintSockets, occupied, socketsOf, type Circuit, type PlacedPart, type Wire, type WireColor,
} from "../../../../../DwenguinoIDE/js/src/scenario/breadboard/circuit";
import {
    cancel, changeProperty, chooseTool, chooseWireColor, clear, needsTwoSockets, redo, removeSelected, selectItem, startEditing, tapSocket, turn, undo,
    type Editing, type Message, type Outcome,
} from "../../../../../DwenguinoIDE/js/src/scenario/breadboard/editing";
import { PARTS, partDescription } from "../../../../../DwenguinoIDE/js/src/scenario/breadboard/parts/index";
import { defaultProperties, type PartDescription, type PartInputs, type PartProperty, type PropertyValue } from "../../../../../DwenguinoIDE/js/src/scenario/breadboard/parts/part";
import type { LiveProblem, LiveView } from "../../../../../DwenguinoIDE/js/src/scenario/breadboard/live_view";

declare global {
    interface HTMLElementTagNameMap {
        "dwengo-breadboard-editor": BreadboardEditor;
    }
}

/** The colours of the wires on the page. */
const WIRE_PAINT: Record<WireColor, string> = {
    red: "#d62a20", black: "#222222", yellow: "#f2d21b", green: "#2e9e3f", blue: "#2463c9", orange: "#f08a1c", white: "#f4f4f4",
};

const ZOOMS = [1, 1.5, 2, 3];
/** How near a click has to be to a socket, in pitches: a finger is less exact than a mouse. */
const REACH = { mouse: 0.75, touch: 1.2 };
const ARROWS: Record<string, Direction> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };

const BREADBOARD = {
    x: LAYOUT.breadboard.x - 0.9,
    y: LAYOUT.breadboard.y - 0.9,
    width: 4 + LAYOUT.breadboard.gap + 4 + 1.8,
    height: ROWS - 1 + 1.8,
};

// @localized() under @customElement: see project_bar.ts.
@customElement("dwengo-breadboard-editor")
@localized()
export class BreadboardEditor extends LitElement {
    @state() private editing: Editing = startEditing();
    /** The socket under the mouse. */
    @state() private hover: string | null = null;
    /** The socket the arrow keys are at; shown while the shield has the keyboard focus. */
    @state() private cursor: string | null = null;
    @state() private zoom = 1;
    /** What the last action did, in words; also read by a screen reader. */
    @state() private status = "";
    /** True while the list of parts and wires is open. */
    @state() private listOpen = false;
    /** The socket where the mouse button went down: a drag from there to another socket is two taps. */
    private pressed: string | null = null;
    /**
     * The circuit at work, while a program runs: how bright the LEDs are, the values to read and
     * what is wrong. null when no program runs: then the circuit is a drawing.
     */
    @property({ attribute: false }) live: LiveView | null = null;
    /** The push button that a pointer holds down. */
    private holding: string | null = null;
    /** The push button the pointer went down on: the click that follows selects it. */
    private held: string | null = null;
    /** The problems that were told already, so that a new one is said once. */
    private toldProblems = new Set<string>();
    private readonly onPointerUp = (): void => this.release();

    connectedCallback(): void {
        super.connectedCallback();
        window.addEventListener("pointerup", this.onPointerUp);
        window.addEventListener("pointercancel", this.onPointerUp);
    }

    disconnectedCallback(): void {
        window.removeEventListener("pointerup", this.onPointerUp);
        window.removeEventListener("pointercancel", this.onPointerUp);
        super.disconnectedCallback();
    }

    /** A problem that is new is put in the status line, where a screen reader reads it too. */
    protected willUpdate(changed: PropertyValues): void {
        if (!changed.has("live")) {
            return;
        }
        const problems = this.live?.problems ?? [];
        const keys = new Set(problems.map((problem) => this.problemKey(problem)));
        const fresh = problems.find((problem) => !this.toldProblems.has(this.problemKey(problem)));
        if (fresh) {
            this.status = this.problemText(fresh);
        }
        this.toldProblems = keys;
        if (!this.live) {
            this.holding = null;
        }
    }

    /** The circuit that is shown. Setting another one starts anew: nothing selected, nothing to undo. */
    get circuit(): Circuit {
        return this.editing.circuit;
    }

    set circuit(circuit: Circuit) {
        if (circuit !== this.editing.circuit) {
            this.editing = { ...startEditing(circuit ?? EMPTY_CIRCUIT), tool: this.editing.tool, wireColor: this.editing.wireColor };
            this.status = "";
        }
    }

    // ------------------------------------------------------------------------------------------
    // Texts
    // ------------------------------------------------------------------------------------------

    private colorName(color: WireColor): string {
        switch (color) {
            case "red": return msg("red");
            case "black": return msg("black");
            case "yellow": return msg("yellow");
            case "green": return msg("green");
            case "blue": return msg("blue");
            case "orange": return msg("orange");
            case "white": return msg("white");
        }
    }

    private optionText(property: PartProperty, value: PropertyValue): string {
        if (property.kind === "range") {
            return `${value} ${property.unit}`;
        }
        const option = property.options.find((candidate) => candidate.value === value);
        return option?.text ?? (option?.label ? t(option.label) : String(value));
    }

    /** "Resistor (220 Ω)", "Wire (red)". */
    private itemName(id: string | null | undefined): string {
        const item = findItem(this.editing.circuit, id ?? null);
        if (!item) {
            return "";
        }
        if ("wire" in item) {
            return `${msg("Wire")} (${this.colorName(item.wire.color)})`;
        }
        const description = partDescription(item.part.type);
        if (!description) {
            return item.part.type;
        }
        const first = description.properties[0];
        return first ? `${t(description.label)} (${this.optionText(first, item.part.props[first.name])})` : t(description.label);
    }

    private problemKey(problem: LiveProblem): string {
        return problem.kind + ("part" in problem ? problem.part : "pin" in problem ? problem.pin : "");
    }

    /** A number as the user's language writes it. */
    private number(value: number, digits: number): string {
        return value.toLocaleString(document.documentElement.lang || undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
    }

    private milliamp(amp: number): string {
        const mA = Math.abs(amp) * 1000;
        return `${this.number(mA, mA < 10 ? 2 : mA < 100 ? 1 : 0)} mA`;
    }

    private volt(volt: number): string {
        return `${this.number(Math.abs(volt) < 0.005 ? 0 : volt, 2)} V`;
    }

    /** The name of a pin as it is printed on the shield: "13", "A0". */
    private pinName(net: string): string {
        return SOCKETS.find((each) => each.net === net)?.label ?? net;
    }

    /** What is wrong in the circuit at work, and what to do about it. */
    private problemText(problem: LiveProblem): string {
        switch (problem.kind) {
            case "short":
                return msg("Short circuit: + and − are connected with nothing between them. Nothing works until that connection is gone.");
            case "ledBroken": {
                const name = this.itemName(problem.part);
                const where = socketsOf(this.editing.circuit, problem.part).map((id) => this.socketShort(id)).join(" – ");
                return msg(str`${name} at ${where} got more than 20 mA and is broken. Give it a resistor. It works again after Stop.`);
            }
            case "pinCurrent": {
                const pin = this.pinName(problem.pin), amp = this.milliamp(problem.amp), most = this.milliamp(problem.maxAmp);
                return msg(str`${amp} flows through pin ${pin}. A pin is made for ${most} at most: put a resistor in its path.`);
            }
            case "looseInput": {
                const pin = this.pinName(problem.pin);
                return msg(str`The program reads pin ${pin}, but nothing decides its voltage: it reads 0. Connect it to − or to + through a resistor.`);
            }
            case "pinVoltage": {
                const pin = this.pinName(problem.pin), volt = this.volt(problem.volt), most = this.volt(problem.maxVolt);
                return msg(str`Pin ${pin} gets ${volt}, but this board works at ${most}. That can damage the pin.`);
            }
            case "noSupply": {
                const name = this.itemName(problem.part);
                return msg(str`${name} has no supply and does nothing: connect its + pin to + and its − pin to −.`);
            }
            default:
                return msg("The circuit could not be worked out.");
        }
    }

    /** The voltage of a socket while the circuit works: "3.20 V"; "" when nothing decides it or no program runs. */
    private socketVolt(id: string): string {
        const found = socket(id);
        const volt = this.live && found ? this.live.volts[found.net ?? "socket:" + found.id] : null;
        return volt === null || volt === undefined ? "" : this.volt(volt);
    }

    /** "hole c5", "extension connector A7". */
    private socketName(id: string): string {
        const found = socket(id);
        if (!found) {
            return id;
        }
        const label = found.label === "-" ? "−" : found.label || msg("without a name");
        switch (found.group) {
            case "breadboard":
                return msg(str`hole ${found.id}`);
            case "extension":
                return msg(str`extension connector ${label}`);
            case "arduino":
                return msg(str`Arduino socket ${label}`);
        }
    }

    /** A socket as short as it is printed: "c5", "13", "+". */
    private socketShort(id: string): string {
        const found = socket(id);
        return !found ? id : found.group === "breadboard" ? found.id : found.label === "-" ? "−" : found.label || "·";
    }

    private messageText(message: Message, editing: Editing): string {
        const name = this.itemName(message.item);
        switch (message.key) {
            case "first":
                return needsTwoSockets(editing.tool) ? msg("Choose the first hole.") : msg("Choose the hole for the first leg.");
            case "second":
                return msg("Now choose the second hole.");
            case "placed":
                return msg(str`${name} is placed.`);
            case "removed":
                return msg("Removed.");
            case "selected":
                return msg(str`${name} is selected. Choose one of its ends to move it.`);
            case "takenUp":
                return msg("Choose the hole to move this end to.");
            case "moved":
                return msg(str`${name} is moved.`);
            case "turned":
                return msg(str`${name} is turned.`);
            case "cancelled":
                return msg("Cancelled.");
            case "undone":
                return msg("Undone.");
            case "redone":
                return msg("Done again.");
            case "nothingToUndo":
                return msg("There is nothing to undo.");
            case "nothingToRedo":
                return msg("There is nothing to do again.");
            case "taken":
                return msg("There is already something in that hole.");
            case "same":
                return msg("The two ends need two different holes.");
            case "tooFar":
                return msg("The legs do not reach that far. Choose a hole that is closer.");
            case "tooClose":
                return msg("The legs cannot be that close together. Choose a hole further away.");
            case "noFit":
                return msg("It does not fit there.");
            case "none":
                return "";
        }
    }

    // ------------------------------------------------------------------------------------------
    // Actions
    // ------------------------------------------------------------------------------------------

    /** Takes over the result of an action; tells the scenario when the circuit changed. */
    private apply(result: Outcome | Editing): void {
        const before = this.editing.circuit;
        const outcome: Outcome = "editing" in result ? result : { editing: result, message: { key: "none" } };
        this.editing = outcome.editing;
        this.status = this.messageText(outcome.message, outcome.editing);
        if (outcome.editing.circuit !== before) {
            this.dispatchEvent(new CustomEvent<{ circuit: Circuit }>("circuit-change", { detail: { circuit: outcome.editing.circuit }, bubbles: true, composed: true }));
        }
    }

    /** The socket at a place of the page, within reach; null when there is none. */
    private socketAtPoint(event: MouseEvent, reach: number): Socket | null {
        const shield = this.renderRoot.querySelector<SVGSVGElement>("#shield");
        const matrix = shield?.getScreenCTM();
        if (!shield || !matrix) {
            return null;
        }
        const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
        return nearestSocket(point.x, point.y, reach);
    }

    private itemAt(event: Event): string | null {
        for (const target of event.composedPath()) {
            if (target instanceof Element && target.hasAttribute("data-item")) {
                return target.getAttribute("data-item");
            }
            if (target === this) {
                break;
            }
        }
        return null;
    }

    /** Holds a push button down or lets it go; the scenario solves the circuit again. */
    private setInputs(part: string, inputs: PartInputs): void {
        this.dispatchEvent(new CustomEvent<{ part: string; inputs: PartInputs }>("part-input", { detail: { part, inputs }, bubbles: true, composed: true }));
    }

    private release(): void {
        if (this.holding !== null) {
            this.setInputs(this.holding, {});
            this.holding = null;
        }
    }

    /** True for a part the user can act on while the circuit works: a button to hold down, a sensor to touch. */
    private isButton(id: string | null): boolean {
        const item = findItem(this.editing.circuit, id);
        return !!item && "part" in item && !!partDescription(item.part.type)?.hold;
    }

    private onPointerDown(event: PointerEvent): void {
        // A push button is held down as long as the pointer is, while the circuit works; also a
        // button that lies under a wire.
        this.held = null;
        if (this.live && this.editing.tool === "select" && this.editing.moving === null) {
            const under = (this.renderRoot as ShadowRoot).elementsFromPoint(event.clientX, event.clientY)
                .map((element) => element.closest("[data-item]")?.getAttribute("data-item") ?? null)
                .find((id) => this.isButton(id));
            if (under) {
                this.holding = this.held = under;
                this.setInputs(under, { pressed: true });
            }
        }
        this.pressed = event.pointerType === "mouse" && event.button === 0 ? this.socketAtPoint(event, REACH.mouse)?.id ?? null : null;
    }

    private onPointerMove(event: PointerEvent): void {
        if (event.pointerType !== "mouse") {
            return;
        }
        const hover = this.socketAtPoint(event, REACH.mouse)?.id ?? null;
        if (hover !== this.hover) {
            this.hover = hover;
        }
    }

    private onClick(event: MouseEvent): void {
        const touch = (event as PointerEvent).pointerType === "touch";
        const at = this.socketAtPoint(event, touch ? REACH.touch : REACH.mouse);
        const pressed = this.pressed;
        this.pressed = null;
        const item = this.held ?? this.itemAt(event);
        this.held = null;
        const { tool, moving, pending } = this.editing;

        if (tool === "select" && moving === null) {
            // A part or a wire itself, unless it is one of its own ends that was chosen.
            if (item && !(at && socketsOf(this.editing.circuit, item).includes(at.id))) {
                this.apply(selectItem(this.editing, item));
                return;
            }
        }
        if (!at) {
            if (tool === "select" && moving === null) {
                this.apply(selectItem(this.editing, null));
            }
            return;
        }
        this.cursor = at.id;
        // A drag with the mouse from one socket to another: the first tap, then the second.
        if (pressed && pressed !== at.id && pending === null && moving === null && (needsTwoSockets(tool) || tool === "select")) {
            const first = tapSocket(tool === "select" ? selectItem(this.editing, occupied(this.editing.circuit).get(pressed) ?? null).editing : this.editing, pressed);
            if (first.editing.pending !== null || first.editing.moving !== null) {
                this.editing = first.editing;
            }
        }
        this.apply(tapSocket(this.editing, at.id));
    }

    private onShieldKey(event: KeyboardEvent): void {
        const direction = ARROWS[event.key];
        if (direction) {
            event.preventDefault();
            const from = this.cursor ?? this.editing.pending ?? "a1";
            const next = this.cursor === null ? socket(from) : neighbour(from, direction);
            if (next) {
                this.cursor = next.id;
                const holder = occupied(this.editing.circuit).get(next.id);
                const volt = this.socketVolt(next.id);
                this.status = `${this.socketName(next.id)}: ${holder ? this.itemName(holder) : msg("free")}${volt ? ", " + volt : ""}`;
            }
            return;
        }
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            if (this.cursor === null) {
                this.cursor = "a1";
            }
            this.apply(tapSocket(this.editing, this.cursor));
        }
    }

    /** Keys that work everywhere in the editor. */
    private onKey(event: KeyboardEvent): void {
        const inField = event.composedPath().some((target) => target instanceof HTMLSelectElement || target instanceof HTMLInputElement);
        const command = event.ctrlKey || event.metaKey;
        if (command && event.key.toLowerCase() === "z") {
            event.preventDefault();
            this.apply(event.shiftKey ? redo(this.editing) : undo(this.editing));
        } else if (command && event.key.toLowerCase() === "y") {
            event.preventDefault();
            this.apply(redo(this.editing));
        } else if (event.key === "Escape") {
            this.apply(cancel(this.editing));
        } else if (!inField && !command && (event.key === "Delete" || event.key === "Backspace") && this.editing.selected !== null) {
            event.preventDefault();
            this.apply(removeSelected(this.editing));
        } else if (!inField && !command && event.key.toLowerCase() === "r" && this.canTurn()) {
            this.apply(turn(this.editing));
        }
    }

    /**
     * The bar is one stop for the Tab key, as a toolbar is: the arrow keys go from button to
     * button, Enter chooses.
     */
    private onBarKey(event: KeyboardEvent): void {
        const buttons = Array.from(this.renderRoot.querySelectorAll<HTMLButtonElement>(".bar button"));
        const at = buttons.findIndex((button) => button.matches(":focus"));
        const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: buttons.length - 1 }[event.key];
        if (to === undefined || at === -1) {
            return;
        }
        event.preventDefault();
        buttons[(to + buttons.length) % buttons.length].focus();
    }

    /** The colours are one stop too, as radio buttons are: an arrow key chooses the next colour. */
    private onColorKey(event: KeyboardEvent): void {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
        const now = (event.target as HTMLElement).dataset.color as WireColor | undefined;
        if (step === undefined || !now) {
            return;
        }
        event.preventDefault();
        const color = WIRE_COLORS[(WIRE_COLORS.indexOf(now) + step + WIRE_COLORS.length) % WIRE_COLORS.length];
        this.apply(chooseWireColor(this.editing, color));
        void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>(`.color[data-color=${color}]`)?.focus());
    }

    /** True when Turn does something: a stiff part is selected, or is the tool. */
    private canTurn(): boolean {
        const item = findItem(this.editing.circuit, this.editing.selected);
        const type = item && "part" in item ? item.part.type : this.editing.selected === null ? this.editing.tool : null;
        return partDescription(type)?.placement.kind === "footprint";
    }

    private setZoom(step: number): void {
        const index = Math.min(ZOOMS.length - 1, Math.max(0, ZOOMS.indexOf(this.zoom) + step));
        this.zoom = ZOOMS[index];
    }

    protected updated(changed: PropertyValues): void {
        // The place of the arrow keys stays in sight when the shield is larger than its pane.
        if (changed.has("cursor") && this.cursor !== null && this.zoom > 1) {
            this.renderRoot.querySelector("#cursor")?.scrollIntoView({ block: "nearest", inline: "nearest" });
        }
    }

    // ------------------------------------------------------------------------------------------
    // The picture
    // ------------------------------------------------------------------------------------------

    private renderShield(): TemplateResult {
        const hole = (s: Socket): TemplateResult =>
            s.group === "breadboard"
                ? svg`<rect class="hole" x=${s.x - 0.2} y=${s.y - 0.2} width="0.4" height="0.4" rx="0.08"></rect>`
                : svg`<rect class="pinhole" x=${s.x - 0.26} y=${s.y - 0.26} width="0.52" height="0.52" rx="0.06"></rect>`;
        const strips: TemplateResult[] = [];
        for (let row = 0; row < ROWS; row++) {
            const y = LAYOUT.breadboard.y + row - 0.32;
            strips.push(svg`<rect class="metal" x=${LAYOUT.breadboard.x - 0.4} y=${y} width="4.8" height="0.64" rx="0.12"></rect>`);
            strips.push(svg`<rect class="metal" x=${LAYOUT.breadboard.x + 4 + LAYOUT.breadboard.gap - 0.4} y=${y} width="4.8" height="0.64" rx="0.12"></rect>`);
        }
        const rowNumbers = Array.from({ length: ROWS }, (_, row) => svg`
            <text class="mark" x=${LAYOUT.breadboard.x + 5.5} y=${LAYOUT.breadboard.y + row + 0.17} text-anchor="middle">${row + 1}</text>`);
        const columnLetters = [...LEFT_COLUMNS, ...RIGHT_COLUMNS].map((letter) => {
            const s = socket(letter + "1") as Socket;
            return svg`<text class="mark" x=${s.x} y=${BREADBOARD.y + 0.42} text-anchor="middle">${letter}</text>`;
        });
        // The print next to the sockets: left of the left row and of the connector's left column, right of the others.
        const labels = SOCKETS.filter((s) => s.label).map((s) => {
            const left = s.x === LAYOUT.arduinoLeft.x || s.x === LAYOUT.extension.x;
            return svg`<text class="silk" x=${s.x + (left ? -0.55 : 0.55)} y=${s.y + 0.22} text-anchor=${left ? "end" : "start"}>${s.label === "-" ? "−" : s.label}</text>`;
        });
        const header = (x: number, y: number, columns: number, rows: number): TemplateResult =>
            svg`<rect class="header" x=${x - 0.45} y=${y - 0.45} width=${columns - 0.1} height=${rows - 0.1} rx="0.1"></rect>`;
        return svg`
            <rect class="pcb" x="0.15" y="0.15" width=${SHIELD.width - 0.3} height=${SHIELD.height - 0.3} rx="0.6"></rect>
            ${[[1.1, 1.1], [SHIELD.width - 1.1, 1.1], [1.1, SHIELD.height - 1.1], [SHIELD.width - 1.1, SHIELD.height - 1.1]].map(
                ([x, y]) => svg`<circle class="screw" cx=${x} cy=${y} r="0.5"></circle>`
            )}
            <text class="silk brand" x=${SHIELD.width / 2 - 2.5} y="1.45" text-anchor="middle">dwengo expansion shield</text>
            <rect class="breadboard" x=${BREADBOARD.x} y=${BREADBOARD.y} width=${BREADBOARD.width} height=${BREADBOARD.height} rx="0.3"></rect>
            <rect class="groove" x=${LAYOUT.breadboard.x + 5} y=${BREADBOARD.y + 0.7} width="1" height=${BREADBOARD.height - 1.4} rx="0.2"></rect>
            ${strips} ${columnLetters} ${rowNumbers}
            ${header(LAYOUT.arduinoLeft.x, LAYOUT.arduinoLeft.y, 1, 8)}
            ${header(LAYOUT.arduinoLeft.x, LAYOUT.arduinoLeft.y + 9, 1, 6)}
            ${header(LAYOUT.arduinoRight.x, LAYOUT.arduinoRight.y, 1, 10)}
            ${header(LAYOUT.arduinoRight.x, LAYOUT.arduinoRight.y + 11, 1, 8)}
            ${header(LAYOUT.extension.x, LAYOUT.extension.y, 2, 20)}
            ${SOCKETS.map(hole)} ${labels}
        `;
    }

    private renderWire(wire: Wire, selected: boolean): TemplateResult {
        const a = socket(wire.from) as Socket;
        const b = socket(wire.to) as Socket;
        // A wire hangs a little: the longer, the more.
        const sag = Math.min(1.6, 0.25 + Math.hypot(b.x - a.x, b.y - a.y) * 0.08);
        const path = `M ${a.x} ${a.y} Q ${(a.x + b.x) / 2} ${(a.y + b.y) / 2 + sag} ${b.x} ${b.y}`;
        return svg`
            <g class="item wire ${selected ? "selected" : ""}" data-item=${wire.id}>
                <path class="halo" d=${path}></path>
                <path class="edge" d=${path}></path>
                <path class="core" d=${path} stroke=${WIRE_PAINT[wire.color]}></path>
                <circle class="end" cx=${a.x} cy=${a.y} r="0.24" fill=${WIRE_PAINT[wire.color]}></circle>
                <circle class="end" cx=${b.x} cy=${b.y} r="0.24" fill=${WIRE_PAINT[wire.color]}></circle>
            </g>
        `;
    }

    private renderPart(part: PlacedPart, selected: boolean): TemplateResult | typeof nothing {
        const description = partDescription(part.type);
        const a = socket(part.at[0]);
        const b = socket(part.at[1]);
        if (!description || !a || !b) {
            return nothing;
        }
        const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        const view = this.live?.parts[part.id];
        return svg`
            <g class="item part ${selected ? "selected" : ""}" data-item=${part.id} transform="translate(${a.x} ${a.y}) rotate(${angle})">
                ${unsafeSVG(description.picture(part.props, length, view ? { light: view.light, lights: view.lights, signal: view.signal, broken: view.broken, inputs: this.live?.inputs[part.id] ?? {} } : undefined))}
            </g>
        `;
    }

    /** The rings on sockets: the ends of the selected item, the first socket, the mouse, the arrow keys. */
    private renderMarks(): TemplateResult {
        const { circuit, selected, moving, pending, tool } = this.editing;
        const ring = (id: string | null, kind: string, extra: TemplateResult | typeof nothing = nothing): TemplateResult | typeof nothing => {
            const s = socket(id);
            return s ? svg`<circle id=${kind === "cursor" ? "cursor" : nothing} class="ring ${kind}" cx=${s.x} cy=${s.y} r="0.42"></circle>${extra}` : nothing;
        };
        const ends = socketsOf(circuit, selected);
        const taken = occupied(circuit);
        // What the next tap would do, for the mouse: the legs of a stiff part, or the second end.
        let preview: TemplateResult | typeof nothing = nothing;
        const hover = socket(this.hover);
        const description = partDescription(tool);
        if (hover && description?.placement.kind === "footprint" && selected === null) {
            const turns = description.placement.rotations;
            for (let step = 0; step < turns.length && preview === nothing; step++) {
                const sockets = footprintSockets(description, hover, turns[(this.editing.turn + step) % turns.length]);
                if (sockets) {
                    const fits = !sockets.some((id) => taken.has(id));
                    preview = svg`${sockets.map((id) => ring(id, fits ? "ghost" : "ghost bad"))}`;
                }
            }
        } else if (hover && (pending !== null || moving !== null)) {
            const from = socket(pending ?? ends[moving === 0 ? 1 : 0] ?? null);
            if (from && (pending !== null || ends.length === 2)) {
                preview = svg`<line class="preview" x1=${from.x} y1=${from.y} x2=${hover.x} y2=${hover.y}></line>`;
            }
        }
        return svg`
            ${ends.map((id, index) => ring(id, index === moving ? "end up" : "end"))}
            ${ring(pending, "pending")}
            ${preview}
            ${hover && !(hover.id === pending) ? ring(hover.id, "hover") : nothing}
            ${ring(this.cursor, "cursor")}
        `;
    }

    private renderTool(tool: string, label: string, icon: TemplateResult): TemplateResult {
        return html`
            <button class="tool" data-tool=${tool} aria-pressed=${this.editing.tool === tool ? "true" : "false"} title=${label} tabindex=${this.editing.tool === tool ? 0 : -1}
                @click=${() => this.apply(chooseTool(this.editing, tool))}>
                ${icon}<span class="word">${label}</span>
            </button>
        `;
    }

    private renderPartIcon(description: PartDescription): TemplateResult {
        return html`<svg class="picture" viewBox=${description.icon.viewBox} aria-hidden="true">${unsafeSVG(description.picture(defaultProperties(description), description.icon.length))}</svg>`;
    }

    /** What can be set on the selected item, or on the next wire. */
    private renderSelection(): TemplateResult | typeof nothing {
        const { circuit, selected, tool, wireColor } = this.editing;
        const item = findItem(circuit, selected);
        const remove = html`
            <button class="action" id="bb_remove" @click=${() => this.apply(removeSelected(this.editing))}>
                <span class="icon" aria-hidden="true">delete</span>${msg("Remove")}
            </button>
        `;
        const colors = (current: WireColor): TemplateResult => html`
            <span class="colors" role="radiogroup" aria-label=${msg("Colour of the wire")} @keydown=${this.onColorKey}>
                ${WIRE_COLORS.map(
                    (color) => html`
                        <button class="color" role="radio" aria-checked=${color === current ? "true" : "false"} tabindex=${color === current ? 0 : -1} aria-label=${this.colorName(color)} title=${this.colorName(color)}
                            data-color=${color} style="--paint: ${WIRE_PAINT[color]}" @click=${() => this.apply(chooseWireColor(this.editing, color))}></button>
                    `
                )}
            </span>
        `;
        // What a meter would show, while the circuit works.
        const measured = (texts: string[]): TemplateResult | typeof nothing =>
            texts.length > 0 ? html`<span class="measured" id="bb_measured">${texts.join(" · ")}</span>` : nothing;
        if (item && "wire" in item) {
            const volt = this.socketVolt(item.wire.from);
            return html`<span class="name">${msg("Wire")}</span>${measured(volt ? [volt] : [])}${colors(item.wire.color)}${remove}`;
        }
        if (item && "part" in item) {
            const description = partDescription(item.part.type);
            if (!description) {
                return remove;
            }
            const part = item.part;
            const field = (property: PartProperty): TemplateResult => {
                const label = t(property.label);
                if (property.kind === "choice") {
                    return html`
                        <label class="field">${label}
                            <select data-property=${property.name} @change=${(event: Event) => {
                                const option = property.options[(event.target as HTMLSelectElement).selectedIndex];
                                this.apply(changeProperty(this.editing, property.name, option.value));
                            }}>
                                ${property.options.map((option) => html`<option ?selected=${option.value === part.props[property.name]}>${this.optionText(property, option.value)}</option>`)}
                            </select>
                        </label>
                    `;
                }
                return html`
                    <label class="field">${label}
                        <input type="range" data-property=${property.name} min=${property.min} max=${property.max} step=${property.step} .value=${String(part.props[property.name])}
                            aria-valuetext=${this.optionText(property, part.props[property.name])}
                            @change=${(event: Event) => this.apply(changeProperty(this.editing, property.name, Number((event.target as HTMLInputElement).value)))} />
                        <span class="value">${this.optionText(property, part.props[property.name])}</span>
                    </label>
                `;
            };
            const view = this.live?.parts[part.id];
            const values: string[] = [];
            if (view?.broken) {
                values.push(msg("broken"));
            } else if (view) {
                if (view.amp !== null) values.push(this.milliamp(view.amp));
                if (view.volt !== null && part.type !== "button") values.push(this.volt(Math.abs(view.volt)));
                if (view.signal !== null && description.signal) {
                    values.push(description.signal.kind === "servo" ? `${this.number(view.signal, 0)}°` : `${this.number(view.signal, 0)} Hz`);
                }
            }
            const held = !!this.live?.inputs[part.id]?.pressed;
            return html`
                <span class="name">${t(description.label)}</span>
                ${measured(values)}
                ${this.live && description.hold
                    ? html`<button class="action" id="bb_hold" aria-pressed=${held ? "true" : "false"} @click=${() => this.setInputs(part.id, held ? {} : { pressed: true })}>
                          <span class="icon" aria-hidden="true">${held ? "radio_button_checked" : "radio_button_unchecked"}</span>${t(description.hold.label)}
                      </button>`
                    : nothing}
                ${description.properties.map(field)}
                ${description.placement.kind === "footprint"
                    ? html`<button class="action" id="bb_turn" @click=${() => this.apply(turn(this.editing))}><span class="icon" aria-hidden="true">rotate_90_degrees_cw</span>${msg("Turn")}</button>`
                    : nothing}
                ${remove}
            `;
        }
        if (tool === "wire") {
            return html`<span class="name">${msg("Wire")}</span>${colors(wireColor)}`;
        }
        if (this.canTurn()) {
            return html`<button class="action" id="bb_turn" @click=${() => this.apply(turn(this.editing))}><span class="icon" aria-hidden="true">rotate_90_degrees_cw</span>${msg("Turn")}</button>`;
        }
        return nothing;
    }

    /**
     * The circuit in words: for a screen reader, and to find a part by its name. It lies over
     * the shield, so that opening it moves nothing.
     */
    private renderList(): TemplateResult | typeof nothing {
        if (!this.listOpen) {
            return nothing;
        }
        const { circuit, selected } = this.editing;
        const items = [...circuit.parts, ...circuit.wires];
        const problems = this.live?.problems ?? [];
        return html`
            <div class="list" id="bb_list" role="region" aria-label=${msg("Parts and wires")}>
                ${problems.length > 0
                    ? html`<ul class="problems" id="bb_problem_list">${problems.map((problem) => html`<li><span class="icon" aria-hidden="true">warning</span>${this.problemText(problem)}</li>`)}</ul>`
                    : nothing}
                ${items.length === 0
                    ? html`<p>${msg("The breadboard is empty. Choose a part or the wire above, then a hole.")}</p>`
                    : html`
                          <ul>
                              ${items.map(
                                  (item) => html`
                                      <li>
                                          <button class="link" aria-pressed=${item.id === selected ? "true" : "false"} @click=${() => this.apply(selectItem(this.editing, item.id))}>
                                              ${this.itemName(item.id)}
                                          </button>
                                          <span class="where">${socketsOf(circuit, item.id).map((id) => this.socketShort(id)).join(" – ")}</span>
                                      </li>
                                  `
                              )}
                          </ul>
                          <button class="action" id="bb_clear" @click=${() => this.apply(clear(this.editing))}>${msg("Empty the breadboard")}</button>
                      `}
            </div>
        `;
    }

    render() {
        const { circuit, selected, past, future } = this.editing;
        const selection = this.renderSelection();
        const wireIcon = html`<svg class="picture" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7 Q 12 24 20 7" fill="none" stroke="#d62a20" stroke-width="3" stroke-linecap="round"/><circle cx="4" cy="7" r="2.4" fill="#555"/><circle cx="20" cy="7" r="2.4" fill="#555"/></svg>`;
        return html`
            <div class="editor" @keydown=${this.onKey}>
                <div class="bar" role="toolbar" aria-label=${msg("Breadboard tools")} @keydown=${this.onBarKey}>
                    ${this.renderTool("select", msg("Select"), html`<span class="icon" aria-hidden="true">arrow_selector_tool</span>`)}
                    ${this.renderTool("wire", msg("Wire"), wireIcon)}
                    ${PARTS.map((description) => this.renderTool(description.type, t(description.label), this.renderPartIcon(description)))}
                </div>
                <!-- Two rows that are always there and always as high: nothing moves when a text or a
                     selection comes or goes, so a hole stays where the finger is. -->
                <div id="bb_status" class="status" role="status">${this.status}</div>
                <div class="selection">${selection}</div>
                <div class="scroller" style="--zoom: ${this.zoom}">
                    <svg id="shield" class="tool-${this.editing.tool !== "select" ? "place" : "select"}"
                        viewBox="0 0 ${SHIELD.width} ${SHIELD.height}" tabindex="0" role="application"
                        aria-label=${msg("The expansion shield with the breadboard. Arrow keys move over the holes, Enter chooses a hole.")}
                        aria-describedby="bb_status"
                        @pointerdown=${this.onPointerDown} @pointermove=${this.onPointerMove} @pointerleave=${() => (this.hover = null)}
                        @click=${this.onClick} @keydown=${this.onShieldKey}>
                        <g aria-hidden="true">
                            ${this.renderShield()}
                            ${circuit.parts.map((part) => this.renderPart(part, part.id === selected))}
                            ${circuit.wires.map((wire) => this.renderWire(wire, wire.id === selected))}
                            ${this.renderMarks()}
                        </g>
                    </svg>
                </div>
                ${this.renderList()}
                <div class="foot">
                    <button class="action" id="bb_list_button" aria-expanded=${this.listOpen ? "true" : "false"} aria-controls="bb_list" @click=${() => (this.listOpen = !this.listOpen)}>
                        <span class="icon" aria-hidden="true">${this.listOpen ? "expand_more" : "list"}</span><span class="wide">${msg(str`Parts and wires: ${circuit.parts.length + circuit.wires.length}`)}</span><span class="narrow" aria-hidden="true">${circuit.parts.length + circuit.wires.length}</span>
                    </button>
                    ${this.live && this.live.problems.length > 0
                        ? html`<button class="action warn" id="bb_problems" @click=${() => (this.listOpen = true)}>
                              <span class="icon" aria-hidden="true">warning</span><span class="wide">${msg(str`Problems: ${this.live.problems.length}`)}</span><span class="narrow" aria-hidden="true">${this.live.problems.length}</span>
                          </button>`
                        : nothing}
                    <span class="spacer"></span>
                    <button class="tool plain" id="bb_undo" title=${msg("Undo")} aria-label=${msg("Undo")} ?disabled=${past.length === 0} @click=${() => this.apply(undo(this.editing))}>
                        <span class="icon" aria-hidden="true">undo</span>
                    </button>
                    <button class="tool plain" id="bb_redo" title=${msg("Do again")} aria-label=${msg("Do again")} ?disabled=${future.length === 0} @click=${() => this.apply(redo(this.editing))}>
                        <span class="icon" aria-hidden="true">redo</span>
                    </button>
                    <button class="tool plain" id="bb_zoom_out" title=${msg("Smaller")} aria-label=${msg("Smaller")} ?disabled=${this.zoom === ZOOMS[0]} @click=${() => this.setZoom(-1)}>
                        <span class="icon" aria-hidden="true">zoom_out</span>
                    </button>
                    <button class="tool plain" id="bb_zoom_in" title=${msg("Larger")} aria-label=${msg("Larger")} ?disabled=${this.zoom === ZOOMS[ZOOMS.length - 1]} @click=${() => this.setZoom(1)}>
                        <span class="icon" aria-hidden="true">zoom_in</span>
                    </button>
                </div>
            </div>
        `;
    }

    static styles = css`
        :host {
            position: absolute;
            inset: 0;
            display: block;
            container-type: inline-size;
            background: var(--dwengo-surface-alt, #f4f6f1);
            color: var(--dwengo-text, #1e2b11);
            font-family: var(--dwengo-font, sans-serif);
            font-size: var(--dwengo-font-size-s, 0.875rem);
        }
        .editor {
            position: relative;
            display: flex;
            flex-direction: column;
            height: 100%;
        }
        .icon {
            font-family: "Material Symbols Outlined";
            font-weight: normal;
            font-style: normal;
            font-size: 20px;
            line-height: 1;
            letter-spacing: normal;
            text-transform: none;
            white-space: nowrap;
            direction: ltr;
            -webkit-font-feature-settings: "liga";
            font-feature-settings: "liga";
            -webkit-font-smoothing: antialiased;
        }
        .bar,
        .foot,
        .selection {
            flex: none;
            display: flex;
            align-items: center;
            gap: 4px;
            padding: 4px var(--dwengo-space-s, 8px);
            background: var(--dwengo-surface, #fff);
        }
        .bar {
            overflow-x: auto;
        }
        .foot {
            border-top: 1px solid var(--dwengo-border, #d7ddd1);
        }
        .spacer {
            flex: 1 1 0;
        }
        button {
            font: inherit;
            color: inherit;
            cursor: pointer;
        }
        button:disabled {
            cursor: default;
            opacity: 0.45;
        }
        .tool,
        .action {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            box-sizing: border-box;
            height: 36px;
            min-width: 36px;
            padding: 0 var(--dwengo-space-s, 8px) 0 6px;
            border: 1px solid var(--dwengo-border-strong, #b6beae);
            border-radius: var(--dwengo-radius-m, 8px);
            background: var(--dwengo-surface, #fff);
            white-space: nowrap;
        }
        .tool.plain {
            justify-content: center;
            padding: 0;
        }
        .tool:hover:not(:disabled),
        .action:hover {
            background: var(--dwengo-surface-alt, #f4f6f1);
        }
        .tool[aria-pressed="true"] {
            border-color: var(--dwengo-primary, #4e7d24);
            background: var(--dwengo-success-bg, #e3f1d6);
            box-shadow: inset 0 0 0 1px var(--dwengo-primary, #4e7d24);
            font-weight: 600;
        }
        .picture {
            flex: none;
            width: 24px;
            height: 24px;
        }
        button:focus-visible,
        select:focus-visible,
        input:focus-visible,
        .link:focus-visible {
            outline: none;
            box-shadow: var(--dwengo-focus-ring, 0 0 0 3px rgb(135 197 68 / 0.6));
        }
        /* In a narrow pane a tool is its picture; its name is its title and its name for a screen reader. */
        @container (max-width: 700px) {
            .tool .word {
                position: absolute;
                width: 1px;
                height: 1px;
                overflow: hidden;
                clip-path: inset(50%);
                white-space: nowrap;
            }
            .tool {
                justify-content: center;
                padding: 0 6px;
            }
        }
        .status {
            flex: none;
            box-sizing: border-box;
            height: calc(1.3em + 4px);
            padding: 2px var(--dwengo-space-s, 8px);
            overflow: hidden;
            background: var(--dwengo-surface, #fff);
            color: var(--dwengo-text-secondary, #56614b);
            line-height: 1.3;
        }
        .selection {
            box-sizing: border-box;
            height: 42px;
            gap: var(--dwengo-space-s, 8px);
            overflow-x: auto;
            border-bottom: 1px solid var(--dwengo-border, #d7ddd1);
            white-space: nowrap;
        }
        .selection > * {
            flex: none;
        }
        /* A narrow pane has room for two lines of text. */
        @container (max-width: 700px) {
            .status {
                height: calc(2.6em + 4px);
            }
        }
        .name {
            font-weight: 600;
        }
        .measured {
            padding: 2px 8px;
            border-radius: 4px;
            background: var(--dwengo-surface-alt, #f4f6f1);
            font-variant-numeric: tabular-nums;
        }
        /* In a narrow pane the buttons of the foot show their number only; the full text stays their name. */
        .narrow {
            display: none;
        }
        @container (max-width: 520px) {
            .foot .wide {
                position: absolute;
                width: 1px;
                height: 1px;
                overflow: hidden;
                clip-path: inset(50%);
                white-space: nowrap;
            }
            .foot .narrow {
                display: inline;
            }
        }
        .action.warn {
            border-color: #8a5a00;
            background: #fff4d6;
            color: #5c3c00;
        }
        .problems {
            margin: 0 0 var(--dwengo-space-s, 8px);
            padding: 0;
            list-style: none;
        }
        .problems li {
            display: flex;
            gap: 6px;
            align-items: flex-start;
            padding: 4px 6px;
            border-radius: 4px;
            background: #fff4d6;
            color: #3d2800;
        }
        .problems li + li {
            margin-top: 4px;
        }
        .field {
            display: inline-flex;
            align-items: center;
            gap: 6px;
        }
        .field .value {
            min-width: 3.2em;
        }
        select {
            box-sizing: border-box;
            height: 32px;
            padding: 0 4px 0 8px;
            border: 1px solid var(--dwengo-border-strong, #b6beae);
            border-radius: var(--dwengo-radius-m, 8px);
            background: var(--dwengo-surface, #fff);
            color: inherit;
            font: inherit;
        }
        input[type="range"] {
            width: 7rem;
            accent-color: var(--dwengo-primary, #4e7d24);
        }
        .action {
            height: 32px;
        }
        .colors {
            display: inline-flex;
            gap: 4px;
        }
        .color {
            box-sizing: border-box;
            width: 26px;
            height: 26px;
            padding: 0;
            border: 2px solid var(--dwengo-surface, #fff);
            border-radius: 50%;
            background: var(--paint);
            box-shadow: 0 0 0 1px var(--dwengo-border-strong, #b6beae);
        }
        .color[aria-checked="true"] {
            box-shadow: 0 0 0 3px var(--dwengo-primary, #4e7d24);
        }
        .color:focus-visible {
            box-shadow: 0 0 0 3px var(--dwengo-primary, #4e7d24), var(--dwengo-focus-ring, 0 0 0 6px rgb(135 197 68 / 0.6));
        }

        /* The shield is as large as its pane allows, times the zoom; a larger one scrolls. In a
           low pane (a phone) it is at least 340 px wide, or as wide as the pane, and scrolls. */
        .scroller {
            flex: 1 1 0;
            min-height: 0;
            overflow: auto;
            container-type: size;
            display: grid;
            place-items: safe center;
        }
        #shield {
            display: block;
            width: calc(max(min(100cqw - 12px, (100cqh - 12px) * ${SHIELD.width} / ${SHIELD.height}), min(100cqw - 12px, 340px)) * var(--zoom, 1));
            aspect-ratio: ${SHIELD.width} / ${SHIELD.height};
            margin: 6px;
            touch-action: pan-x pan-y;
            user-select: none;
            -webkit-user-select: none;
        }
        #shield:focus {
            outline: none;
        }
        #shield.tool-place {
            cursor: crosshair;
        }
        .pcb {
            fill: #1f8a3b;
            stroke: #14602a;
            stroke-width: 0.1;
        }
        .screw {
            fill: #c9ccd1;
            stroke: #6f747a;
            stroke-width: 0.12;
        }
        .breadboard {
            fill: #f7f7f2;
            stroke: #b9b9b0;
            stroke-width: 0.08;
        }
        .groove {
            fill: #e2e2da;
        }
        /* The strips of metal under the holes: the holes of a strip are connected. */
        .metal {
            fill: #f3d5cd;
        }
        .hole {
            fill: #3a3a3a;
        }
        .header {
            fill: #1c1c1c;
        }
        .pinhole {
            fill: #4a4a4a;
            stroke: #000;
            stroke-width: 0.05;
        }
        .silk {
            fill: #fff;
            font-family: var(--dwengo-font-mono, ui-monospace, "DejaVu Sans Mono", monospace);
            font-size: 0.62px;
            font-weight: 600;
        }
        .silk.brand {
            font-size: 0.8px;
            font-weight: 400;
            letter-spacing: 0.04px;
        }
        .mark {
            fill: #8b8b82;
            font-size: 0.5px;
        }
        .item {
            cursor: pointer;
        }
        #shield.tool-place .item {
            cursor: crosshair;
        }
        .wire path {
            fill: none;
            stroke-linecap: round;
        }
        .wire .edge {
            stroke: rgb(0 0 0 / 0.55);
            stroke-width: 0.36;
        }
        .wire .core {
            stroke-width: 0.26;
        }
        .wire .end {
            stroke: rgb(0 0 0 / 0.55);
            stroke-width: 0.05;
        }
        .wire .halo {
            stroke: transparent;
            stroke-width: 0.9;
        }
        .wire.selected .halo {
            stroke: rgb(255 255 255 / 0.85);
        }
        .part.selected {
            filter: drop-shadow(0 0 0.12px #fff) drop-shadow(0 0 0.18px #fff);
        }
        .ring {
            fill: none;
            stroke-width: 0.12;
            pointer-events: none;
        }
        .ring.end {
            stroke: #fff;
            stroke-width: 0.16;
            filter: drop-shadow(0 0 0.06px #000);
        }
        .ring.end.up {
            stroke: #ffb300;
        }
        .ring.pending {
            stroke: #ffb300;
            stroke-width: 0.16;
            fill: rgb(255 179 0 / 0.35);
        }
        .ring.hover {
            stroke: rgb(255 255 255 / 0.9);
            stroke-dasharray: 0.2 0.12;
        }
        .ring.ghost {
            stroke: #fff;
            fill: rgb(255 255 255 / 0.45);
        }
        .ring.ghost.bad {
            stroke: #c62828;
            fill: rgb(198 40 40 / 0.35);
        }
        .ring.cursor {
            display: none;
            stroke: #111;
            stroke-width: 0.14;
            filter: drop-shadow(0 0 0.08px #fff) drop-shadow(0 0 0.08px #fff);
        }
        #shield:focus-visible .ring.cursor {
            display: inline;
        }
        #shield:focus-visible .pcb {
            stroke: #111;
            stroke-width: 0.2;
        }
        .preview {
            stroke: #fff;
            stroke-width: 0.14;
            stroke-dasharray: 0.3 0.2;
            stroke-linecap: round;
            pointer-events: none;
        }

        .list {
            position: absolute;
            left: 0;
            right: 0;
            bottom: 45px;
            max-height: 60%;
            overflow: auto;
            padding: var(--dwengo-space-s, 8px);
            background: var(--dwengo-surface, #fff);
            border-top: 1px solid var(--dwengo-border-strong, #b6beae);
            box-shadow: 0 -4px 12px rgb(0 0 0 / 0.15);
        }
        .list ul {
            margin: 6px 0;
            padding-left: 1.2em;
        }
        .list li {
            margin: 2px 0;
        }
        .list p {
            margin: 6px 0;
        }
        .link {
            padding: 2px 4px;
            border: 0;
            border-radius: 4px;
            background: none;
            text-decoration: underline;
        }
        .link[aria-pressed="true"] {
            background: var(--dwengo-success-bg, #e3f1d6);
            font-weight: 600;
        }
        .where {
            color: var(--dwengo-text-secondary, #56614b);
        }
        @media (pointer: coarse) {
            .tool,
            .action,
            select {
                height: var(--dwengo-touch-target, 44px);
                min-width: var(--dwengo-touch-target, 44px);
            }
            .tool {
                flex: none;
            }
            .selection {
                height: 52px;
            }
            .list {
                bottom: 53px;
            }
            .color {
                width: 36px;
                height: 36px;
            }
        }
    `;
}
