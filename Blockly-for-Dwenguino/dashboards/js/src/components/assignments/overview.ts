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
import { showDownloadAll } from "./download_all";
import { checksOf } from "./handin_frame";
import { checkSentence, seenSentence } from "../ide/check_text";
import type { CheckResult } from "../../../../../../shared/types/project_checks";
import { sheetMoment } from "./download_model";
import { pupilState, type AssignmentOverview, type PupilInOverview, type PupilState } from "../../../../../../shared/types/assignment";
import { isBoardKey, DEFAULT_BOARD } from "../../../../../../shared/types/boards";
import { t } from "../../localization/ide_text";
import { fromDocument, findItem, socketsOf, type Circuit } from "../../../../../DwenguinoIDE/js/src/scenario/breadboard/circuit";
import { circuitReport, type CircuitReport, type ReportProblem } from "../../../../../DwenguinoIDE/js/src/scenario/breadboard/circuit_report";
import { SOCKETS, socket } from "../../../../../DwenguinoIDE/js/src/scenario/breadboard/expansion_board";
import { partDescription } from "../../../../../DwenguinoIDE/js/src/scenario/breadboard/parts/index";

/** The circuit of a pupil's handed-in work with its report (A15.13). */
interface Checked {
    circuit: Circuit;
    report: CircuitReport | null;
}

@localized()
@customElement("dwengo-assignment-overview")
class AssignmentOverviewPage extends connect(store)(LitElement) {
    /** The assignments of the class. */
    @property({ type: Object }) assignments: AssignmentGroupInfo[] = [];

    /** The uuid of the assignment that is shown; from ?assignment= in the address, else the first. */
    @state() private chosen = new URLSearchParams(window.location.search).get("assignment") ?? "";
    @state() private overview: AssignmentOverview | null = null;

    /** The reports of the overview that is shown, by pupil: worked out once per overview. */
    private checked = new Map<string, Checked>();
    private checkedFor: AssignmentOverview | null = null;

    stateChanged(state: any): void {
        this.overview = state.assignments?.overview ?? null;
    }

    /** The report of the breadboard a pupil handed in; null when there is no breadboard in it. */
    private check(pupil: PupilInOverview): Checked | null {
        if (this.checkedFor !== this.overview) {
            this.checked.clear();
            this.checkedFor = this.overview;
        }
        if (!pupil.circuit) {
            return null;
        }
        let checked = this.checked.get(pupil.uuid);
        if (!checked) {
            const circuit = fromDocument(pupil.circuit.data, pupil.circuit.version);
            let report: CircuitReport | null = null;
            try {
                report = circuitReport(circuit, isBoardKey(pupil.circuit.board) ? pupil.circuit.board : DEFAULT_BOARD);
            } catch (error) {
                // One circuit that cannot be worked out does not take the overview away.
                console.error("The circuit report failed", error);
                report = { parts: circuit.parts.length, wires: circuit.wires.length, problems: [{ kind: "unsolved" }] };
            }
            checked = { circuit, report };
            this.checked.set(pupil.uuid, checked);
        }
        return checked.report ? checked : null;
    }

    /** "LED (red) at c5 – c6". */
    private partName(circuit: Circuit, id: string): string {
        const item = findItem(circuit, id);
        if (!item || !("part" in item)) {
            return msg("A part");
        }
        const description = partDescription(item.part.type);
        const short = (socketId: string) => { const found = socket(socketId); return !found ? socketId : found.group === "breadboard" ? found.id : found.label === "-" ? "−" : found.label || "·"; };
        const where = socketsOf(circuit, id).map(short).join(" – ");
        return msg(str`${description ? t(description.label) : item.part.type} at ${where}`);
    }

    private pinName(net: string): string {
        return SOCKETS.find((each) => each.net === net)?.label ?? net;
    }

    /** A problem of the report in words, for the teacher. */
    private problemText(circuit: Circuit, problem: ReportProblem): string {
        switch (problem.kind) {
            case "short":
                return problem.held
                    ? msg("Short circuit while a button is held: the button joins + and − with nothing between them.")
                    : msg("Short circuit: + and − are connected with nothing between them.");
            case "ledBreaks":
                return problem.pin
                    ? msg(str`${this.partName(circuit, problem.part)} has no resistor: it breaks when pin ${this.pinName(problem.pin)} is switched.`)
                    : msg(str`${this.partName(circuit, problem.part)} has no resistor: it is between + and − and breaks at once.`);
            case "pinOnSupply":
                return msg(str`Pin ${this.pinName(problem.pin)} is wired straight to ${problem.supply === "GND" ? "−" : "+"}: too much current flows when the program switches it the other way.`);
            case "pinVoltage":
                return msg(str`Pin ${this.pinName(problem.pin)} gets a higher voltage than this board works at. That can damage the pin.`);
            case "noSupply":
                return msg(str`${this.partName(circuit, problem.part)} has no supply: its + and − are not connected.`);
            default:
                return msg("The circuit could not be worked out.");
        }
    }

