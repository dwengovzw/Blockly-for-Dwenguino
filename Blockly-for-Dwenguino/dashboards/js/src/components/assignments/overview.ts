/**
 * The overview of an assignment for its teacher (REFACTORING_PLAN.md A15.11), in the "Insights"
 * tab of a class: every pupil with where they stand, and what was handed in to open. Of work in
 * progress the teacher sees only that it was started and when it was last saved.
 */
import { LitElement, css, html, nothing, CSSResultGroup, PropertyValueMap } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { localized, msg, str } from "@lit/localize";
import { connect } from "pwa-helpers";
import "@vaadin/button";
import { store } from "../../state/store";
import { AssignmentGroupInfo, getAssignmentOverview, setOverview } from "../../state/features/assignment_group_slice";
import { getLocale } from "../../localization/localization";
import { moment } from "./assignment_text";
import { pupilState, type AssignmentOverview, type PupilInOverview, type PupilState } from "../../../../../../shared/types/assignment";

@localized()
@customElement("dwengo-assignment-overview")
class AssignmentOverviewPage extends connect(store)(LitElement) {
    /** The assignments of the class. */
    @property({ type: Object }) assignments: AssignmentGroupInfo[] = [];

    /** The uuid of the assignment that is shown; from ?assignment= in the address, else the first. */
    @state() private chosen = new URLSearchParams(window.location.search).get("assignment") ?? "";
    @state() private overview: AssignmentOverview | null = null;

    stateChanged(state: any): void {
        this.overview = state.assignments?.overview ?? null;
    }

    protected willUpdate(changed: PropertyValueMap<this>): void {
        if (changed.has("assignments") && this.assignments.length > 0 && !this.assignments.some((a) => a.uuid === this.chosen)) {
            this.chosen = this.assignments[0].uuid ?? "";
        }
        if ((changed.has("assignments") || changed.has("chosen" as keyof this)) && this.chosen && this.assignments.some((a) => a.uuid === this.chosen)
            && this.overview?.uuid !== this.chosen) {
            this.load();
        }
    }

    private load(): void {
        if (this.chosen) {
            store.dispatch(getAssignmentOverview(this.chosen));
        }
    }

    private choose(uuid: string): void {
        this.chosen = uuid;
        store.dispatch(setOverview(null));
        // The address names the assignment, so a reload and a link show the same one.
        const url = new URL(window.location.href);
        url.searchParams.set("assignment", uuid);
        window.history.replaceState(null, "", url);
    }

    private stateLabel(state: PupilState): string {
        switch (state) {
            case "handedIn": return msg("Handed in");
            case "handedInLate": return msg("Handed in late");
            case "started": return msg("Started");
            default: return msg("Not started");
        }
    }

    /** Where the teacher's note stands (A15.12); what asks for the teacher is marked. */
    private feedbackLabel(pupil: PupilInOverview) {
        const feedback = pupil.feedback;
        if (!pupil.handIn) {
            return "–";
        }
        if (!feedback) {
            return html`<span class="todo">${msg("None yet")}</span>`;
        }
        if (!feedback.current) {
            return html`<span class="todo">${msg("Handed in again since")}</span>`;
        }
        const read = feedback.read ? msg("read") : msg("not read yet");
        return feedback.improve ? html`${msg("Asked to improve")}<br><span class="aside">${read}</span>` : html`${msg("Given")}<br><span class="aside">${read}</span>`;
    }

    private renderRow(pupil: PupilInOverview) {
        const state = pupilState(pupil);
        const name = `${pupil.firstname} ${pupil.lastname}`.trim();
        return html`
            <tr data-state=${state} data-uuid=${pupil.uuid}>
                <th scope="row">${name}${pupil.left ? html` <span class="aside">(${msg("left the class")})</span>` : nothing}</th>
                <td><span class="state ${state}">${this.stateLabel(state)}</span></td>
                <td>${moment(pupil.savedAt) || "–"}</td>
                <td>${moment(pupil.handedInAt) || "–"}${pupil.changedSince
                    ? html`<br><span class="aside">${msg("changed since; not handed in again")}</span>` : nothing}</td>
                <td class="feedback_cell">${this.feedbackLabel(pupil)}</td>
                <td>${pupil.handIn
                    ? html`<a class="open" target="_blank" rel="noopener"
                          href="${globalSettings.hostname}/assignment/handedin/${encodeURIComponent(pupil.handIn)}?lang=${getLocale()}">${msg("Open")}<span class="sr-only"> ${msg(str`the work of ${name}`)}</span></a>`
                    : nothing}</td>
            </tr>`;
    }

