/**
 * The IDE's work area (REFACTORING_PLAN.md A8.4): the editor and the simulator side by side,
 * with a handle to drag (mouse, touch or keyboard) between them. On narrow screens the two
 * panes are shown one at a time, with tabs to switch.
 *
 * The panes stay in the light DOM (slots "blocks" and "simulator"), so the IDE's own code
 * still finds them by id. The IDE reacts to the events below; sizes of the panes themselves
 * are best followed with a ResizeObserver.
 *
 * Events (bubbling): split-drag-start, split-drag-end, active-pane-changed.
 */
import { LitElement, css, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import "./split_handle";

export type IdePane = "blocks" | "simulator";

const SPLIT_STORAGE_KEY = "dwengo_ide_split";

@customElement("dwengo-ide-layout")
export class IdeLayout extends LitElement {
    /** Whether the simulator pane is shown at all. */
    @property({ type: Boolean, reflect: true, attribute: "simulator-open" })
    simulatorOpen = false;

    /** Share of the width that goes to the editor, when both panes are shown. */
    @property({ type: Number })
    split = IdeLayout.storedSplit();

    /** Smallest share either pane can be dragged to. */
    @property({ type: Number, attribute: "min-fraction" })
    minFraction = 0.25;

    /** Below this width (px) the panes are shown one at a time. */
    @property({ type: Number, attribute: "narrow-width" })
    narrowWidth = 900;

    /** The pane that is shown on narrow screens. */
    @property({ reflect: true, attribute: "active-pane" })
    activePane: IdePane = "blocks";

    @property({ attribute: "blocks-label" })
    blocksLabel = "Blocks";

    @property({ attribute: "simulator-label" })
    simulatorLabel = "Simulator";

    @property({ attribute: "handle-label" })
    handleLabel = "Resize the editor and the simulator";

    @state()
    narrow = false;

    private resizeObserver = new ResizeObserver((entries) => {
        const width = entries[0]?.contentRect.width ?? 0;
        this.narrow = width > 0 && width < this.narrowWidth;
        this.toggleAttribute("narrow", this.narrow);
    });

    private static storedSplit(): number {
        const stored = Number(window.localStorage?.getItem(SPLIT_STORAGE_KEY));
        return stored > 0 && stored < 1 ? stored : 0.5;
    }

    connectedCallback(): void {
        super.connectedCallback();
        this.resizeObserver.observe(this);
    }

    disconnectedCallback(): void {
        this.resizeObserver.disconnect();
        super.disconnectedCallback();
    }

    /** Shows a pane: on narrow screens as the active tab, elsewhere by opening the simulator. */
    showPane(pane: IdePane): void {
        if (pane === "simulator") {
            this.simulatorOpen = true;
        }
        this.setActivePane(pane);
    }

    private setActivePane(pane: IdePane): void {
        if (this.activePane === pane) {
            return;
        }
        this.activePane = pane;
        this.dispatchEvent(new CustomEvent("active-pane-changed", { detail: { pane }, bubbles: true }));
    }

    private onDrag(dragging: boolean): void {
        this.toggleAttribute("dragging", dragging);
        this.dispatchEvent(new CustomEvent(dragging ? "split-drag-start" : "split-drag-end", { bubbles: true }));
    }

    private onSplitChange(event: CustomEvent<{ value: number }>): void {
        this.split = event.detail.value;
        window.localStorage?.setItem(SPLIT_STORAGE_KEY, String(this.split));
    }

    private onTabKey(event: KeyboardEvent): void {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            const next: IdePane = this.activePane === "blocks" ? "simulator" : "blocks";
            this.setActivePane(next);
            this.renderRoot.querySelector<HTMLElement>(`#tab-${next}`)?.focus();
        }
    }

    private tab(pane: IdePane, label: string) {
        const selected = this.activePane === pane;
        return html`<button
            id="tab-${pane}"
            role="tab"
            aria-selected=${selected ? "true" : "false"}
            aria-controls="pane-${pane}"
            tabindex=${selected ? "0" : "-1"}
            @click=${() => this.setActivePane(pane)}
            @keydown=${this.onTabKey}
        >${label}</button>`;
    }

    render() {
        const sideBySide = this.simulatorOpen && !this.narrow;
        const columns = sideBySide
            ? `minmax(0, ${this.split}fr) var(--dwengo-split-handle, 8px) minmax(0, ${1 - this.split}fr)`
            : "minmax(0, 1fr) 0 0";
        const showTabs = this.narrow && this.simulatorOpen;
        return html`
            <div class="tabs" role="tablist" ?hidden=${!showTabs}>
                ${this.tab("blocks", this.blocksLabel)} ${this.tab("simulator", this.simulatorLabel)}
            </div>
            <div class="panes" style="grid-template-columns: ${columns}">
                <div
                    id="pane-blocks"
                    class="pane blocks"
                    role=${showTabs ? "tabpanel" : "region"}
                    ?inert=${showTabs && this.activePane !== "blocks"}
                >
                    <slot name="blocks"></slot>
                </div>
                <dwengo-split-handle
                    class="handle"
                    orientation="vertical"
                    label=${this.handleLabel}
                    .value=${this.split}
                    .min=${this.minFraction}
                    .max=${1 - this.minFraction}
                    ?hidden=${!sideBySide}
                    @split-input=${(event: CustomEvent<{ value: number }>) => (this.split = event.detail.value)}
                    @split-change=${this.onSplitChange}
                    @split-drag-start=${() => this.onDrag(true)}
                    @split-drag-end=${() => this.onDrag(false)}
                ></dwengo-split-handle>
                <div
                    id="pane-simulator"
                    class="pane simulator"
                    role=${showTabs ? "tabpanel" : "region"}
                    ?inert=${!this.simulatorOpen || (showTabs && this.activePane !== "simulator")}
                >
                    <slot name="simulator"></slot>
                </div>
            </div>
            <slot></slot>
        `;
    }

    static styles = css`
        :host {
            display: flex;
            flex-direction: column;
            position: relative;
            overflow: hidden;
            min-height: 0;
        }
        :host([dragging]) {
            cursor: col-resize;
            user-select: none;
        }
        [hidden] {
            display: none !important;
        }
        .tabs {
            display: flex;
            flex: 0 0 auto;
            gap: var(--dwengo-space-xs, 4px);
            padding: var(--dwengo-space-xs, 4px) var(--dwengo-space-s, 8px) 0;
            background: var(--dwengo-surface-alt, #f4f6f1);
            border-bottom: 1px solid var(--dwengo-border, #d6dbd0);
        }
        .tabs button {
            flex: 1 1 0;
            min-height: var(--dwengo-touch-target, 44px);
            border: none;
            border-bottom: 3px solid transparent;
            background: none;
            font: inherit;
            font-weight: 500;
            color: var(--dwengo-text-secondary, #555);
            cursor: pointer;
        }
        .tabs button[aria-selected="true"] {
            color: var(--dwengo-primary, #4e7d24);
            border-bottom-color: var(--dwengo-primary, #4e7d24);
        }
        .tabs button:focus-visible {
            outline: 2px solid var(--dwengo-primary, #4e7d24);
            outline-offset: -2px;
        }
        .panes {
            flex: 1 1 auto;
            min-height: 0;
            display: grid;
            grid-template-rows: minmax(0, 1fr);
        }
        .pane {
            position: relative;
            min-width: 0;
            min-height: 0;
            overflow: hidden;
            display: flex;
            flex-direction: column;
        }
        .pane ::slotted(*) {
            flex: 1 1 auto;
            min-height: 0;
        }
        /* Hidden panes keep their size, so the simulator can go on drawing. Opacity, not
           visibility: the IDE sets visibility on elements inside the panes. */
        :host(:not([simulator-open])) .simulator {
            opacity: 0;
            pointer-events: none;
        }
        :host([narrow]) .pane {
            grid-area: 1 / 1;
            z-index: 1;
        }
        :host([narrow][simulator-open][active-pane="blocks"]) .simulator,
        :host([narrow][simulator-open][active-pane="simulator"]) .blocks {
            z-index: 0;
            opacity: 0;
            pointer-events: none;
        }
    `;
}

declare global {
    interface HTMLElementTagNameMap {
        "dwengo-ide-layout": IdeLayout;
    }
}