    private renderCircuit(pupil: PupilInOverview) {
        const checked = this.check(pupil);
        if (!checked?.report) {
            return "–";
        }
        const { report, circuit } = checked;
        const size = html`<span class="aside">${`${report.parts === 1 ? msg("1 part") : msg(str`${report.parts} parts`)}, ${report.wires === 1 ? msg("1 wire") : msg(str`${report.wires} wires`)}`}</span>`;
        if (report.problems.length === 0) {
            return html`${msg("No problems found")}<br>${size}`;
        }
        return html`
            <details class="circuit_problems">
                <summary>${report.problems.length === 1 ? msg("1 problem") : msg(str`${report.problems.length} problems`)}</summary>
                <ul>${report.problems.map((problem) => html`<li>${this.problemText(circuit, problem)}</li>`)}</ul>
            </details>
            ${size}`;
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

    private hasCircuits = false;

    /**
     * The results of the assignment's checks (A15.16) per handed-in work, with the moment of the
     * hand-in they are of: work that was handed in again since has no result. Null: could not be run.
     */
    @state() private checkResults = new Map<string, { of: string; results: CheckResult[] | null }>();
    /** Whose work is being checked; "" while none is. */
    @state() private checking = "";
    private checkRun = 0;

    disconnectedCallback(): void {
        super.disconnectedCallback();
        this.checkRun++; // a run that is going on stops
    }

    private resultsOf(pupil: PupilInOverview): CheckResult[] | null | undefined {
        const kept = pupil.handIn ? this.checkResults.get(pupil.handIn) : undefined;
        return kept && kept.of === String(pupil.handedInAt) ? kept.results : undefined;
    }

    /**
     * Runs the checks on every handed-in work, one after the other: the editor does it, in a
     * frame that is not shown, on the copy that was handed in and with the checks as the
     * starter project has them now. So the result does not rely on the pupil's browser.
     */
    private async runChecks(overview: AssignmentOverview): Promise<void> {
        const run = ++this.checkRun;
        const stopped = () => run !== this.checkRun || this.overview !== overview;
        for (const pupil of overview.pupils) {
            if (!pupil.handIn) {
                continue;
            }
            this.checking = `${pupil.firstname} ${pupil.lastname}`.trim();
            const results = await checksOf(pupil.handIn, stopped);
            if (stopped()) {
                break;
            }
            this.checkResults = new Map(this.checkResults).set(pupil.handIn, { of: String(pupil.handedInAt), results });
        }
        if (run === this.checkRun) {
            this.checking = "";
        }
    }

    private renderChecks(overview: AssignmentOverview, pupil: PupilInOverview) {
        const results = this.resultsOf(pupil);
        if (!pupil.handIn || results === undefined) {
            return "–";
        }
        if (results === null) {
            return msg("could not be run");
        }
        const by = new Map(results.map((result) => [result.id, result]));
        const passed = overview.checks.filter((check) => by.get(check.id)?.passed).length;
        return html`
            <details class="circuit_problems">
                <summary>${passed === overview.checks.length ? msg(str`All ${passed} done`) : msg(str`${passed} of ${overview.checks.length} done`)}</summary>
                <ul>${overview.checks.map((check) => {
                    const result = by.get(check.id);
                    return html`<li><strong>${result?.passed ? msg("Done:") : msg("Not yet:")}</strong> ${checkSentence(check)}${result?.seen ? html` <span class="aside">${seenSentence(result.seen)}</span>` : nothing}</li>`;
                })}</ul>
            </details>`;
    }

    /** Where the teacher's note stands, as text for the class list. */
    private feedbackText(pupil: PupilInOverview): string {
        const feedback = pupil.feedback;
        if (!pupil.handIn) {
            return "";
        }
        if (!feedback) {
            return msg("None yet");
        }
        if (!feedback.current) {
            return msg("Handed in again since");
        }
        return `${feedback.improve ? msg("Asked to improve") : msg("Given")}, ${feedback.read ? msg("read") : msg("not read yet")}`;
    }

    /** The download of all handed-in work, with the class list of this overview (A15.14). */
    private download(overview: AssignmentOverview) {
        const pupils = overview.pupils;
        showDownloadAll({
            uuid: overview.uuid,
            name: overview.name,
            pupils: pupils.flatMap((pupil) => (pupil.handIn ? [{ handIn: pupil.handIn, firstname: pupil.firstname, lastname: pupil.lastname, late: pupil.late }] : [])),
            list: (fileOf) => [
                [msg("Last name"), msg("First name"), msg("State"), msg("Last saved"), msg("Handed in"), msg("Late"), msg("Problems in the circuit"), msg("Checks done"), msg("Feedback"), msg("File")],
                ...pupils.map((pupil) => {
                    const report = this.check(pupil)?.report;
                    return [
                        pupil.lastname,
                        pupil.firstname,
                        this.stateLabel(pupilState(pupil)),
                        sheetMoment(pupil.savedAt),
                        sheetMoment(pupil.handedInAt),
                        pupil.late ? msg("yes") : "",
                        report ? String(report.problems.length) : "",
                        // The checks, when they were run here: "3/4" would be read as a date by a spreadsheet.
                        (() => { const results = this.resultsOf(pupil); return results ? msg(str`${results.filter((result) => result.passed).length} of ${overview.checks.length}`) : ""; })(),
                        this.feedbackText(pupil),
                        (pupil.handIn && fileOf.get(pupil.handIn)) || "",
                    ];
                }),
            ],
        });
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
                ${this.hasCircuits ? html`<td class="circuit_cell">${this.renderCircuit(pupil)}</td>` : nothing}
                ${this.overview && this.overview.checks.length > 0 ? html`<td class="checks_cell">${this.renderChecks(this.overview, pupil)}</td>` : nothing}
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
        // The Circuit column is there when someone handed in a breadboard (A15.13).
        const withProblems = pupils.filter((pupil) => (this.check(pupil)?.report?.problems.length ?? 0) > 0).length;
        const hasCircuits = this.hasCircuits = pupils.some((pupil) => this.check(pupil));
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
                ${overview && pupils.some((pupil) => pupil.handIn) ? html`<vaadin-button id="overview_download" @click=${() => this.download(overview)}>${msg("Download all…")}</vaadin-button>` : nothing}
                ${overview && overview.checks.length > 0 && pupils.some((pupil) => pupil.handIn) ? html`
                    <vaadin-button id="overview_checks" ?disabled=${this.checking !== ""} @click=${() => this.runChecks(overview)}>${msg("Run the checks")}</vaadin-button>
                    <span id="overview_checking" role="status">${this.checking ? msg(str`Checking the work of ${this.checking}…`) : ""}</span>` : nothing}
            </div>
            ${overview ? html`
                <p id="overview_summary" role="status">
                    ${msg(str`${count("handedIn", "handedInLate")} of ${pupils.length} handed in`)}${count("handedInLate") > 0 ? html`, ${msg(str`${count("handedInLate")} late`)}` : nothing}.
                    ${msg(str`${count("started")} started, ${count("notStarted")} not started.`)}
                    ${overview.deadline ? msg(str`Deadline: ${moment(overview.deadline)}.`) : nothing}
                    ${withProblems > 0 ? html`<span id="overview_circuits">${msg(str`${withProblems} with a problem in the circuit.`)}</span>` : nothing}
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
                                ${hasCircuits ? html`<th scope="col">${msg("Circuit")}</th>` : nothing}
                                ${overview.checks.length > 0 ? html`<th scope="col">${msg("Checks")}</th>` : nothing}
                                <th scope="col">${msg("Feedback")}</th>
                                <th scope="col">${msg("Work")}</th>
                            </tr>
                        </thead>
                        <tbody>${pupils.map((pupil) => this.renderRow(pupil))}</tbody>
                    </table>
                </div>
                ${overview.checks.length > 0 ? html`<p class="aside" id="overview_checks_note">${msg(str`The starter project of this assignment has ${overview.checks.length} automatic checks. “Run the checks” runs each handed-in program in the simulator and says which of them hold. They say whether those things happen, not whether the work is good.`)}</p>` : nothing}
                ${hasCircuits ? html`<p class="aside" id="overview_circuit_note">${msg("The circuit is checked as it is built, without the program: a short circuit, an LED without a resistor, a pin wired straight to + or −, a module without supply. It does not say whether the program is right.")}</p>` : nothing}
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
            /* Also holds the hidden texts for screen readers, which would else widen the page. */
            position: relative;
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
        .circuit_problems summary {
            font-weight: 700;
            cursor: pointer;
        }
        .circuit_problems ul {
            max-width: 28rem;
            margin: 0.25rem 0;
            padding-inline-start: 1.25rem;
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
