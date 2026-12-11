/**
 * The bar between two panes that can be dragged (mouse, touch or pen) or moved with the keyboard
 * to share the space between them (REFACTORING_PLAN.md A8.4, reused by the code view in A9.4).
 * The handle itself is the separator. Its value is the share of the first pane, measured against
 * the handle's parent element.
 *
 * - orientation "vertical": the bar stands between two columns; drag left/right, ←/→ keys.
 * - orientation "horizontal": the bar lies between two rows; drag up/down, ↑/↓ keys.
 *
 * Events (not bubbling): split-input (while dragging and on each key, detail.value),
 * split-change (when the student lets go or after a key, detail.value: the value to keep),
 * split-drag-start, split-drag-end.
 */
import { LitElement, css } from "lit";
import { customElement, property } from "lit/decorators.js";

export type SplitOrientation = "vertical" | "horizontal";

const KEY_STEP = 0.05;

@customElement("dwengo-split-handle")
export class SplitHandle extends LitElement {
    @property({ reflect: true })
    orientation: SplitOrientation = "vertical";

    /** Share of the first pane, between min and max. */
    @property({ type: Number })
    value = 0.5;

    @property({ type: Number })
    min = 0.25;

    @property({ type: Number })
    max = 0.75;

    @property()
    label = "";

    @property({ type: Boolean, reflect: true })
    dragging = false;

    constructor() {
        super();
        this.addEventListener("pointerdown", this.onPointerDown);
        this.addEventListener("pointermove", this.onPointerMove);
        this.addEventListener("pointerup", this.onPointerUp);
        this.addEventListener("pointercancel", this.onPointerUp);
        this.addEventListener("keydown", this.onKeyDown);
    }

    connectedCallback(): void {
        super.connectedCallback();
        this.setAttribute("role", "separator");
        this.tabIndex = 0;
    }

    updated(): void {
        // The separator's orientation is the bar's: a bar between columns stands upright.
        this.setAttribute("aria-orientation", this.orientation);
        this.setAttribute("aria-label", this.label);
        this.setAttribute("aria-valuemin", String(Math.round(this.min * 100)));
        this.setAttribute("aria-valuemax", String(Math.round(this.max * 100)));
        this.setAttribute("aria-valuenow", String(Math.round(this.value * 100)));
    }

    private clamp(value: number): number {
        return Math.min(this.max, Math.max(this.min, value));
    }

    private emit(type: string, value?: number): void {
        this.dispatchEvent(new CustomEvent(type, { detail: value === undefined ? undefined : { value } }));
    }

    private move(value: number): void {
        this.value = this.clamp(value);
        this.emit("split-input", this.value);
    }

    private onPointerDown = (event: PointerEvent): void => {
        if (event.button !== 0) {
            return;
        }
        event.preventDefault();
        this.setPointerCapture(event.pointerId);
        this.dragging = true;
        this.emit("split-drag-start");
    };

    private onPointerMove = (event: PointerEvent): void => {
        const box = this.parentElement?.getBoundingClientRect();
        if (!this.dragging || !box) {
            return;
        }
        this.move(this.orientation === "vertical"
            ? (event.clientX - box.left) / box.width
            : (event.clientY - box.top) / box.height);
    };

    private onPointerUp = (event: PointerEvent): void => {
        if (!this.dragging) {
            return;
        }
        this.releasePointerCapture(event.pointerId);
        this.dragging = false;
        this.emit("split-change", this.value);
        this.emit("split-drag-end");
    };

    private onKeyDown = (event: KeyboardEvent): void => {
        const [less, more] = this.orientation === "vertical" ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
        const moves: Record<string, number> = {
            [less]: this.value - KEY_STEP,
            [more]: this.value + KEY_STEP,
            Home: this.min,
            End: this.max,
        };
        if (!(event.key in moves)) {
            return;
        }
        event.preventDefault();
        this.move(moves[event.key]);
        this.emit("split-change", this.value);
    };

    static styles = css`
        :host {
            position: relative;
            display: block;
            touch-action: none;
            background: var(--dwengo-border, #d6dbd0);
            transition: background-color 0.15s;
        }
        :host([hidden]) {
            display: none;
        }
        :host([orientation="vertical"]) {
            cursor: col-resize;
        }
        :host([orientation="horizontal"]) {
            cursor: row-resize;
        }
        /* A wider area to grab than the visible bar, for fingers. */
        :host::before {
            content: "";
            position: absolute;
            inset: 0 -10px;
        }
        :host([orientation="horizontal"])::before {
            inset: -10px 0;
        }
        /* The grip in the middle of the bar. */
        :host::after {
            content: "";
            position: absolute;
            top: 50%;
            left: 50%;
            width: 2px;
            height: 32px;
            transform: translate(-50%, -50%);
            border-left: 2px dotted var(--dwengo-text-secondary, #555);
        }
        :host([orientation="horizontal"])::after {
            width: 32px;
            height: 2px;
            border-left: none;
            border-top: 2px dotted var(--dwengo-text-secondary, #555);
        }
        :host(:hover),
        :host([dragging]) {
            background: var(--dwengo-green, #87c544);
        }
        :host(:focus-visible) {
            outline: 2px solid var(--dwengo-primary, #4e7d24);
            outline-offset: 0;
            background: var(--dwengo-green, #87c544);
        }
    `;
}

declare global {
    interface HTMLElementTagNameMap {
        "dwengo-split-handle": SplitHandle;
    }
}
