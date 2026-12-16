/**
 * <dwengo-breadboard-editor>: the Dwengo expansion shield with its breadboard, on which the user
 * builds a circuit (REFACTORING_PLAN.md A12.7).
 *
 * The shield, the circuit, the parts and what every action does are in
 * DwenguinoIDE/js/src/scenario/breadboard/ (expansion_board.ts, circuit.ts, parts/, editing.ts),
 * without the page and with tests. This element draws an Editing and passes the user's actions
 * on: a tool from the tray, then a socket (pointer, finger, or the arrow keys and Enter). What
 * the next choice would do is shown before it is made: a part that is being placed or moved is
 * drawn half see-through where it would land. With a mouse an end, a whole part or a piece of a
 * straight wire can also be dragged.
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
    EMPTY_CIRCUIT, WIRE_COLORS, addPart, bendWire, findItem, footprintSockets, itemShifted, occupied, putProblem, socketsOf, terminalMoved, wirePath,
    type Circuit, type PlacedPart, type Point, type Wire, type WireColor, type WireRoute,
} from "../../../../../DwenguinoIDE/js/src/scenario/breadboard/circuit";
import {
    bendSelected, cancel, changeProperty, chooseTool, chooseWireColor, chooseWireRoute, clear, needsTwoSockets, pieces, redo, removeSelected, selectItem,
    shiftSelected, startEditing, takePiece, tapSocket, turn, undo,
    type Editing, type Message, type Outcome,
} from "../../../../../DwenguinoIDE/js/src/scenario/breadboard/editing";
import { PART_GROUPS, partDescription } from "../../../../../DwenguinoIDE/js/src/scenario/breadboard/parts/index";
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
/** Where the choice to fold the tray is kept, in this browser. */
const TRAY_KEY = "dwengo.breadboard.tray";
/** Sizes of the tray in px, as the styles below make them: for choosing where it goes. */
const TRAY = { sideWidth: 250, tile: 78, row: 68, heading: 20, folded: 50, rest: 110 };
const half = (value: number): number => Math.round(value * 2) / 2;

/** What the mouse drags: a part or wire as a whole, or a piece of a straight wire. */
type Drag =
    | { kind: "body"; item: string; x: number; y: number; dx: number; dy: number; moved: boolean }
    | { kind: "piece"; piece: number; to: number | null };

