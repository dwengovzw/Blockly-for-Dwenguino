/**
 * @author Tom Neutens <tomneutens@gmail.com>
 */

import { LitElement, css, html, CSSResultGroup } from "lit";
import {customElement, property, state} from 'lit/decorators.js';
import { store } from "../../state/store"
import { localized, msg } from '@lit/localize';
import { connect } from "pwa-helpers"
import { getGoogleMateriaIconsLinkTag } from "../../util"
import {addClassGroup, ClassGroupInfo, getAllClassGroups, deleteClassGroup, getClassGroup} from "../../state/features/class_group_slice"
import { Routes } from "@lit-labs/router"

import "../util/deletable_list_item"
import "./class"
import "./class_nav"

import '@vaadin/button';
import '@vaadin/grid';
import { columnBodyRenderer } from '@vaadin/grid/lit.js';
import '@vaadin/text-field';
import '@vaadin/grid/vaadin-grid-sort-column.js';
import { confirmDialog } from "../util/dialog"

@localized()
@customElement("dwengo-classes-page")
class Classes extends connect(store)(LitElement) {

    @property({type: Object}) 
    groups: ClassGroupInfo[] = []
    @property({type: Object})
    currentGroup: ClassGroupInfo | null = null
    @property({type: Object})
    assignmentGroups: any = store.getState().assignments.groups

    @state() newClassName: string = ""
    @state() newClassDescription: string = ""


    private _routes = new Routes(this, [
        {path: '', render: () => this.renderClassesList()},
        {
            path: '/class/:uuid/*', 
            enter: ({uuid}) => {
                if (!uuid){
                    return false
                }
                store.dispatch(getClassGroup(uuid))
                return true
            },
            render: () => html`
                <dwengo-class-nav 
                    .classGroup=${this.currentGroup}
                    .assignmentGroups=${this.assignmentGroups}>
                </dwengo-class-nav>
            `},
      ]);

    addClassGroup(){
        let info: ClassGroupInfo = {
            name: this.newClassName,
            description: this.newClassDescription
        }
        this.newClassName = ""
        this.newClassDescription = ""
        store.dispatch(addClassGroup(info))
    }

    handleDeleteClassGroup(uuid){
        store.dispatch(deleteClassGroup(uuid))
    }

    handleShowClassGroup(uuid) {
        this._routes.goto(`/class/${uuid}`)
       //window.location.href=`${globalSettings.hostname}/dashboard/class/${uuid}`;
    }

    async confirmDeleteClassGroup(classGroup: ClassGroupInfo){
        const confirmed = await confirmDialog({
            title: msg("Delete"),
            body: html`${msg("Are you sure you want to remove this classgroup: ")}<em>${classGroup.name}</em>?`,
            danger: true,
        })
        if (confirmed) {
            this.handleDeleteClassGroup(classGroup.uuid)
        }
    }



    renderClassesList() {
        return html`
            ${getGoogleMateriaIconsLinkTag()}
            <h1>${msg("Your classes")}</h1>
            <vaadin-grid .items="${this.groups}">
                <vaadin-grid-sort-column frozen header="${msg("Name")}" auto-width flex-grow="0" path="name"></vaadin-grid-sort-column>
                <vaadin-grid-sort-column flex-grow="1" header="${msg("Description")}" path="description" auto-width></vaadin-grid-sort-column>
                <vaadin-grid-sort-column flex-grow="0" header="${msg("Sharing code")}" path="sharingCode" auto-width></vaadin-grid-sort-column>
                <vaadin-grid-sort-column flex-grow="0" header="${msg("Created")}" path="createdAt" auto-width></vaadin-grid-sort-column>
                <vaadin-grid-column
                auto-width
                flex-grow="0"
                ${columnBodyRenderer(
                    (classGroup: ClassGroupInfo) => html`
                        <vaadin-button 
                            theme="primary" 
                            class="item" 
                            @click="${() => {this.confirmDeleteClassGroup(classGroup)}}">
                            <span class="material-symbols-outlined">
                                delete
                            </span>
                        </vaadin-button>`,
                    []
                )}
                ></vaadin-grid-column>
                <vaadin-grid-column
                auto-width
                flex-grow="0"
                ${columnBodyRenderer(
                    (classGroup: ClassGroupInfo) => html`
                        <a href="${globalSettings.hostname}/dashboard/classes/class/${classGroup.uuid}/info">
                            <vaadin-button 
                                theme="primary" 
                                class="item">
                                <span class="material-symbols-outlined">
                                    info
                                </span>
                            </vaadin-button>
                        </a>`,
                    []
                )}
                ></vaadin-grid-column>
            </vaadin-grid>
            <div class="add_menu">
                <vaadin-text-field class="item add_name_field" @change=${(e) => this.newClassName = e.target.value } label="${msg("Name")}" .value="${this.newClassName}"></vaadin-text-field>
                <vaadin-text-field class="item add_description_field" @change=${(e) => this.newClassDescription = e.target.value } label="${msg("Description")}" .value="${this.newClassDescription}"></vaadin-text-field>
                <vaadin-button class="item" theme="primary" @click=${this.addClassGroup}>${msg("Create")}</vaadin-button>
            </div>
        `
    }    

    renderClassDetails(uuid: string | undefined) {
        if (uuid){
            return html`
                <dwengo-class-page uuid="${uuid}"></dwengo-class-page>
            `
        } else {
            return ""
        }
        
    }
    
    protected render() {
        return this._routes.outlet()
    }

    static styles?: CSSResultGroup = css`
        :host {
            flex-grow: 5;
            margin-top: 32px;
        }
        .add_menu {
            display: flex;
            flex-direction: row;
            align-items: flex-end;
            flex-wrap: wrap;
            justify-content: space-between;
            margin-top: 10px;
        }
        .add_name_field {
            min-width: 150px;
        }
        .add_description_field {
            flex-grow: 5;
        }
        .item {
            margin: 2px 5px;
        }
        .header {
            background-color: var(--theme-accentFillSelected);
            color: var(--theme-white);
        }
        dwengo-deletable-list-element:nth-child(odd){
            background-color: var(--theme-neutralFillRest);
        }
        
    `
}

export default Classes