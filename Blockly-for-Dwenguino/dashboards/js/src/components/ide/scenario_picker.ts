/**
 * <dwengo-scenario-picker>: the scenario of the simulator (REFACTORING_PLAN.md A12.5). A button
 * with the chosen scenario's icon and name opens a list with every scenario by name. A scenario
 * that does not fit the selected board is greyed out with the reason under its name; it can
 * still be reached, so that the reason can be read.
 *
 * The simulator (DwenguinoIDE/js/src/simulation/simulation_controls_controller.js) sets the
 * properties; the element only fires "scenario-choose" with {name}, also for a greyed-out one.
 */
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state, query } from "lit/decorators.js";
import { localized, msg } from "@lit/localize";
import { moveInList, type ScenarioChoice } from "./sim_controls_model";

declare global {
    interface HTMLElementTagNameMap {
        "dwengo-scenario-picker": ScenarioPicker;
    }
}

// @localized() under @customElement: see project_bar.ts.
@customElement("dwengo-scenario-picker")
@localized()
export class ScenarioPicker extends LitElement {
    @property({ attribute: false }) scenarios: ScenarioChoice[] = [];
    /** The name of the scenario that is chosen. */
    @property() value = "";

    @state() private open = false;

    @query("#sim_scenario_button") private button?: HTMLElement;
    @query("#sim_scenario_list") private list?: HTMLElement;

    connectedCallback(): void {
        super.connectedCallback();
        // In the capture phase: the workspace of the blocks keeps its pointer events to itself.
        document.addEventListener("pointerdown", this.onDocumentPointerDown, true);
    }

    disconnectedCallback(): void {
        document.removeEventListener("pointerdown", this.onDocumentPointerDown, true);
        super.disconnectedCallback();
    }

    private get chosen(): ScenarioChoice | undefined {
        return this.scenarios.find((scenario) => scenario.name === this.value);
    }

    // A menu button (WAI-ARIA APG) whose items are one choice out of several: menuitemradio.

    private async openList(focus: "chosen" | "last" = "chosen"): Promise<void> {
        this.open = true;
        await this.updateComplete;
        const items = this.items();
        const chosen = items.find((item) => item.getAttribute("aria-checked") === "true");
        (focus === "last" ? items[items.length - 1] : (chosen ?? items[0]))?.focus();
    }

    private closeList(returnFocus: boolean): void {
        this.open = false;
        if (returnFocus) {
            this.button?.focus();
        }
    }

    private items(): HTMLElement[] {
        return Array.from(this.list?.querySelectorAll<HTMLElement>("[role=menuitemradio]") ?? []);
    }