type Ghost = { leaving: string | null; picture: TemplateResult | typeof nothing };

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
    /** The tray shows one row of pictures instead of every part with its name. */
    @state() private folded = false;
    /** The open tray stands left of the shield instead of above it: where it leaves the shield the most room. */
    @state() private side = false;
    /** The user chose to fold the tray or not; without a choice the size of the pane decides. */
    private foldChosen = false;
    /** The open tray leaves the shield little room (a phone): there it is opened to choose a part and folds again. */
    private cramped = false;
    /** The user opened the tray in this cramped pane just now. */
    private opened = false;
    private sizes: ResizeObserver | null = null;
    /** What the mouse drags, from button down to button up. */
    @state() private drag: Drag | null = null;
    /** The last choice was made with the keyboard: what the next one would do is shown at the arrow keys' place. */
    @state() private keyboard = false;
    /** True while a picture is taken: the circuit is drawn without the marks of editing. */
    @state() private plain = false;
    /** The socket where the mouse button went down: a drag from there to another socket is two taps. */
    private pressed: string | null = null;
    /** The click that follows a drag does nothing more. */
    private skipClick = false;
    /**
     * The circuit at work, while a program runs: how bright the LEDs are, the values to read and
     * what is wrong. null when no program runs: then the circuit is a drawing.
     */
    @property({ attribute: false }) live: LiveView | null = null;
    /**
     * The circuit is fixed (a starter project, A15.6): it is shown and it works, and what a hand
     * does to a real circuit still goes (press a button, turn a knob), but nothing is placed,
     * moved, changed or removed.
     */
    @property({ type: Boolean }) fixed = false;
    /** Part types the tray does not offer (a lesson's choice, A15.7). What is on the board stays. */
    @property({ attribute: false }) hiddenParts: string[] = [];

    /** The groups of the tray with the parts that are offered; a group without parts is left out. */
    private get groups(): { name: (typeof PART_GROUPS)[number]["name"]; parts: readonly PartDescription[] }[] {
        return PART_GROUPS.map((group) => ({ name: group.name, parts: group.parts.filter((part) => !this.hiddenParts.includes(part.type)) })).filter((group) => group.parts.length > 0);
    }
    /** The push button that a pointer holds down. */
    private holding: string | null = null;
    /** The push button the pointer went down on: the click that follows selects it. */
    private held: string | null = null;
    /** The problems that were told already, so that a new one is said once. */
    private toldProblems = new Set<string>();
    private readonly onPointerUp = (event: Event): void => this.release(event.type === "pointerup");

    connectedCallback(): void {
        super.connectedCallback();
        window.addEventListener("pointerup", this.onPointerUp);
        window.addEventListener("pointercancel", this.onPointerUp);
        try {
            const kept = localStorage.getItem(TRAY_KEY);
            this.foldChosen = kept !== null;
            this.folded = kept === "folded";
        } catch {
            // No storage: the size of the pane decides.
        }
        this.sizes = new ResizeObserver(() => this.fitTray());
        this.sizes.observe(this);
    }

    /**
     * Puts the open tray where the shield stays largest: left of it in a wide pane, above it in
     * a high one. Until the user chooses, the tray is folded where it would leave the shield
     * much smaller than one row does (a phone).
     */
    private fitTray(): void {
        const width = this.clientWidth, height = this.clientHeight;
        if (width === 0 || height === 0) {
            return;
        }
        // How many rows the groups take above the shield: they stand next to each other as far as they fit.
        const line = width - 16;
        let rows = 0, used = 0;
        for (const tiles of [2, ...this.groups.map((group) => group.parts.length)]) {
            const need = tiles * TRAY.tile;
            if (used > 0 && used + 16 + need > line) {
                rows++;
                used = 0;
            }
            // A group that is wider than the pane goes over rows of its own.
            rows += Math.max(0, Math.ceil(need / line) - 1);
            used += (used > 0 ? 16 : 0) + Math.min(need, line);
        }
        rows += used > 0 ? 1 : 0;
        const room = height - TRAY.rest;
        const scale = (w: number, h: number): number => Math.min(w / SHIELD.width, h / SHIELD.height);
        const beside = scale(width - TRAY.sideWidth, room);
        const above = scale(width, room - rows * (TRAY.row + TRAY.heading) - 12);
        // Beside the shield only where the pane is wide enough for both.
        this.side = width >= 600 && beside >= above;
        this.cramped = (this.side ? beside : above) < 0.7 * scale(width, room - TRAY.folded);
        if (!this.foldChosen && !this.opened) {
            this.folded = this.cramped;
        }
    }

    disconnectedCallback(): void {
        window.removeEventListener("pointerup", this.onPointerUp);
        window.removeEventListener("pointercancel", this.onPointerUp);
        this.sizes?.disconnect();
        this.sizes = null;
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
            this.editing = { ...startEditing(circuit ?? EMPTY_CIRCUIT), tool: this.editing.tool, wireColor: this.editing.wireColor, wireRoute: this.editing.wireRoute };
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

    /** The name of a pin as it is printed on the shield: "D13", "A0". */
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

    /** A socket as short as it is printed: "c5", "D13", "+". */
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
                return msg(str`${name} is selected. Choose one of its ends to move that end.`);
            case "takenUp":
                return msg(str`${name}: choose the hole to move this end to.`);
            case "bendWhere":
                return msg("Choose where this piece of the wire goes: a place on the shield, or the arrow keys and then Enter.");
            case "bent":
                return msg("The wire is bent.");
            case "noBend":
                return msg("The wire cannot be bent there.");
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
    private apply(result: Outcome | Editing, kind: "edit" | "value" = "edit"): void {
        const before = this.editing.circuit;
        const outcome: Outcome = "editing" in result ? result : { editing: result, message: { key: "none" } };
        const next = outcome.editing;
        // A fixed circuit: only a value changes (a knob), and nothing is taken up to move, bend or place.
        if (this.fixed && ((next.circuit !== before && kind !== "value") || next.moving !== null || next.pending !== null || next.bending !== null || next.tool !== "select")) {
            this.status = msg("This circuit is fixed: you cannot change it.");
            return;
        }
        this.editing = outcome.editing;
        this.status = this.messageText(outcome.message, outcome.editing);
        if (outcome.editing.circuit !== before) {
            this.dispatchEvent(new CustomEvent<{ circuit: Circuit }>("circuit-change", { detail: { circuit: outcome.editing.circuit }, bubbles: true, composed: true }));
        }
    }

    /** A place of the page as a place on the shield, in pitches. */
    private pointAt(event: MouseEvent): DOMPoint | null {
        const shield = this.renderRoot.querySelector<SVGSVGElement>("#shield");
        const matrix = shield?.getScreenCTM();
        return shield && matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()) : null;
    }

    /** The socket at a place of the page, within reach; null when there is none. */
    private socketAtPoint(event: MouseEvent, reach: number): Socket | null {
        const point = this.pointAt(event);
        return point ? nearestSocket(point.x, point.y, reach) : null;
    }

    /** The line of the selected wire when it is a straight one. */
    private selectedPath(): Point[] | null {
        const item = findItem(this.editing.circuit, this.editing.selected);
        return item && "wire" in item ? wirePath(item.wire) : null;
    }

    /** True when this piece of the selected wire lies flat: it is shifted up and down. */
    private isHorizontal(piece: number): boolean {
        const path = this.selectedPath();
        return !!path && !!path[piece + 1] && Math.abs(path[piece][1] - path[piece + 1][1]) < 0.01;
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

    /** The pointer went up (`done`) or was taken away: lets a button go and ends a drag. */
    private release(done = true): void {
        if (this.holding !== null) {
            this.setInputs(this.holding, {});
            this.holding = null;
        }
        const drag = this.drag;
        if (!drag) {
            return;
        }
        this.drag = null;
        if (!done) {
            return;
        }
        if (drag.kind === "piece") {
            // Dragged: the piece goes there. Only tapped: it is taken up, and the next tap says where it goes.
            this.skipClick = true;
            this.apply(drag.to !== null ? bendSelected(this.editing, drag.to, drag.piece) : takePiece(this.editing, this.editing.bending === drag.piece ? null : drag.piece));
        } else if (drag.moved) {
            this.skipClick = true;
            if (drag.dx !== 0 || drag.dy !== 0) {
                this.apply(shiftSelected(selectItem(this.editing, drag.item).editing, drag.dx, drag.dy));
            }
        }
    }

    /** True for a part the user can act on while the circuit works: a button to hold down, a sensor to touch. */
    private isButton(id: string | null): boolean {
        const item = findItem(this.editing.circuit, id);
        return !!item && "part" in item && !!partDescription(item.part.type)?.hold;
    }

    private onPointerDown(event: PointerEvent): void {
        this.held = null;
        this.skipClick = false;
        this.drag = null;
        this.keyboard = false;
        const { tool, moving, bending, selected } = this.editing;
        const primary = event.button === 0;
        // A handle of the selected straight wire: its piece is dragged, or with a finger tapped.
        const handle = event.composedPath().find((target) => target instanceof Element && target.hasAttribute("data-piece")) as Element | undefined;
        if (handle && primary && tool === "select" && !this.fixed) {
            this.pressed = null;
            this.drag = { kind: "piece", piece: Number(handle.getAttribute("data-piece")), to: null };
            return;
        }
        // A push button is held down as long as the pointer is, while the circuit works; also a
        // button that lies under a wire.
        if (this.live && tool === "select" && moving === null && bending === null) {
            const under = (this.renderRoot as ShadowRoot).elementsFromPoint(event.clientX, event.clientY)
                .map((element) => element.closest("[data-item]")?.getAttribute("data-item") ?? null)
                .find((id) => this.isButton(id));
            if (under) {
                this.holding = this.held = under;
                this.setInputs(under, { pressed: true });
            }
        }
        const mouse = event.pointerType !== "touch" && primary;
        const at = mouse ? this.socketAtPoint(event, REACH.mouse) : null;
        this.pressed = at?.id ?? null;
        // A part or a wire itself, not one of its ends: the mouse drags it as a whole.
        const item = this.itemAt(event);
        const point = this.pointAt(event);
        if (mouse && point && item && !this.fixed && tool === "select" && moving === null && bending === null && this.holding === null
            && !(at && socketsOf(this.editing.circuit, item).includes(at.id)) && (selected === item || !at || !occupied(this.editing.circuit).has(at.id))) {
            this.pressed = null;
            this.drag = { kind: "body", item, x: point.x, y: point.y, dx: 0, dy: 0, moved: false };
        }
    }

    private onPointerMove(event: PointerEvent): void {
        if (event.pointerType === "touch") {
            return;
        }
        this.keyboard = false;
        const point = this.pointAt(event);
        const drag = this.drag;
        if (drag && point && (event.buttons & 1) === 1) {
            if (drag.kind === "piece") {
                const to = half(this.isHorizontal(drag.piece) ? point.y : point.x);
                if (to !== drag.to) {
                    this.drag = { ...drag, to };
                }
            } else {
                // The item goes along in steps of half a pitch, as far as its ends still find holes.
                const dx = half(point.x - drag.x), dy = half(point.y - drag.y);
                if ((dx !== drag.dx || dy !== drag.dy) && (dx === 0 && dy === 0 ? drag.moved : itemShifted(this.editing.circuit, drag.item, dx, dy) !== null)) {
                    this.drag = { ...drag, dx, dy, moved: true };
                }
            }
            return;
        }
        const hover = this.socketAtPoint(event, REACH.mouse)?.id ?? null;
        if (hover !== this.hover) {
            this.hover = hover;
        }
        // A drag from one socket to another: leaving the first one is the first tap, so that what
        // is dragged goes along with the mouse; letting go is the second tap.
        const { tool, pending, moving, bending } = this.editing;
        if ((event.buttons & 1) === 1 && this.pressed && hover && hover !== this.pressed && pending === null && moving === null && bending === null
            && (needsTwoSockets(tool) || tool === "select")) {
            const first = tapSocket(this.editing, this.pressed);
            if (first.editing.pending !== null || first.editing.moving !== null) {
                this.apply(first);
            }
            this.pressed = null;
        }
    }

    private onClick(event: MouseEvent): void {
        if (this.skipClick) {
            this.skipClick = false;
            return;
        }
        const touch = (event as PointerEvent).pointerType === "touch";
        const at = this.socketAtPoint(event, touch ? REACH.touch : REACH.mouse);
        this.pressed = null;
        const item = this.held ?? this.itemAt(event);
        this.held = null;
        const { tool, moving, bending } = this.editing;

        // A piece of a wire was taken up: this is where it goes.
        if (bending !== null) {
            const point = this.pointAt(event);
            if (point) {
                this.apply(bendSelected(this.editing, this.isHorizontal(bending) ? point.y : point.x));
            }
            return;
        }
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
        this.apply(tapSocket(this.editing, at.id));
    }

    private onShieldKey(event: KeyboardEvent): void {
        const direction = ARROWS[event.key];
        const bending = this.editing.bending;
        // A piece of a wire that was taken up: the arrow keys shift it by half a pitch, Enter is done.
        if (bending !== null && (direction || event.key === "Enter" || event.key === " ")) {
            event.preventDefault();
            const path = this.selectedPath();
            if (!direction || !path) {
                this.apply(takePiece(this.editing, null));
                return;
            }
            const flat = this.isHorizontal(bending);
            const step = flat ? { up: -0.5, down: 0.5, left: 0, right: 0 }[direction] : { left: -0.5, right: 0.5, up: 0, down: 0 }[direction];
            if (step !== 0) {
                this.apply(bendSelected(this.editing, path[bending][flat ? 1 : 0] + step, bending, true));
            }
            return;
        }
        if (direction) {
            this.keyboard = true;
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
            this.keyboard = true;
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
     * The tray is one stop for the Tab key, as a toolbar is: the arrow keys go from button to
     * button, Enter chooses.
     */
    private onBarKey(event: KeyboardEvent): void {
        const buttons = Array.from(this.renderRoot.querySelectorAll<HTMLButtonElement>(".bar button"));
        const at = buttons.findIndex((button) => button.matches(":focus"));
        const to = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: buttons.length - 1 }[event.key];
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

    private setFolded(folded: boolean): void {
        this.folded = folded;
        this.opened = !folded && this.cramped;
        if (this.cramped) {
            // Here the tray is only opened to choose from: nothing to keep.
            return;
        }
        this.foldChosen = true;
        try {
            localStorage.setItem(TRAY_KEY, folded ? "folded" : "open");
        } catch {
            // Without storage the choice lasts as long as the page.
        }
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

    /**
     * A wire. `look` is how it is drawn: "selected", "leaving" (it is being moved away from
     * here), "ghost" or "ghost bad" (where it would land; not to be clicked).
     */
    private renderWire(wire: Wire, look = ""): TemplateResult | typeof nothing {
        const a = socket(wire.from);
        const b = socket(wire.to);
        if (!a || !b) {
            return nothing;
        }
        const line = wirePath(wire);
        // A hanging wire sags a little: the longer, the more. A straight one lies in pieces.
        const sag = Math.min(1.6, 0.25 + Math.hypot(b.x - a.x, b.y - a.y) * 0.08);
        const path = line
            ? "M " + line.map(([x, y]) => `${x} ${y}`).join(" L ")
            : `M ${a.x} ${a.y} Q ${(a.x + b.x) / 2} ${(a.y + b.y) / 2 + sag} ${b.x} ${b.y}`;
        const ghost = look.startsWith("ghost");
        // The handles of a selected straight wire: one in the middle of every piece that is long enough to hold one.
        const handles = line && look === "selected" && this.editing.tool === "select" && this.editing.moving === null
            ? line.slice(0, -1).map(([x, y], piece) => {
                  const [nx, ny] = line[piece + 1];
                  if (Math.hypot(nx - x, ny - y) < 0.99) {
                      return nothing;
                  }
                  const flat = Math.abs(y - ny) < 0.01;
                  return svg`<rect class="handle ${flat ? "flat" : "upright"} ${this.editing.bending === piece ? "taken" : ""}" data-piece=${piece}
                      x=${(x + nx) / 2 - (flat ? 0.4 : 0.26)} y=${(y + ny) / 2 - (flat ? 0.26 : 0.4)} width=${flat ? 0.8 : 0.52} height=${flat ? 0.52 : 0.8} rx="0.16"></rect>`;
              })
            : nothing;
        return svg`
            <g class="${ghost ? "" : "item"} wire ${look}" data-item=${ghost ? nothing : wire.id}>
                <path class="halo" d=${path}></path>
                <path class="edge" d=${path}></path>
                <path class="core" d=${path} stroke=${WIRE_PAINT[wire.color]}></path>
                <circle class="end" cx=${a.x} cy=${a.y} r="0.24" fill=${WIRE_PAINT[wire.color]}></circle>
                <circle class="end" cx=${b.x} cy=${b.y} r="0.24" fill=${WIRE_PAINT[wire.color]}></circle>
                ${handles}
            </g>
        `;
    }

    /** A part; `look` as for a wire. */
    private renderPart(part: PlacedPart, look = ""): TemplateResult | typeof nothing {
        const description = partDescription(part.type);
        const a = socket(part.at[0]);
        const b = socket(part.at[1]);
        if (!description || !a || !b) {
            return nothing;
        }
        const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        const ghost = look.startsWith("ghost");
        const view = ghost ? undefined : this.live?.parts[part.id];
        return svg`
            <g class="${ghost ? "" : "item"} part ${look}" data-item=${ghost ? nothing : part.id} transform="translate(${a.x} ${a.y}) rotate(${angle})">
                ${unsafeSVG(description.picture(part.props, length, view ? { light: view.light, lights: view.lights, signal: view.signal, broken: view.broken, inputs: this.live?.inputs[part.id] ?? {} } : undefined))}
            </g>
        `;
    }

    /**
     * What the next choice would do, drawn half see-through: the part that is being placed, or
     * the item that is being moved, where it would land. `leaving` is the item that is drawn
     * faint where it still is.
     */
    private renderGhost(): Ghost {
        const { circuit, selected, moving, pending, tool, wireColor, wireRoute } = this.editing;
        const none: Ghost = { leaving: null, picture: nothing };
        const rings = (ids: string[], bad: boolean): TemplateResult[] =>
            ids.map((id) => socket(id)).filter((s): s is Socket => s !== null).map((s) => svg`<circle class="ring ghost ${bad ? "bad" : ""}" cx=${s.x} cy=${s.y} r="0.42"></circle>`);
        const draw = (item: { part: PlacedPart } | { wire: Wire }, bad: boolean): TemplateResult => {
            const look = bad ? "ghost bad" : "ghost";
            return "wire" in item
                ? svg`${this.renderWire(item.wire, look)}${rings([item.wire.from, item.wire.to], bad)}`
                : svg`${this.renderPart(item.part, look)}${rings(item.part.at, bad)}`;
        };
        const moved = (id: string, at: string[] | null, shift: [number, number] = [0, 0]): Ghost => {
            const item = findItem(circuit, id);
            if (!item || !at || at.join() === socketsOf(circuit, id).join()) {
                return none;
            }
            const bad = putProblem(circuit, id, at) !== null;
            const there = "wire" in item
                ? { wire: { ...item.wire, from: at[0], to: at[1], via: item.wire.via?.map(([x, y]): Point => [x + shift[0], y + shift[1]]) } }
                : { part: { ...item.part, at } };
            return { leaving: id, picture: draw(there, bad) };
        };

        // What the mouse drags.
        const drag = this.drag;
        if (drag?.kind === "body") {
            return drag.moved ? moved(drag.item, itemShifted(circuit, drag.item, drag.dx, drag.dy), [drag.dx, drag.dy]) : none;
        }
        if (drag?.kind === "piece") {
            const bent = drag.to !== null && selected !== null ? bendWire(circuit, selected, drag.piece, drag.to) : null;
            const wire = bent?.ok ? bent.circuit.wires.find((each) => each.id === selected) : null;
            return wire ? { leaving: selected, picture: this.renderWire(wire, "ghost") } : none;
        }
        // The place the next choice is about: under the mouse, or where the arrow keys are.
        const place = socket(this.hover) ?? (this.keyboard ? socket(this.cursor) : null);
        if (!place) {
            return none;
        }
        if (tool === "select") {
            return selected !== null && moving !== null ? moved(selected, terminalMoved(circuit, selected, moving, place.id)) : none;
        }
        const taken = occupied(circuit);
        if (tool === "wire") {
            if (pending === null || pending === place.id) {
                return none;
            }
            const wire: Wire = wireRoute === "straight" ? { id: "ghost", from: pending, to: place.id, color: wireColor, route: "straight" } : { id: "ghost", from: pending, to: place.id, color: wireColor };
            return { leaving: null, picture: draw({ wire }, taken.has(place.id)) };
        }
        const description = partDescription(tool);
        if (!description) {
            return none;
        }
        const part = (at: string[]): PlacedPart => ({ id: "ghost", type: description.type, at, props: defaultProperties(description) });
        if (description.placement.kind === "footprint") {
            // The first turn that fits, as a tap would take; when none fits, the turn that is chosen.
            const turns = description.placement.rotations;
            const tries = turns.map((_, step) => footprintSockets(description, place, turns[(this.editing.turn + step) % turns.length])).filter((at): at is string[] => at !== null);
            const free = tries.find((at) => !at.some((id) => taken.has(id)));
            const at = free ?? tries[0];
            return at ? { leaving: null, picture: draw({ part: part(at) }, !free) } : { leaving: null, picture: svg`${rings([place.id], true)}` };
        }
        if (pending !== null) {
            return pending === place.id ? none : { leaving: null, picture: draw({ part: part([pending, place.id]) }, !addPart(circuit, description.type, [pending, place.id]).ok) };
        }
        // Before the first leg is in: the part at a usual length, to show its size. The second hole is still to choose.
        const span = Math.min(description.placement.max, Math.max(Math.ceil(description.placement.min), 3));
        const others = [[0, span], [0, -span], [span, 0], [-span, 0]]
            .map(([x, y]) => nearestSocket(place.x + x, place.y + y, 0.1))
            .filter((s): s is Socket => s !== null);
        const other = others.find((s) => !taken.has(s.id)) ?? others[0];
        return other ? { leaving: null, picture: draw({ part: part([place.id, other.id]) }, taken.has(place.id)) } : none;
    }

    /** The rings on sockets: the ends of the selected item, the first socket, the mouse, the arrow keys. */
    /**
     * For a picture of the circuit (A15.1): draws the shield as it is at this moment, without
     * the marks of editing (selection, cursor, handles, the ghost), lets `take` read it, and
     * draws it as before. The user sees nothing of it: `take` must not wait.
     */
    async plainShield<T>(take: (shield: SVGSVGElement, size: { width: number; height: number }) => T): Promise<T> {
        this.plain = true;
        try {
            await this.updateComplete;
            return take(this.renderRoot.querySelector("#shield") as SVGSVGElement, { width: SHIELD.width, height: SHIELD.height });
        } finally {
            this.plain = false;
        }
    }

    private renderMarks(): TemplateResult {
        const { circuit, selected, moving, pending } = this.editing;
        const ring = (id: string | null, kind: string): TemplateResult | typeof nothing => {
            const s = socket(id);
            return s ? svg`<circle id=${kind === "cursor" ? "cursor" : nothing} class="ring ${kind}" cx=${s.x} cy=${s.y} r="0.42"></circle>` : nothing;
        };
        const ends = socketsOf(circuit, selected);
        const hover = socket(this.hover);
        return svg`
            ${ends.map((id, index) => ring(id, index === moving ? "end up" : "end"))}
            ${ring(pending, "pending")}
            ${hover && !(hover.id === pending) ? ring(hover.id, "hover") : nothing}
            ${ring(this.cursor, "cursor")}
        `;
    }

    private renderTool(tool: string, label: string, icon: TemplateResult): TemplateResult {
        return html`
            <button class="tool tile" data-tool=${tool} aria-pressed=${this.editing.tool === tool ? "true" : "false"} title=${label} tabindex=${this.editing.tool === tool ? 0 : -1}
                @click=${() => {
                    this.apply(chooseTool(this.editing, tool));
                    if (this.cramped) {
                        this.folded = true;
                        this.opened = false;
                    }
                }}>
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
        const routes = (current: WireRoute): TemplateResult => html`
            <span class="routes" role="radiogroup" aria-label=${msg("How the wire lies")}>
                ${(["hanging", "straight"] as const).map(
                    (route) => html`
                        <button class="action route" role="radio" aria-checked=${route === current ? "true" : "false"} data-route=${route} @click=${() => this.apply(chooseWireRoute(this.editing, route))}>
                            <svg class="glyph" viewBox="0 0 20 20" aria-hidden="true"><path d=${route === "hanging" ? "M3 6 Q 10 20 17 6" : "M3 5 H 13 V 15 H 17"} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
                            ${route === "hanging" ? msg("Hanging") : msg("Straight")}
                        </button>
                    `
                )}
            </span>
        `;
        if (item && "wire" in item) {
            const volt = this.socketVolt(item.wire.from);
            const count = pieces(this.editing);
            const bending = this.editing.bending;
            // For the keyboard, and to tell that a straight wire can be bent: takes up its pieces one after the other.
            const bend = count > 0
                ? html`<button class="action" id="bb_bend" aria-pressed=${bending !== null ? "true" : "false"} title=${msg("Shift a piece of the wire sideways, to give the wire corners")}
                      @click=${() => {
                          this.apply(takePiece(this.editing, bending === null ? 0 : bending + 1 < count ? bending + 1 : null));
                          this.renderRoot.querySelector<SVGSVGElement>("#shield")?.focus();
                      }}>
                      <span class="icon" aria-hidden="true">polyline</span>${bending === null ? msg("Bend") : msg(str`Piece ${bending + 1} of ${count}`)}
                  </button>`
                : nothing;
            return html`<span class="name">${msg("Wire")}</span>${measured(volt ? [volt] : [])}${colors(item.wire.color)}${routes(item.wire.route ?? "hanging")}${bend}${remove}`;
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
                            @change=${(event: Event) => this.apply(changeProperty(this.editing, property.name, Number((event.target as HTMLInputElement).value)), "value")} />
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
            return html`<span class="name">${msg("Wire")}</span>${colors(wireColor)}${routes(this.editing.wireRoute)}`;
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
        const ghost: Ghost = this.plain ? { leaving: null, picture: nothing } : this.renderGhost();
        const look = (id: string): string => (this.plain ? "" : id === ghost.leaving ? "leaving" : id === selected ? "selected" : "");
        const toolsName = msg("Tools");
        const groupName = { basics: msg("Basics"), light: msg("Light and sound"), sensors: msg("Sensors"), movement: msg("Movement") };
        const fold = this.folded ? msg("Show the parts with their names") : msg("Show the parts in one row");
        const wireIcon = html`<svg class="picture" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7 Q 12 24 20 7" fill="none" stroke="#d62a20" stroke-width="3" stroke-linecap="round"/><circle cx="4" cy="7" r="2.4" fill="#555"/><circle cx="20" cy="7" r="2.4" fill="#555"/></svg>`;
        return html`
            <div class="editor ${this.side && !this.folded && !this.fixed ? "side" : ""} ${this.fixed ? "fixed" : ""}" @keydown=${this.onKey}>
                <div class="bar ${this.folded ? "folded" : ""}" role="toolbar" aria-label=${msg("Breadboard tools")} @keydown=${this.onBarKey}>
                    <div class="groups">
                        <div class="group" role="group" aria-label=${toolsName}>
                            <span class="heading" aria-hidden="true">${toolsName}</span>
                            <div class="tiles">
                                ${this.renderTool("select", msg("Select"), html`<span class="icon" aria-hidden="true">arrow_selector_tool</span>`)}
                                ${this.renderTool("wire", msg("Wire"), wireIcon)}
                            </div>
                        </div>
                        ${this.groups.map(
                            (group) => html`
                                <div class="group" role="group" aria-label=${groupName[group.name]}>
                                    <span class="heading" aria-hidden="true">${groupName[group.name]}</span>
                                    <div class="tiles">${group.parts.map((description) => this.renderTool(description.type, t(description.label), this.renderPartIcon(description)))}</div>
                                </div>
                            `
                        )}
                    </div>
                    <button class="tool plain fold" id="bb_fold" tabindex="-1" aria-expanded=${this.folded ? "false" : "true"} title=${fold} aria-label=${fold} @click=${() => this.setFolded(!this.folded)}>
                        <span class="icon" aria-hidden="true">${this.folded ? "expand_more" : "expand_less"}</span>
                    </button>
                </div>
                <!-- Two rows that are always there and always as high: nothing moves when a text or a
                     selection comes or goes, so a hole stays where the finger is. -->
                <div id="bb_status" class="status" role="status">${this.status}</div>
                <div class="selection">${selection}</div>
                <div class="scroller" style="--zoom: ${this.zoom}">
                    <svg id="shield" class="tool-${this.editing.tool !== "select" ? "place" : "select"} ${this.drag ? "dragging" : ""}"
                        viewBox="0 0 ${SHIELD.width} ${SHIELD.height}" tabindex="0" role="application"
                        aria-label=${msg("The expansion shield with the breadboard. Arrow keys move over the holes, Enter chooses a hole.")}
                        aria-describedby="bb_status"
                        @pointerdown=${this.onPointerDown} @pointermove=${this.onPointerMove} @pointerleave=${() => (this.hover = null)}
                        @click=${this.onClick} @keydown=${this.onShieldKey}>
                        <g aria-hidden="true">
                            ${this.renderShield()}
                            ${circuit.parts.map((part) => this.renderPart(part, look(part.id)))}
                            ${circuit.wires.map((wire) => this.renderWire(wire, look(wire.id)))}
                            ${ghost.picture}
                            ${this.plain ? nothing : this.renderMarks()}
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
        /* The tray: the two tools and the parts as tiles, under the name of their group. It
           stands above the shield or, in a wide pane, left of it (fitTray). Folded, it is one row
           of pictures that scrolls. */
        .bar {
            position: relative;
            display: block;
            box-sizing: border-box;
            max-height: 55%;
            overflow-y: auto;
            padding: 6px var(--dwengo-space-s, 8px) 8px;
            border-bottom: 1px solid var(--dwengo-border, #d7ddd1);
        }
        .groups {
            display: flex;
            flex-wrap: wrap;
            gap: 6px 16px;
        }
        .group {
            display: flex;
            flex-direction: column;
            gap: 3px;
            min-width: 0;
        }
        .heading {
            color: var(--dwengo-text-secondary, #56614b);
            /* In px, as the tiles: the tray is laid out in px (TRAY) and keeps its size when the page's text grows. */
            font-size: 11px;
            font-weight: 600;
            line-height: 16px;
            letter-spacing: 0.05em;
            text-transform: uppercase;
        }
        .tiles {
            display: flex;
            flex-wrap: wrap;
            gap: 4px;
        }
        .tool.tile {
            flex-direction: column;
            justify-content: center;
            gap: 3px;
            width: 74px;
            height: 64px;
            min-width: 0;
            padding: 4px 1px;
            border-color: var(--dwengo-border, #d7ddd1);
            border-radius: 10px;
            background: var(--dwengo-surface-alt, #f4f6f1);
            white-space: normal;
            transition: border-color 0.12s, background 0.12s, box-shadow 0.12s;
        }
        .tool.tile:hover {
            border-color: var(--dwengo-primary, #4e7d24);
            background: var(--dwengo-surface, #fff);
            box-shadow: 0 1px 4px rgb(0 0 0 / 0.14);
        }
        .tool.tile[aria-pressed="true"] {
            border-color: var(--dwengo-primary, #4e7d24);
            background: var(--dwengo-success-bg, #e3f1d6);
        }
        .tile .picture,
        .tile .icon {
            flex: none;
            width: 30px;
            height: 30px;
        }
        .tile .icon {
            font-size: 26px;
            line-height: 30px;
            text-align: center;
        }
        .tile .word {
            max-width: 100%;
            max-height: 2.2em;
            overflow: hidden;
            font-size: 11px;
            line-height: 1.1;
            letter-spacing: -0.01em;
            text-align: center;
            overflow-wrap: anywhere;
            hyphens: auto;
        }
        .tool.fold {
            position: absolute;
            top: 4px;
            right: 6px;
            width: 28px;
            min-width: 0;
            height: 24px;
            border-color: transparent;
        }
        /* Left of the shield: the tray is a column of its own, the rest stands next to it. */
        .editor.side {
            display: grid;
            grid-template-columns: ${TRAY.sideWidth}px minmax(0, 1fr);
            grid-template-rows: auto auto minmax(0, 1fr) auto;
        }
        .side > * {
            grid-column: 2;
        }
        .side > .bar {
            grid-column: 1;
            grid-row: 1 / -1;
            max-height: none;
            border-bottom: 0;
            border-right: 1px solid var(--dwengo-border, #d7ddd1);
        }
        .side .groups {
            flex-direction: column;
            flex-wrap: nowrap;
            gap: 8px;
        }
        .side > .list {
            left: ${TRAY.sideWidth}px;
        }
        .bar.folded {
            display: flex;
            align-items: center;
            gap: 4px;
            padding: 6px var(--dwengo-space-s, 8px);
        }
        .folded .groups {
            flex: 1 1 0;
            min-width: 0;
            flex-wrap: nowrap;
            gap: 4px 10px;
            overflow-x: auto;
            padding: 3px;
            margin: -3px;
        }
        .folded .group {
            flex: none;
        }
        .folded .tool.fold {
            position: static;
            flex: none;
            width: 36px;
            height: 36px;
            border-color: var(--dwengo-border-strong, #b6beae);
        }
        .folded .heading {
            display: none;
        }
        .folded .tiles {
            flex-wrap: nowrap;
        }
        .folded .tool.tile {
            flex: none;
            width: 40px;
            height: 36px;
            border-radius: var(--dwengo-radius-m, 8px);
        }
        .folded .tile .picture,
        .folded .tile .icon {
            width: 24px;
            height: 24px;
            font-size: 22px;
            line-height: 24px;
        }
        .folded .tile .word {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip-path: inset(50%);
            white-space: nowrap;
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
        /* A fixed circuit (A15.6) has no tools: what would change it is not shown. */
        .fixed .bar,
        .fixed #bb_remove,
        .fixed #bb_turn,
        .fixed #bb_bend,
        .fixed #bb_clear,
        .fixed #bb_undo,
        .fixed #bb_redo,
        .fixed .selection .colors,
        .fixed .selection .routes,
        .fixed .selection .field:has(select) {
            display: none;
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
        .glyph {
            flex: none;
            width: 18px;
            height: 18px;
        }
        .routes {
            display: inline-flex;
        }
        .route:first-child {
            border-radius: var(--dwengo-radius-m, 8px) 0 0 var(--dwengo-radius-m, 8px);
        }
        .route:last-child {
            margin-left: -1px;
            border-radius: 0 var(--dwengo-radius-m, 8px) var(--dwengo-radius-m, 8px) 0;
        }
        .route[aria-checked="true"],
        .action[aria-pressed="true"] {
            position: relative;
            border-color: var(--dwengo-primary, #4e7d24);
            background: var(--dwengo-success-bg, #e3f1d6);
            font-weight: 600;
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
            stroke-linejoin: round;
        }
        /* Where something would land, and what is on its way there. */
        .ghost {
            opacity: 0.6;
            pointer-events: none;
        }
        .ghost.bad {
            opacity: 0.4;
            filter: grayscale(1);
        }
        .leaving {
            opacity: 0.3;
        }
        .handle {
            fill: #fff;
            stroke: #111;
            stroke-width: 0.07;
        }
        .handle.flat {
            cursor: ns-resize;
        }
        .handle.upright {
            cursor: ew-resize;
        }
        .handle.taken {
            fill: #ffb300;
        }
        #shield.tool-select .part.selected,
        #shield.tool-select .wire.selected .core {
            cursor: move;
        }
        #shield.dragging,
        #shield.dragging .item {
            cursor: grabbing;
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
            .tool.tile {
                height: 64px;
            }
            .tool.fold {
                min-width: 0;
                height: 24px;
            }
            .folded .tool.fold,
            .folded .tool.tile {
                width: var(--dwengo-touch-target, 44px);
                height: var(--dwengo-touch-target, 44px);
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
