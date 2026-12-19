/**
 * The automatic checks of a project in the editor (REFACTORING_PLAN.md A15.16).
 *
 * - Whoever works in a copy (a pupil, a visitor of a share link) gets "Check my work": the
 *   checks as sentences, each with whether it holds and, where it does not, what was seen.
 * - The maker of the project writes them here: a sentence is picked and its blanks are filled
 *   in. "Try" runs them on the project as it is, so a teacher tries them on the own solution.
 *
 * The IDE opens the dialog with window.DwengoUI.showChecks, runs the program and keeps the
 * checks; this file only shows and asks.
 */
import "@vaadin/button";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { localized, msg, str } from "@lit/localize";
import { showDialog } from "../util/dialog";
import {
    CHECK_BUTTONS, CHECK_KINDS, CHECK_LIMITS, GRIPPER_OBJECTS, MAX_CHECKS, RUN_KINDS, validChecks,
    type CheckButton, type CheckKind, type CheckResult, type GripperObject, type ProjectCheck,
} from "../../../../../../shared/types/project_checks";
import { buttonLabel, checkSentence, gripperObjectLabel, pinLabel, seenSentence } from "./check_text";

export interface ShowChecksOptions {
    checks: ProjectCheck[];
    /** The checks came with a copy: they are run, not changed. */
    given: boolean;
    /** What a check can name: the board's pins, the blocks of the toolbox, the parts of the scenario. */
    pins: string[];
    blocks: { type: string; label: string }[];
    parts: { name: string; label: string }[];
    /** The project shows the gripper: its task can be checked. */
    gripper?: boolean;
    /** Runs the checks on the project as it is now. */
    run(checks: ProjectCheck[]): Promise<CheckResult[]>;
    /** Keeps the checks with the project. */
    change(checks: ProjectCheck[]): void;
}

declare global {
    interface HTMLElementTagNameMap {
        "dwengo-checks-panel": ChecksPanel;
    }
}

function kindLabel(kind: CheckKind): string {
    switch (kind) {
        case "blinks": return msg("A pin or LED blinks");
        case "on": return msg("A pin or LED is on at a moment");
        case "off": return msg("A pin or LED is off at a moment");
        case "lcd": return msg("The LCD shows a text");
        case "sound": return msg("The buzzer sounds");
        case "servo": return msg("A servo goes to an angle");
        case "block": return msg("The program uses a block");
        case "gripper": return msg("The gripper puts an object on the target");
        default: return msg("The breadboard holds a part");
    }
}

@localized()
@customElement("dwengo-checks-panel")
export class ChecksPanel extends LitElement {
    @property({ attribute: false }) options: ShowChecksOptions | null = null;

    @state() private checks: ProjectCheck[] = [];
    @state() private results: Map<string, CheckResult> | null = null;
    @state() private busy = false;
    @state() private failed = false;
    /** The check that is being written; null while the form is closed. */
    @state() private draft: ProjectCheck | null = null;

    protected willUpdate(changed: Map<PropertyKey, unknown>): void {
        if (changed.has("options") && this.options) {
            this.checks = this.options.checks;
        }
    }

    protected firstUpdated(): void {
        // Whoever opens "Check my work" wants the answer, not a button to ask for it.
        if (this.options?.given && this.checks.length > 0) {
            this.run();
        }
    }

    private async run(): Promise<void> {
        if (!this.options || this.checks.length === 0) {
            return;
        }
        this.busy = true;
        this.failed = false;
        try {
            // Let the page show "Checking…" first: a run keeps the browser busy for a moment.
            await new Promise((resolve) => setTimeout(resolve, 30));
            const results = await this.options.run(this.checks);
            this.results = new Map(results.map((result) => [result.id, result]));
        } catch (error) {
            console.error("The checks could not be run", error);
            this.failed = true;
        } finally {
            this.busy = false;
        }
    }

    private keep(checks: ProjectCheck[]): void {
        this.checks = checks;
        this.results = null;
        this.options?.change(checks);
    }

