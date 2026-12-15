/**
 * <dwengo-sim-controls>: the controls of the simulator (REFACTORING_PLAN.md A12.5): the buttons
 * that can be used in this state of the run, the speed, the state in words, the scenario, and
 * under them what the user should read about the run (an error, notes).
 *
 * The simulator (DwenguinoIDE/js/src/simulation/simulation_controls_controller.js) sets the
 * properties and does the work. The element only fires "sim-action" with {action}, "sim-speed"
 * with {speed}, and (from its picker) "scenario-choose" with {name}.
 */
import { LitElement, css, html } from "lit";
import { customElement, property } from "lit/decorators.js";
import { repeat } from "lit/directives/repeat.js";
import { localized, msg } from "@lit/localize";
import { BUTTONS, focusAfter, type RunState, type ScenarioChoice, type SimAction, type SpeedChoice } from "./sim_controls_model";
import "./scenario_picker";

declare global {
    interface HTMLElementTagNameMap {
        "dwengo-sim-controls": SimControls;
    }
}

const STATES: RunState[] = ["stopped", "running", "paused"];

/** The icon of each button (Material Symbols). */
const ICONS: Record<SimAction, string> = { start: "play_arrow", pause: "pause", stop: "stop", step: "skip_next" };

// @localized() under @customElement: see project_bar.ts.
@customElement("dwengo-sim-controls")
@localized()
export class SimControls extends LitElement {
    @property({ attribute: "run-state" }) runState: RunState = "stopped";
    @property({ attribute: false }) speeds: SpeedChoice[] = [];
    @property() speed = "";
    @property({ attribute: false }) scenarios: ScenarioChoice[] = [];
    /** The name of the scenario that is chosen. */
    @property() scenario = "";
    /** What went wrong in the program; "" for nothing. A screen reader reads it when it appears. */
    @property() error = "";
    /** What the user should know about the run and is no error, one line each. */
    @property({ attribute: false }) notes: string[] = [];

    /** The button that had the keyboard focus before the state changed. */
    private focusedBefore: SimAction | null = null;

    private label(action: SimAction): string {
        switch (action) {
            case "start":
                return msg("Start", { id: "simulator.start" });
            case "pause":
                return msg("Pause", { id: "simulator.pause" });
            case "stop":
                return msg("Stop", { id: "simulator.stop" });
            case "step":
                return msg("Step", { id: "simulator.step" });
        }
    }

    private stateText(state: RunState = this.runState): string {
        switch (state) {
            case "running":
                return msg("Running");
            case "paused":
                return msg("Paused");
            case "stopped":
                return msg("Stopped");
        }
    }

    private act(action: SimAction, event: MouseEvent): void {
        // The second click of a double click lands on the button that took this one's place
        // (Stop where Start was): it is not meant for that button.
        if (event.detail > 1) {
            return;
        }
        this.dispatchEvent(new CustomEvent<{ action: SimAction }>("sim-action", { detail: { action }, bubbles: true, composed: true }));
    }

    private onSpeed(event: Event): void {
        const speed = (event.target as HTMLSelectElement).value;
        this.dispatchEvent(new CustomEvent<{ speed: string }>("sim-speed", { detail: { speed }, bubbles: true, composed: true }));
    }

    protected willUpdate(changed: Map<string, unknown>): void {
        if (changed.has("runState")) {
            const focused = this.renderRoot.querySelector<HTMLElement>("button.btn:focus");
            this.focusedBefore = (focused?.dataset.action as SimAction | undefined) ?? null;
        }
    }

    protected updated(changed: Map<string, unknown>): void {
        // The buttons changed: the keyboard focus stays in the bar, on a button that fits.
        if (changed.has("runState") && this.focusedBefore) {
            const next = focusAfter(this.focusedBefore, this.runState);
            this.renderRoot.querySelector<HTMLElement>(`#sim_${next}`)?.focus();
            this.focusedBefore = null;
        }
    }

    render() {
        return html`
            <div class="bar">
                <div class="buttons">
                    <div class="set" role="group" aria-label=${msg("Simulation")}>
                        ${repeat(
                            BUTTONS[this.runState],
                            (action) => action,
                            (action) => html`
                                <button id=${"sim_" + action} class="btn ${action}" data-action=${action} @click=${(event: MouseEvent) => this.act(action, event)}>
                                    <span class="icon" aria-hidden="true">${ICONS[action]}</span>${this.label(action)}
                                </button>
                            `
                        )}
                    </div>
                    <!-- The buttons of the other states, not shown: they keep the room of the widest
                         set, so that nothing in the bar moves when the state changes. -->
                    ${STATES.filter((state) => state !== this.runState).map(
                        (state) => html`
                            <div class="set sizer" aria-hidden="true">
                                ${BUTTONS[state].map((action) => html`<span class="btn"><span class="icon">${ICONS[action]}</span>${this.label(action)}</span>`)}
                            </div>
                        `
                    )}
                </div>
                <select id="sim_speed" title=${msg("Speed", { id: "simulator.speed" })} aria-label=${msg("Speed", { id: "simulator.speed" })} @change=${this.onSpeed}>
                    ${this.speeds.map((choice) => html`<option value=${choice.value} ?selected=${choice.value === this.speed}>${choice.label}</option>`)}
                </select>
                <!-- The words of the other states keep the room of the longest, as the buttons do. -->
                <span id="sim_state" class="state ${this.runState}" role="status" title=${this.stateText()}
                    ><span class="dot" aria-hidden="true"></span
                    ><span class="state-words"
                        ><span class="state-word">${this.stateText()}</span>${STATES.filter((state) => state !== this.runState).map(
                            (state) => html`<span class="sizer" aria-hidden="true">${this.stateText(state)}</span>`
                        )}</span
                    ></span
                >
                <dwengo-scenario-picker class="picker" .scenarios=${this.scenarios} .value=${this.scenario}></dwengo-scenario-picker>
            </div>
            <div id="sim_message" class="strip error" role="alert" ?hidden=${!this.error}>${this.error}</div>
            <div id="sim_notes" class="strip notes" role="status" ?hidden=${this.notes.length === 0}>
                ${this.notes.length === 1 ? this.notes[0] : html`<ul>${this.notes.map((note) => html`<li>${note}</li>`)}</ul>`}
            </div>
        `;
    }

