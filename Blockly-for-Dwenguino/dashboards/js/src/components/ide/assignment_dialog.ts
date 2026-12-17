/**
 * "Assignment: hand in…" (REFACTORING_PLAN.md A15.10): what the teacher asks, until when, and the
 * button that hands in. Handing in stores a copy for the teacher; the pupil can go on and hand in
 * again. The IDE opens the dialog with window.DwengoUI.showAssignment, saves and asks the server;
 * this file only shows and hands over.
 */
import "@vaadin/button";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { localized, msg, str } from "@lit/localize";
import { showDialog } from "../util/dialog";
import { deadlineText, moment, stateText } from "../assignments/assignment_text";
import { handInState, type AssignmentForPupil } from "../../../../../../shared/types/assignment";

export interface ShowAssignmentOptions {
    assignment: AssignmentForPupil;
    /** Saves the project and hands it in: when, and whether that was late. Rejects when it failed. */
    handIn(): Promise<{ handedInAt: string; late: boolean }>;
    /** The pupil saw the teacher's note (A15.12): called once, when the dialog shows an unread one. */
    read?(): void;
    /** The automatic checks of the project (A15.16), when it has any: how many, and what opens them. */
    checks?: { count: number; open(): void } | null;
}

declare global {
    interface HTMLElementTagNameMap {
        "dwengo-assignment-panel": AssignmentPanel;
    }
}

@localized()
@customElement("dwengo-assignment-panel")
export class AssignmentPanel extends LitElement {
    @property({ attribute: false }) checks: ShowAssignmentOptions["checks"] = null;
    @property({ attribute: false }) assignment: AssignmentForPupil = { uuid: "", name: "", description: "", deadline: null, handedInAt: null, late: false };
    @property({ attribute: false }) handIn: ShowAssignmentOptions["handIn"] = async () => ({ handedInAt: "", late: false });

    @state() private busy = false;
    @state() private note: "" | "done" | "failed" = "";

    private async send(): Promise<void> {
        this.busy = true;
        this.note = "";
        try {
            const result = await this.handIn();
            // The teacher's note was on the version before this one.
            const feedback = this.assignment.feedback ? { ...this.assignment.feedback, current: false } : null;
            this.assignment = { ...this.assignment, handedInAt: result.handedInAt, late: result.late, feedback };
            this.note = "done";
        } catch {
            this.note = "failed";
        } finally {
            this.busy = false;
        }
    }

    render() {
        const assignment = this.assignment;
        const state = handInState(assignment);
        const handed = !!assignment.handedInAt;
        const feedback = assignment.feedback ?? null;
        const deadline = deadlineText(assignment);
        return html`
            ${feedback
                ? html`<section id="assignment_feedback" class="feedback ${feedback.improve && feedback.current ? "improve" : ""}">
                      <h3>${msg("Feedback from your teacher")} <span class="when">${moment(feedback.givenAt)}</span></h3>
                      ${feedback.text ? html`<p class="text">${feedback.text}</p>` : nothing}
                      ${feedback.improve && feedback.current
                          ? html`<p class="ask"><span class="icon" aria-hidden="true">replay</span>${msg("Your teacher asks you to improve the project and hand in again.")}</p>`
                          : nothing}
                      ${feedback.current ? nothing : html`<p class="explain">${msg("You handed in again after this feedback.")}</p>`}
                  </section>`
                : nothing}
            ${assignment.description
                ? html`<h3>${msg("What to do")}</h3><p id="assignment_text" class="text">${assignment.description}</p>`
                : nothing}
            ${deadline ? html`<p id="assignment_deadline" class="line"><span class="icon" aria-hidden="true">event</span>${deadline}</p>` : nothing}
            <p id="assignment_state" class="line ${state}">
                <span class="icon" aria-hidden="true">${handed ? "task_alt" : "pending_actions"}</span>${handed || state === "overdue" ? stateText({ ...assignment, feedback: null }) : msg("Not handed in yet")}
            </p>
            <p class="explain">
                ${handed
                    ? msg("Your teacher has the project as it was then. What you changed since is not handed in: hand in again to replace it.")
                    : msg("Handing in gives your teacher a copy of the project as it is now, with its earlier versions (see “Versions…” in the project menu). You can go on working and hand in again.")}
            </p>
            ${this.checks ? html`
                <p id="assignment_checks" class="line"><span class="icon" aria-hidden="true">checklist</span><span>${this.checks.count === 1
                    ? msg("This assignment has 1 automatic check.")
                    : msg(str`This assignment has ${this.checks.count} automatic checks.`)}
                    <vaadin-button id="assignment_check" theme="tertiary small" @click=${() => this.checks?.open()}>${msg("Check my work")}</vaadin-button></span></p>` : nothing}
            <vaadin-button id="assignment_hand_in" theme="primary" ?disabled=${this.busy} @click=${this.send}>
                ${handed ? msg("Hand in again") : msg("Hand in")}
            </vaadin-button>
            <p id="assignment_status" class="status ${this.note}" role="status">
                ${this.note === "done" ? msg("Handed in. Your teacher has it now.")
                    : this.note === "failed" ? msg("Handing in did not work: the project could not be saved or sent. Check your connection and try again.")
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
        h3 {
            margin: 0 0 0.25rem;
            font-size: 1rem;
        }
        p {
            margin: 0 0 0.75rem;
        }
        .text {
            max-height: 40vh;
            overflow: auto;
            white-space: pre-wrap;
            overflow-wrap: anywhere;
        }
        .line {
            display: flex;
            gap: 0.5rem;
            align-items: flex-start;
        }
        .feedback {
            margin: 0 0 1rem;
            padding: 0.75rem 1rem 0.25rem;
            border: 1px solid var(--dwengo-border, #d7ddd1);
            border-inline-start: 4px solid var(--dwengo-primary, #4e7d24);
            border-radius: 4px;
            background: var(--dwengo-green-light, #eef6e6);
        }
        .feedback.improve {
            border-inline-start-color: #b38600;
            background: #fff8e1;
        }
        .feedback .when {
            margin-inline-start: 0.5rem;
            color: var(--dwengo-text-secondary, #56614b);
            font-size: 0.875rem;
            font-weight: 400;
        }
        .ask {
            display: flex;
            gap: 0.5rem;
            font-weight: 700;
        }
        .line.overdue,
        .line.handedInLate {
            font-weight: 700;
        }
        .explain,
        .status {
            color: var(--dwengo-text-secondary, #56614b);
        }
        .status {
            min-height: 1.5em;
            margin: 0.75rem 0 0;
        }
        .status.failed {
            color: var(--dwengo-error, #a3261a);
        }
        .icon {
            flex: none;
            font-family: "Material Symbols Outlined";
            font-size: 1.25rem;
            line-height: 1;
        }
    `;
}

export function showAssignment(options: ShowAssignmentOptions): void {
    // The checks open in a dialog of their own: this one closes first.
    const checks = options.checks ? { count: options.checks.count, open: () => { dialog.close(); options.checks?.open(); } } : null;
    const dialog = showDialog({
        id: "assignment-dialog",
        title: options.assignment.name,
        width: "34rem",
        buttons: [{ label: msg("Close"), value: "close", theme: "tertiary" }],
        body: html`<dwengo-assignment-panel .assignment=${options.assignment} .handIn=${options.handIn} .checks=${checks}></dwengo-assignment-panel>`,
    });
    if (options.assignment.feedback && !options.assignment.feedback.read) {
        options.read?.();
    }
}