    private startDraft(kind: CheckKind): void {
        const options = this.options!;
        const id = Array.from({ length: 50 }, (_, n) => `c${n + 1}`).find((candidate) => !this.checks.some((check) => check.id === candidate)) ?? `c${Date.now() % 100000}`;
        const pin = options.pins.includes("LED13") ? "LED13" : options.pins[0] ?? "";
        switch (kind) {
            case "blinks": this.draft = { id, kind, pin, seconds: 1 }; break;
            case "on":
            case "off": this.draft = { id, kind, pin, seconds: 1 }; break;
            case "lcd": this.draft = { id, kind, text: "" }; break;
            case "servo": this.draft = { id, kind, servo: 1, angle: 90 }; break;
            case "block": this.draft = { id, kind, block: options.blocks[0]?.type ?? "", label: options.blocks[0]?.label ?? "" }; break;
            case "part": this.draft = { id, kind, part: options.parts[0]?.name ?? "", label: options.parts[0]?.label ?? "" }; break;
            case "gripper": this.draft = { id, kind, object: "cube" }; break;
            default: this.draft = { id, kind };
        }
    }

    private addDraft(): void {
        if (this.draft && validChecks({ items: [this.draft] })) {
            this.keep([...this.checks, this.draft]);
            this.draft = null;
        }
    }

    private renderResult(check: ProjectCheck) {
        const result = this.results?.get(check.id);
        if (!result) {
            return html`<span class="icon none" aria-hidden="true">radio_button_unchecked</span><span class="text">${checkSentence(check)}</span>`;
        }
        return html`
            <span class="icon ${result.passed ? "passed" : "not"}" aria-hidden="true">${result.passed ? "check_circle" : "pending"}</span>
            <span class="text"><strong>${result.passed ? msg("Done:") : msg("Not yet:")}</strong> ${checkSentence(check)}${result.seen
                ? html`<span class="seen">${seenSentence(result.seen)}</span>` : nothing}</span>`;
    }