    static styles = css`
        :host {
            display: block;
            flex: none;
            position: relative;
            container-type: inline-size;
            background: var(--dwengo-surface, #fff);
            border-bottom: 1px solid var(--dwengo-border, #d7ddd1);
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
        .bar {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: var(--dwengo-space-s, 8px);
            padding: var(--dwengo-space-s, 8px) var(--dwengo-space-m, 12px);
        }
        /* The sets of buttons lie on top of each other: the group is as wide as the widest. */
        .buttons {
            display: inline-grid;
        }
        .set {
            grid-area: 1 / 1;
            display: inline-flex;
            gap: 6px;
        }
        .sizer {
            visibility: hidden;
            pointer-events: none;
        }
        .btn {
            display: inline-flex;
            align-items: center;
            gap: 2px;
            box-sizing: border-box;
            height: 40px;
            padding: 0 var(--dwengo-space-m, 12px) 0 var(--dwengo-space-s, 8px);
            border: 1px solid var(--dwengo-border-strong, #b6beae);
            border-radius: 20px;
            background: var(--dwengo-surface, #fff);
            color: inherit;
            font: inherit;
            font-weight: 500;
            white-space: nowrap;
        }
        button.btn {
            cursor: pointer;
        }
        button.btn:hover {
            background: var(--dwengo-surface-alt, #f4f6f1);
        }
        button.btn:focus-visible,
        select:focus-visible {
            outline: none;
            box-shadow: var(--dwengo-focus-ring, 0 0 0 3px rgb(135 197 68 / 0.6));
        }
        button.start {
            border-color: var(--dwengo-primary, #4e7d24);
            background: var(--dwengo-primary, #4e7d24);
            color: var(--dwengo-on-primary, #fff);
        }
        button.start:hover {
            background: var(--dwengo-primary-hover, #44701f);
        }
        button.stop {
            border-color: var(--dwengo-error, #c62828);
            color: var(--dwengo-error-text, #7a1a1a);
        }
        button.stop:hover {
            background: var(--dwengo-error-bg, #fbe7e7);
        }
        select {
            box-sizing: border-box;
            height: 36px;
            width: 7rem;
            padding: 0 var(--dwengo-space-xs, 4px) 0 var(--dwengo-space-s, 8px);
            border: 1px solid var(--dwengo-border-strong, #b6beae);
            border-radius: var(--dwengo-radius-m, 8px);
            background: var(--dwengo-surface, #fff);
            color: inherit;
            font: inherit;
            text-overflow: ellipsis;
        }
        .state {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            color: var(--dwengo-text-secondary, #56614b);
            white-space: nowrap;
        }
        .dot {
            flex: none;
            width: 10px;
            height: 10px;
            border-radius: 50%;
            background: var(--dwengo-text-disabled, #9aa391);
        }
        .state.running {
            color: var(--dwengo-success-text, #2f5214);
        }
        .state.running .dot {
            background: var(--dwengo-primary, #4e7d24);
            box-shadow: 0 0 0 3px var(--dwengo-success-bg, #e3f1d6);
        }
        .state.paused .dot {
            background: #c58a00;
        }
        .state-words {
            display: inline-grid;
        }
        .state-words > * {
            grid-area: 1 / 1;
        }
        /* In a narrow bar the word is for a screen reader only: the buttons and the dot show the
           state, and the bar needs a row less. */
        @container (max-width: 640px) {
            .state-words {
                position: absolute;
                width: 1px;
                height: 1px;
                overflow: hidden;
                clip-path: inset(50%);
                white-space: nowrap;
            }
        }
        /* The picker takes the room that is left, to the right. With less room than most names
           need it goes to a next row; only a long name is cut off. */
        .picker {
            flex: 1 1 11rem;
            min-width: 0;
            justify-content: flex-end;
        }
        .strip {
            padding: var(--dwengo-space-s, 8px) var(--dwengo-space-m, 12px);
            border-top: 1px solid var(--dwengo-border, #d7ddd1);
            line-height: 1.35;
        }
        .strip.error {
            background: var(--dwengo-error-bg, #fbe7e7);
            color: var(--dwengo-error-text, #7a1a1a);
        }
        .strip.notes {
            background: var(--dwengo-warning-bg, #fff4d6);
            color: var(--dwengo-warning-text, #6b4e00);
        }
        .strip ul {
            margin: 0;
            padding-left: 1.2em;
        }
        .strip li + li {
            margin-top: var(--dwengo-space-xs, 4px);
        }
        @media (pointer: coarse) {
            .btn,
            select {
                height: var(--dwengo-touch-target, 44px);
            }
        }
    `;
}
