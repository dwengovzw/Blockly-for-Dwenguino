/**
 * "Feedback…" (REFACTORING_PLAN.md A15.12): the teacher's note on what a pupil handed in, written
 * in the editor next to the work. One note per pupil and assignment; the pupil reads it with the
 * assignment and answers by handing in again. The IDE opens the dialog with
 * window.DwengoUI.giveFeedback and asks the server; this file only shows and hands over.
 */
import "@vaadin/button";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { localized, msg, str } from "@lit/localize";
import { showDialog } from "../util/dialog";
import { moment } from "../assignments/assignment_text";
import { FEEDBACK_MAX_LENGTH, type FeedbackShown } from "../../../../../../shared/types/assignment";

export interface GiveFeedbackOptions {
    /** The pupil's name, for the dialog's title. */
    student: string;
    /** The note as it is now; null: none yet. */
    feedback: FeedbackShown | null;
    /** Keeps the note at the server: the note after it (null when it was taken away). Rejects when it failed. */
    save(text: string, improve: boolean): Promise<FeedbackShown | null>;
}

declare global {
    interface HTMLElementTagNameMap {
        "dwengo-feedback-panel": FeedbackPanel;
    }
}

@localized()
@customElement("dwengo-feedback-panel")
export class FeedbackPanel extends LitElement {
    @property({ attribute: false }) feedback: FeedbackShown | null = null;
    @property({ attribute: false }) save: GiveFeedbackOptions["save"] = async () => null;

    @state() private text = "";
    @state() private improve = false;
    @state() private busy = false;
    @state() private note: "" | "saved" | "removed" | "failed" = "";

    protected willUpdate(changed: Map<PropertyKey, unknown>): void {
        if (changed.has("feedback")) {
            this.text = this.feedback?.text ?? "";
            this.improve = this.feedback?.improve === true;
        }
    }

    private async send(): Promise<void> {
        this.busy = true;
        this.note = "";
        try {
            this.feedback = await this.save(this.text, this.improve);
            this.note = this.feedback ? "saved" : "removed";
        } catch {
            this.note = "failed";
        } finally {
            this.busy = false;
        }
    }

    /** Where the note stands: read or not, and whether the pupil handed in again since. */
    private standing(): string {
        const feedback = this.feedback;
        if (!feedback) {
            return msg("No feedback given yet.");
        }
        if (!feedback.current) {
            return msg(str`You wrote this on ${moment(feedback.givenAt)}. The pupil handed in again since: this is the new version.`);
        }
        return feedback.read
            ? msg(str`Given on ${moment(feedback.givenAt)}. The pupil has read it.`)
            : msg(str`Given on ${moment(feedback.givenAt)}. The pupil has not read it yet.`);
    }

    render() {
        const changed = this.text.trim() !== (this.feedback?.text ?? "") || this.improve !== (this.feedback?.improve === true);
        return html`
            <label for="feedback_text">${msg("Your note for the pupil")}</label>
            <textarea id="feedback_text" rows="7" maxlength=${FEEDBACK_MAX_LENGTH} .value=${this.text}
                @input=${(e: Event) => { this.text = (e.target as HTMLTextAreaElement).value; this.note = ""; }}></textarea>
            <label class="tick">
                <input id="feedback_improve" type="checkbox" .checked=${this.improve}
                    @change=${(e: Event) => { this.improve = (e.target as HTMLInputElement).checked; this.note = ""; }}>
                <span>${msg("Ask the pupil to improve the project and hand in again")}</span>
            </label>
            <p id="feedback_standing" class="aside">${this.standing()}</p>
            <p class="aside">${msg("The pupil sees the note with the assignment, in the list of assignments and in the editor. An empty note without the request takes the feedback away.")}</p>
            <vaadin-button id="feedback_save" theme="primary" ?disabled=${this.busy || !changed} @click=${this.send}>
                ${this.feedback ? msg("Save the changes") : msg("Give feedback")}
            </vaadin-button>
            <p id="feedback_status" class="status ${this.note}" role="status">
                ${this.note === "saved" ? msg("Saved. The pupil can read it now.")
                    : this.note === "removed" ? msg("The feedback is taken away.")
                    : this.note === "failed" ? msg("Saving did not work. The pupil may have handed in again: reload the page and look at the new version.")
                    : nothing}
            </p>
        `;
    }

    static styles = css`
        :host {
            display: block;
            color: var(--dwengo-text, #1e2b11);
            font-family: var(--dwengo-font, sans-serif);
        }
        label {
            display: block;
            margin-bottom: 0.25rem;
            font-weight: 500;
        }
        textarea {
            box-sizing: border-box;
            width: 100%;
            padding: 0.5rem;
            border: 1px solid #8a8a8a;
            border-radius: 4px;
            font: inherit;
            resize: vertical;
        }
        .tick {
            display: flex;
            gap: 0.5rem;
            align-items: flex-start;
            margin: 0.75rem 0;
            font-weight: 400;
        }
        .tick input {
            flex: none;
            width: 1.25rem;
            height: 1.25rem;
            margin: 0;
        }
        p {
            margin: 0 0 0.75rem;
        }
        .aside,
        .status {
            color: var(--dwengo-text-secondary, #56614b);
            font-size: 0.875rem;
        }
        .status {
            min-height: 1.5em;
            margin: 0.75rem 0 0;
        }
        .status.failed {
            color: var(--dwengo-error, #a3261a);
        }
    `;
}

export function giveFeedback(options: GiveFeedbackOptions): void {
    showDialog({
        id: "feedback-dialog",
        title: msg(str`Feedback for ${options.student}`),
        width: "34rem",
        buttons: [{ label: msg("Close"), value: "close", theme: "tertiary" }],
        body: html`<dwengo-feedback-panel .feedback=${options.feedback} .save=${options.save}></dwengo-feedback-panel>`,
    });
}