    /** The blanks of the sentence that is being written. */
    private renderDraft(draft: ProjectCheck) {
        const options = this.options!;
        const set = (change: Partial<ProjectCheck>) => { this.draft = { ...draft, ...change }; };
        const numberField = (id: string, label: string, value: number, range: { min: number; max: number }, step: string, key: "seconds" | "angle") => html`
            <label>${label}
                <input id=${id} type="number" min=${range.min} max=${range.max} step=${step} .value=${String(value)}
                    @input=${(event: Event) => set({ [key]: Number((event.target as HTMLInputElement).value) })}>
            </label>`;
        const pinField = html`
            <label>${msg("Pin or LED")}
                <select id="check_pin" @change=${(event: Event) => set({ pin: (event.target as HTMLSelectElement).value })}>
                    ${options.pins.map((pin) => html`<option value=${pin} ?selected=${pin === draft.pin}>${pinLabel(pin)}</option>`)}
                </select>
            </label>`;
        const fields = (() => {
            switch (draft.kind) {
                case "blinks": return html`${pinField}${numberField("check_seconds", msg("Seconds for one on and off"), draft.seconds ?? 1, CHECK_LIMITS.period, "0.1", "seconds")}`;
                case "on":
                case "off": return html`${pinField}${numberField("check_seconds", msg("Seconds after the start"), draft.seconds ?? 1, CHECK_LIMITS.after, "0.1", "seconds")}`;
                case "lcd": return html`
                    <label>${msg("Text on the LCD")}
                        <input id="check_text" type="text" maxlength=${CHECK_LIMITS.text} .value=${draft.text ?? ""}
                            @input=${(event: Event) => set({ text: (event.target as HTMLInputElement).value })}>
                    </label>`;
                case "servo": return html`
                    <label>${msg("Servo")}
                        <select id="check_servo" @change=${(event: Event) => set({ servo: Number((event.target as HTMLSelectElement).value) as 1 | 2 })}>
                            <option value="1" ?selected=${draft.servo === 1}>1</option><option value="2" ?selected=${draft.servo === 2}>2</option>
                        </select>
                    </label>
                    ${numberField("check_angle", msg("Angle in degrees"), draft.angle ?? 90, CHECK_LIMITS.angle, "1", "angle")}`;
                case "block": return html`
                    <label>${msg("Block")}
                        <select id="check_block" @change=${(event: Event) => { const type = (event.target as HTMLSelectElement).value; set({ block: type, label: options.blocks.find((block) => block.type === type)?.label.slice(0, CHECK_LIMITS.label) ?? "" }); }}>
                            ${options.blocks.map((block) => html`<option value=${block.type} ?selected=${block.type === draft.block}>${block.label}</option>`)}
                        </select>
                    </label>`;
                case "part": return html`
                    <label>${msg("Part")}
                        <select id="check_part" @change=${(event: Event) => { const name = (event.target as HTMLSelectElement).value; set({ part: name, label: options.parts.find((part) => part.name === name)?.label.slice(0, CHECK_LIMITS.label) ?? "" }); }}>
                            ${options.parts.map((part) => html`<option value=${part.name} ?selected=${part.name === draft.part}>${part.label}</option>`)}
                        </select>
                    </label>`;
                case "gripper": return html`
                    <label>${msg("Object")}
                        <select id="check_object" @change=${(event: Event) => set({ object: (event.target as HTMLSelectElement).value as GripperObject })}>
                            ${GRIPPER_OBJECTS.map((object) => html`<option value=${object} ?selected=${object === draft.object}>${gripperObjectLabel(object)}</option>`)}
                        </select>
                    </label>
                    <label class="tick"><input id="check_whole" type="checkbox" .checked=${draft.whole === true}
                        @change=${(event: Event) => { const { whole: _old, ...rest } = draft; this.draft = (event.target as HTMLInputElement).checked ? { ...rest, whole: true } : rest; }}>${msg("It has to stay whole")}</label>`;
                default: return nothing;
            }
        })();
        const button = RUN_KINDS.includes(draft.kind) ? html`
            <label>${msg("While a button is held")}
                <select id="check_button" @change=${(event: Event) => { const value = (event.target as HTMLSelectElement).value; const { button: _old, ...rest } = draft; this.draft = value ? { ...rest, button: value as CheckButton } : rest; }}>
                    <option value="">${msg("no button")}</option>
                    ${CHECK_BUTTONS.map((name) => html`<option value=${name} ?selected=${draft.button === name}>${buttonLabel(name)}</option>`)}
                </select>
            </label>` : nothing;
        const valid = validChecks({ items: [draft] }) !== null;
        return html`
            <div id="check_form" class="form">
                <div class="fields">${fields}${button}</div>
                <p id="check_preview" class="preview">${valid ? checkSentence(draft) : msg("Fill in the blanks.")}</p>
                <div class="row">
                    <vaadin-button id="check_add" theme="primary" ?disabled=${!valid} @click=${this.addDraft}>${msg("Add this check")}</vaadin-button>
                    <vaadin-button id="check_cancel" theme="tertiary" @click=${() => { this.draft = null; }}>${msg("Cancel")}</vaadin-button>
                </div>
            </div>`;
    }

    protected render() {
        const options = this.options;
        if (!options) {
            return nothing;
        }
        const passed = this.results ? this.checks.filter((check) => this.results!.get(check.id)?.passed).length : 0;
        const kinds = CHECK_KINDS.filter((kind) => (kind !== "block" || options.blocks.length > 0) && (kind !== "part" || options.parts.length > 0)
            && (kind !== "gripper" || options.gripper === true));
        return html`
            <p class="aside" id="checks_about">${options.given
                ? msg("The maker of this project wrote down what your program should do. The simulator runs your program on a board of its own and looks. It does not say whether everything is right: only whether these things happen.")
                : msg("Write down what the program should do. The checks go along with every copy of this project: the copy a pupil gets from an assignment or from a share link. There they are run, not changed. Try them here on your own solution.")}</p>
            ${this.checks.length === 0
                ? html`<p id="checks_none">${msg("There are no checks yet.")}</p>`
                : html`<ul id="checks_list">${this.checks.map((check) => html`
                      <li data-id=${check.id} data-passed=${this.results?.get(check.id) ? String(this.results.get(check.id)!.passed) : nothing}>
                          ${this.renderResult(check)}
                          ${options.given ? nothing : html`<vaadin-button class="remove" theme="tertiary small" @click=${() => this.keep(this.checks.filter((other) => other.id !== check.id))}>${msg("Remove")}<span class="sr-only">: ${checkSentence(check)}</span></vaadin-button>`}
                      </li>`)}</ul>`}
            <p id="checks_status" role="status">${this.busy
                ? msg("Checking…")
                : this.failed
                    ? msg("The checks could not be run. Try again.")
                    : this.results
                        ? (passed === this.checks.length ? msg(str`All ${this.checks.length} done.`) : msg(str`${passed} of ${this.checks.length} done.`))
                        : ""}</p>
            ${this.checks.length > 0 ? html`
                <vaadin-button id="checks_run" theme=${options.given ? "primary" : ""} ?disabled=${this.busy} @click=${this.run}>${options.given
                    ? (this.results ? msg("Check again") : msg("Check my work"))
                    : msg("Try the checks on this project")}</vaadin-button>` : nothing}
            ${options.given ? nothing : this.draft ? this.renderDraft(this.draft) : this.checks.length >= MAX_CHECKS
                ? html`<p class="aside">${msg(str`A project has at most ${MAX_CHECKS} checks.`)}</p>`
                : html`
                    <label class="add">${msg("Add a check")}
                        <select id="check_kind" @change=${(event: Event) => { const select = event.target as HTMLSelectElement; if (select.value) { this.startDraft(select.value as CheckKind); select.value = ""; } }}>
                            <option value="">${msg("Choose what to check…")}</option>
                            ${kinds.map((kind) => html`<option value=${kind}>${kindLabel(kind)}</option>`)}
                        </select>
                    </label>`}`;
    }

