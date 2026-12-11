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
import { leaveClassGroup, getAllStudentClassGroups, joinClassGroup, StudentClassGroupInfo } from "../../state/features/student_class_group_slice"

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
    
    protected render() {
        return html`
            ${getGoogleMateriaIconsLinkTag()}
            <div class="join_classgroup_button">
                <vaadin-button theme="primary" @click=${() => {this.showJoinClassGroupDialog()}}>${msg("Join class")}</vaadin-button>
            </div>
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