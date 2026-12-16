/**
 * @author Tom Neutens <tomneutens@gmail.com>
 */

import { LitElement, css, html, CSSResultGroup } from "lit";
import {customElement, state, property} from 'lit/decorators.js';
import { store } from "../../state/store"
import { localized, msg } from '@lit/localize';
import { connect } from "pwa-helpers"
import { getGoogleMateriaIconsLinkTag } from "../../util"
import { Router, Routes } from "@lit-labs/router"
import { leaveClassGroup, getAllStudentClassGroups, joinClassGroup, openAssignment, readFeedback, StudentClassGroupInfo, StudentAssignmentInfo } from "../../state/features/student_class_group_slice"
import { deadlineText, stateText } from "../assignments/assignment_text"
import { handInState } from "../../../../../../shared/types/assignment"
import { getLocale } from "../../localization/localization"

import "../menu"
import "../util/deletable_list_item"
import '@vaadin/text-field';


import '@vaadin/button';
import '@vaadin/grid';
import { columnBodyRenderer } from '@vaadin/grid/lit.js';
import '@vaadin/grid/vaadin-grid-sort-column.js';
import { confirmDialog, showDialog } from "../util/dialog"

@localized()
@customElement("dwengo-student-classes-page")
class StudentClasses extends connect(store)(LitElement) {

    @property({type: Object}) groups: StudentClassGroupInfo[] = []
    @property({type: Object}) pending: StudentClassGroupInfo[] = []
    /** The assignments of the pupil's classes (A15.10). */
    @property({type: Object}) assignments: StudentAssignmentInfo[] = []
    
    private enteredSharingCode: string = ""

    handleJoinClassGroup(){
        store.dispatch(joinClassGroup(this.enteredSharingCode))
    }

    handleLeaveClassGroup(uuid){
        store.dispatch(leaveClassGroup(uuid))
    }

    handleShowClassGroup(uuid) {
       window.location.href= `${globalSettings.hostname}/dashboard/class/${uuid}`
    }

    async showJoinClassGroupDialog(){
        this.enteredSharingCode = ""
        const { closed } = showDialog({
            title: msg("Join class"),
            width: "26rem",
            body: html`
                <p>${msg("Enter the code your teacher shared with you.")}</p>
                <vaadin-text-field
                    style="width: 100%"
                    label="${msg("Sharing code")}"
                    helper-text="${"Must be 8 characters"}"
                    minlength="8"
                    maxlength="8"
                    @input=${(e) => this.enteredSharingCode = e.target.value}
                ></vaadin-text-field>`,
            buttons: [
                { label: msg("Cancel"), value: "cancel", theme: "tertiary" },
                { label: msg("Join"), value: "join", theme: "primary" },
            ],
        })
        if (await closed === "join") {
            this.handleJoinClassGroup()
        }
    }

    async confirmLeaveClassGroup(classGroup: StudentClassGroupInfo){
        const confirmed = await confirmDialog({
            title: msg("Leave"),
            body: html`${msg("Are you sure you want to leave this classgroup: ")}<em>${classGroup.name}</em>?`,
            danger: true,
        })
        if (confirmed) {
            this.handleLeaveClassGroup(classGroup.uuid)
        }
    }

    renderClassGroupList(list: StudentClassGroupInfo[]){
        return html`
            <vaadin-grid .items="${list}">
                <vaadin-grid-sort-column frozen header="${msg("Name")}" auto-width flex-grow="0" path="name">
                </vaadin-grid-sort-column>
                <vaadin-grid-sort-column flex-grow="1" header="${msg("Description")}" path="description" auto-width></vaadin-grid-sort-column>
                <vaadin-grid-column
                frozen-to-end
                auto-width
                flex-grow="0"
                ${columnBodyRenderer(
                    (classGroup: StudentClassGroupInfo) => html`
                        <vaadin-button 
                            theme="primary" 
                            class="item" 
                            @click="${() => {this.confirmLeaveClassGroup(classGroup)}}">
                            <span class="material-symbols-outlined">
                                delete
                            </span>
                        </vaadin-button>`,
                    []
                )}
                ></vaadin-grid-column>
            </vaadin-grid>`
    }
    
    /** The pupil opened the teacher's note (A15.12): the teacher is told, once. */
    private feedbackOpened(event: Event, assignment: StudentAssignmentInfo){
        if ((event.target as HTMLDetailsElement).open && assignment.feedback && !assignment.feedback.read) {
            store.dispatch(readFeedback(assignment.uuid))
        }
    }