    protected render() {
        if (this.assignments.length === 0) {
            return html`<p id="overview_empty">${msg("This class has no assignments yet. Make one under 'Assignments'.")}</p>`;
        }
        const overview = this.overview?.uuid === this.chosen ? this.overview : null;
        const pupils = overview?.pupils ?? [];
        // Handed in, and no note on that version yet.
        const waiting = pupils.filter((pupil) => pupil.handIn && !pupil.feedback?.current).length;
        const count = (...states: PupilState[]) => pupils.filter((pupil) => states.includes(pupilState(pupil))).length;
        return html`
            <div class="head">
                <label>
                    <span>${msg("Assignment")}</span>
                    <select id="overview_assignment" @change=${(e: Event) => this.choose((e.target as HTMLSelectElement).value)}>
                        ${this.assignments.map((a) => html`<option value=${a.uuid ?? ""} ?selected=${a.uuid === this.chosen}>${a.name}</option>`)}
                    </select>
                </label>
                <vaadin-button id="overview_refresh" @click=${this.load}>${msg("Refresh")}</vaadin-button>
            </div>
            ${overview ? html`
                <p id="overview_summary" role="status">
                    ${msg(str`${count("handedIn", "handedInLate")} of ${pupils.length} handed in`)}${count("handedInLate") > 0 ? html`, ${msg(str`${count("handedInLate")} late`)}` : nothing}.
                    ${msg(str`${count("started")} started, ${count("notStarted")} not started.`)}
                    ${overview.deadline ? msg(str`Deadline: ${moment(overview.deadline)}.`) : nothing}
                    ${waiting > 0 ? html`<strong id="overview_waiting">${msg(str`${waiting} waiting for your feedback.`)}</strong>` : nothing}
                </p>
                <div class="scroll">
                    <table id="overview_table">
                        <thead>
                            <tr>
                                <th scope="col">${msg("Pupil")}</th>
                                <th scope="col">${msg("State")}</th>
                                <th scope="col">${msg("Last saved")}</th>
                                <th scope="col">${msg("Handed in")}</th>
                                <th scope="col">${msg("Feedback")}</th>
                                <th scope="col">${msg("Work")}</th>
                            </tr>
                        </thead>
                        <tbody>${pupils.map((pupil) => this.renderRow(pupil))}</tbody>
                    </table>
                </div>
                <p class="aside">${msg("You open what a pupil handed in, in a new tab. Work that is not handed in stays with the pupil.")}
                    ${msg("You write feedback there, in the project menu.")}</p>
            ` : html`<p>${msg("One moment…")}</p>`}
        `;
    }

    static styles?: CSSResultGroup = css`
        :host {
            display: block;
        }
        .head {
            display: flex;
            flex-wrap: wrap;
            gap: 1rem;
            align-items: flex-end;
            margin: 1rem 0;
        }
        label {
            display: flex;
            flex-direction: column;
            gap: 0.25rem;
            font-size: 0.875rem;
            font-weight: 500;
        }
        select {
            min-width: 14rem;
            max-width: 100%;
            min-height: 2.25rem;
            padding: 0 0.5rem;
            border: 1px solid #8a8a8a;
            border-radius: 4px;
            background: #fff;
            font: inherit;
        }
        .scroll {
            overflow-x: auto;
        }
        table {
            width: 100%;
            border-collapse: collapse;
        }
        th,
        td {
            padding: 0.5rem 0.75rem;
            border-bottom: 1px solid var(--dwengo-border, #d7ddd1);
            text-align: start;
            vertical-align: top;
        }
        thead th {
            font-size: 0.875rem;
            color: var(--dwengo-text-secondary, #56614b);
        }
        tbody th {
            font-weight: 500;
        }
        .state {
            display: inline-block;
            padding: 1px 0.5rem;
            border-radius: 999px;
            background: #eceee9;
            white-space: nowrap;
        }
        .state.handedIn {
            background: var(--dwengo-green-light, #eef6e6);
            color: #2f5412;
        }
        .state.handedInLate {
            background: #fff3cd;
            color: #5c4300;
        }
        .todo {
            font-weight: 700;
        }
        .aside {
            color: var(--dwengo-text-secondary, #56614b);
            font-size: 0.875rem;
            font-weight: 400;
        }
        .open {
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
    `;
}

export default AssignmentOverviewPage;