    private onButtonKey(event: KeyboardEvent): void {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            this.openList(event.key === "ArrowDown" ? "chosen" : "last");
        }
    }

    private onListKey(event: KeyboardEvent): void {
        const items = this.items();
        const focused = this.renderRoot.querySelector<HTMLElement>("[role=menuitemradio]:focus");
        const move = moveInList(event.key, focused ? items.indexOf(focused) : 0, items.length);
        if (move !== null) {
            event.preventDefault();
            items[move]?.focus();
        } else if (event.key === "Escape") {
            event.preventDefault();
            this.closeList(true);
        } else if (event.key === "Tab") {
            // The list closes and Tab goes on from the button, forwards or backwards: the focus
            // is on the button before the browser moves it.
            this.closeList(true);
        }
    }

    /** The focus left the picker another way (a click elsewhere with the keyboard's help, a screen reader): the list closes. */
    private onFocusOut = (event: FocusEvent): void => {
        const next = event.relatedTarget as Node | null;
        if (this.open && next && !this.renderRoot.contains(next)) {
            this.closeList(false);
        }
    };

    private onDocumentPointerDown = (event: PointerEvent): void => {
        if (this.open && !event.composedPath().some((node) => node === this.list || node === this.button)) {
            this.closeList(false);
        }
    };

    private choose(name: string): void {
        this.closeList(true);
        this.dispatchEvent(new CustomEvent<{ name: string }>("scenario-choose", { detail: { name }, bubbles: true, composed: true }));
    }

    render() {
        const chosen = this.chosen;
        return html`
            <button
                id="sim_scenario_button"
                class="button"
                aria-haspopup="menu"
                aria-expanded=${String(this.open)}
                aria-controls="sim_scenario_list"
                title=${msg("Scenario", { id: "simulator.scenario" }) + (chosen ? ": " + chosen.label : "")}
                @click=${() => (this.open ? this.closeList(false) : this.openList())}
                @keydown=${this.onButtonKey}
            >
                ${chosen ? html`<img src=${chosen.icon} alt="" />` : nothing}
                <span class="sr-only">${msg("Scenario", { id: "simulator.scenario" })}: </span>
                <span class="name">${chosen?.label ?? ""}</span>
                <span class="icon" aria-hidden="true">arrow_drop_down</span>
            </button>
            <div
                id="sim_scenario_list"
                class="list"
                role="menu"
                aria-label=${msg("Scenario", { id: "simulator.scenario" })}
                ?hidden=${!this.open}
                @keydown=${this.onListKey}
                @focusout=${this.onFocusOut}
            >
                ${this.scenarios.map(
                    (scenario) => html`
                        <button
                            id=${"sim_scenario_" + scenario.name}
                            role="menuitemradio"
                            tabindex="-1"
                            class=${scenario.reason ? "unfit" : ""}
                            aria-checked=${String(scenario.name === this.value)}
                            aria-disabled=${String(scenario.reason !== "")}
                            data-name=${scenario.name}
                            @click=${() => this.choose(scenario.name)}
                        >
                            <img src=${scenario.icon} alt="" />
                            <span class="text">
                                <span class="label">${scenario.label}</span>
                                ${scenario.reason ? html`<span class="reason">${scenario.reason}</span>` : nothing}
                            </span>
                            ${scenario.name === this.value ? html`<span class="icon check" aria-hidden="true">check</span>` : nothing}
                        </button>
                    `
                )}
            </div>
        `;
    }

    static styles = css`
        :host {
            position: relative;
            display: inline-flex;
            min-width: 0;
            color: var(--dwengo-text, #1e2b11);
            font-family: var(--dwengo-font, sans-serif);
            font-size: var(--dwengo-font-size-s, 0.875rem);
        }
        [hidden] {
            display: none !important;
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
        .sr-only {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip-path: inset(50%);
            white-space: nowrap;
        }
        img {
            flex: none;
            width: 28px;
            height: 28px;
            object-fit: contain;
        }
        .button {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            min-width: 0;
            max-width: min(100%, 16rem);
            height: 40px;
            padding: 0 var(--dwengo-space-xs, 4px) 0 6px;
            border: 1px solid var(--dwengo-border-strong, #b6beae);
            border-radius: var(--dwengo-radius-m, 8px);
            background: var(--dwengo-surface, #fff);
            color: inherit;
            font: inherit;
            font-weight: 500;
            cursor: pointer;
        }
        .button:hover {
            background: var(--dwengo-surface-alt, #f4f6f1);
        }
        .button:focus-visible {
            outline: none;
            box-shadow: var(--dwengo-focus-ring, 0 0 0 3px rgb(135 197 68 / 0.6));
        }
        .name {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        @media (pointer: coarse) {
            .button {
                height: var(--dwengo-touch-target, 44px);
            }
        }
        .list {
            position: absolute;
            top: calc(100% + 4px);
            right: 0;
            z-index: 30;
            width: max-content;
            min-width: min(100%, 15rem);
            max-width: min(22rem, calc(100vw - 24px));
            max-height: min(28rem, calc(100vh - 12rem));
            overflow-y: auto;
            padding: var(--dwengo-space-xs, 4px) 0;
            background: var(--dwengo-surface, #fff);
            border: 1px solid var(--dwengo-border, #d7ddd1);
            border-radius: var(--dwengo-radius-m, 8px);
            box-shadow: var(--dwengo-shadow-m, 0 4px 12px rgb(0 0 0 / 0.16));
        }
        [role="menuitemradio"] {
            display: flex;
            align-items: center;
            gap: var(--dwengo-space-m, 12px);
            width: 100%;
            min-height: var(--dwengo-touch-target, 44px);
            padding: var(--dwengo-space-xs, 4px) var(--dwengo-space-l, 16px);
            border: 0;
            background: none;
            color: inherit;
            font: inherit;
            text-align: left;
            cursor: pointer;
        }
        [role="menuitemradio"]:hover,
        [role="menuitemradio"]:focus {
            background: var(--dwengo-green-light, #eef6e6);
            outline: none;
        }
        [role="menuitemradio"]:focus-visible {
            box-shadow: inset 0 0 0 2px var(--dwengo-primary, #4e7d24);
        }
        [aria-checked="true"] .label {
            font-weight: 500;
        }
        .text {
            display: flex;
            flex-direction: column;
            min-width: 0;
        }
        .check {
            margin-left: auto;
            color: var(--dwengo-primary, #4e7d24);
        }
        /* Greyed out: the picture, and the name in the secondary text colour (readable: 6:1 on white). */
        .unfit {
            cursor: not-allowed;
        }
        .unfit img {
            opacity: 0.4;
            filter: grayscale(1);
        }
        .unfit .label {
            color: var(--dwengo-text-secondary, #56614b);
        }
        .reason {
            color: var(--dwengo-text-secondary, #56614b);
            font-size: var(--dwengo-font-size-xs, 0.75rem);
            line-height: 1.3;
            white-space: normal;
        }
    `;
}