    /** The pupil's assignments: only there when a class has one. Those still to hand in come first. */
    renderAssignments(){
        if (this.assignments.length === 0) {
            return html``
        }
        // What the teacher sent back comes first, then what is not handed in, then what is done.
        const done = (a: StudentAssignmentInfo) => handInState(a) === "toImprove" ? -1 : a.handedInAt ? 1 : 0
        const time = (a: StudentAssignmentInfo) => a.deadline ? new Date(a.deadline).getTime() : Infinity
        const sorted = [...this.assignments].sort((a, b) => done(a) - done(b) || time(a) - time(b) || a.name.localeCompare(b.name))
        return html`
            <div class="assignments" id="my_assignments">
                <h1>${msg("Your assignments")}</h1>
                <ul>
                    ${sorted.map((assignment) => {
                        const state = handInState(assignment)
                        const deadline = deadlineText(assignment)
                        return html`
                        <li class="assignment ${state}" data-uuid=${assignment.uuid}>
                            <div class="assignment_text">
                                <h2>${assignment.name} <span class="class_name">${assignment.classGroup}</span></h2>
                                ${deadline && state !== "overdue" ? html`<p class="deadline">${deadline}</p>` : ""}
                                <p class="state ${state}">${assignment.handedInAt || state === "overdue" ? stateText(assignment) : assignment.project ? msg("Started, not handed in yet") : msg("Not started")}</p>
                                ${assignment.feedback ? html`
                                    <details class="feedback" @toggle=${(e: Event) => this.feedbackOpened(e, assignment)}>
                                        <summary>${msg("Feedback from your teacher")}${assignment.feedback.read ? "" : html` <span class="new">${msg("new")}</span>`}</summary>
                                        ${assignment.feedback.text ? html`<p class="instructions">${assignment.feedback.text}</p>` : ""}
                                        ${assignment.feedback.improve && assignment.feedback.current ? html`<p><strong>${msg("Your teacher asks you to improve the project and hand in again.")}</strong></p>` : ""}
                                        ${assignment.feedback.current ? "" : html`<p>${msg("You handed in again after this feedback.")}</p>`}
                                    </details>` : ""}
                                ${assignment.description ? html`
                                    <details>
                                        <summary>${msg("What to do")}</summary>
                                        <p class="instructions">${assignment.description}</p>
                                    </details>` : ""}
                            </div>
                            <vaadin-button theme="primary" class="assignment_open"
                                @click=${() => store.dispatch(openAssignment(assignment.uuid, getLocale()))}>
                                ${assignment.project ? msg("Open") : msg("Start")}
                                <span class="sr-only">: ${assignment.name}</span>
                            </vaadin-button>
                        </li>`
                    })}
                </ul>
            </div>`
    }

    protected render() {
        return html`
            ${getGoogleMateriaIconsLinkTag()}
            <div class="join_classgroup_button">
                <vaadin-button theme="primary" @click=${() => {this.showJoinClassGroupDialog()}}>${msg("Join class")}</vaadin-button>
            </div>
            ${this.renderAssignments()}
            <div class="classes_list your_classes_list">
                <h1>${msg("Your classes")}</h1>
                ${this.renderClassGroupList(this.groups)}
            </div>
            <div class="classes_list pending_classes_list">
                <h1>${msg("Classes awaiting approval")}</h1>
                ${this.renderClassGroupList(this.pending)}
            </div>
            
        `
    }

    static styles?: CSSResultGroup = css`
        .classes_list {
            max-width: 100%;
        }
        .assignments ul {
            margin: 0 0 2rem;
            padding: 0;
            list-style: none;
        }
        .assignment {
            display: flex;
            gap: 1rem;
            align-items: flex-start;
            justify-content: space-between;
            padding: 0.75rem 1rem;
            margin-bottom: 0.5rem;
            border: 1px solid var(--dwengo-border, #d7ddd1);
            border-radius: 8px;
        }
        .assignment_text {
            min-width: 0;
        }
        .assignment h2 {
            margin: 0 0 0.25rem;
            font-size: 1.125rem;
            overflow-wrap: anywhere;
        }
        .assignment p {
            margin: 0 0 0.25rem;
        }
        .class_name {
            margin-inline-start: 0.5rem;
            color: var(--dwengo-text-secondary, #56614b);
            font-size: 0.875rem;
            font-weight: 400;
        }
        .state.handedIn {
            color: var(--dwengo-primary, #4e7d24);
        }
        .new {
            margin-inline-start: 0.25rem;
            padding: 0 0.5rem;
            border-radius: 999px;
            background: #6b4e00;
            color: #fff;
            font-size: 0.75rem;
            font-weight: 700;
        }
        .state.toImprove,
        .state.overdue,
        .state.handedInLate {
            font-weight: 700;
        }
        .instructions {
            white-space: pre-wrap;
            overflow-wrap: anywhere;
        }
        .assignment_open {
            flex: none;
        }
        .sr-only {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip-path: inset(50%);
            white-space: nowrap;
        }
        .join_classgroup_button {
            box-sizing: border-box;
            width: 100%;
            display: flex;
            flex-direction: row;
            justify-content: flex-end;
        }
    `
}

export default StudentClasses