    static styles = css`
        :host {
            display: block;
        }
        p {
            margin: 0 0 0.75rem;
        }
        .aside {
            color: #555;
            font-size: 0.875rem;
        }
        ul {
            list-style: none;
            margin: 0 0 0.75rem;
            padding: 0;
        }
        li {
            display: flex;
            gap: 0.5rem;
            align-items: flex-start;
            padding: 0.5rem 0;
            border-bottom: 1px solid #ddd;
        }
        .text {
            flex: 1;
            min-width: 0;
        }
        .seen {
            display: block;
            color: #555;
        }
        .icon {
            font-family: "Material Symbols Outlined";
            font-weight: normal;
            font-style: normal;
            font-size: 1.375rem;
            line-height: 1.2;
            letter-spacing: normal;
            text-transform: none;
            white-space: nowrap;
            direction: ltr;
            -webkit-font-feature-settings: "liga";
            font-feature-settings: "liga";
            -webkit-font-smoothing: antialiased;
        }
        .icon.passed {
            color: #2e6b12;
        }
        .icon.not {
            color: #8a5a00;
        }
        .icon.none {
            color: #777;
        }
        label {
            display: flex;
            flex-direction: column;
            gap: 0.25rem;
            font-size: 0.875rem;
            font-weight: 500;
        }
        label.tick {
            flex-direction: row;
            align-items: center;
            align-self: flex-end;
            min-height: 2.25rem;
        }
        label.tick input {
            min-height: 0;
            width: 1.125rem;
            height: 1.125rem;
        }
        label.add {
            margin-top: 1rem;
            max-width: 22rem;
        }
        select,
        input {
            min-height: 2.25rem;
            padding: 0 0.5rem;
            border: 1px solid #8a8a8a;
            border-radius: 4px;
            background: #fff;
            font: inherit;
            max-width: 100%;
            box-sizing: border-box;
        }
        .form {
            margin-top: 1rem;
            padding: 0.75rem;
            border: 1px solid #ccc;
            border-radius: 6px;
        }
        .fields {
            display: flex;
            flex-wrap: wrap;
            gap: 0.75rem;
            margin-bottom: 0.75rem;
        }
        .preview {
            font-weight: 500;
        }
        .row {
            display: flex;
            gap: 0.5rem;
        }
        #checks_status {
            min-height: 1.5em;
            font-weight: 500;
        }
        .sr-only {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip-path: inset(50%);
            white-space: nowrap;
        }
        li,
        .remove {
            position: relative;
        }
    `;
}

/** Opens the dialog with the checks of the project. */
export function showChecks(options: ShowChecksOptions) {
    const panel = document.createElement("dwengo-checks-panel");
    panel.options = options;
    return showDialog({
        id: "checks_dialog",
        title: options.given ? msg("Check my work") : msg("Checks of this project"),
        width: "38rem",
        body: panel,
        buttons: [{ label: msg("Close"), value: "close", theme: "tertiary" }],
    });
}
