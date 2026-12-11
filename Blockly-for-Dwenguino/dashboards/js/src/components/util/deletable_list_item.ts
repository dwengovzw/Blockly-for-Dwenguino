/**
 * @author Tom Neutens <tomneutens@gmail.com>
 */

import { LitElement, css, html, CSSResultGroup } from "lit";
import {customElement, property} from 'lit/decorators.js';
import { localized, msg } from '@lit/localize';
import { getGoogleMateriaIconsLinkTag } from "../../util"

import "@vaadin/button"
import { confirmDialog } from "./dialog"

@localized()
@customElement("dwengo-deletable-list-element")
class DeletableListItem extends LitElement {
    @property({type: Array}) fields: string[] = [];
    @property({type: String}) uuid: string = "";
    @property({type: Array}) button_icons: string[] = ["delete", "list"]
    @property({type: Boolean}) header: boolean = false

    async handleDelete(){
        const confirmed = await confirmDialog({
            title: msg("Delete"),
            body: html`${msg("Are you sure you want to delete the item ")}<em>${this.fields.join(" - ")}</em>?`,
            danger: true,
        });
        if (confirmed) {
            this.handleDialogConfirm();
        }
    }

    handleDialogConfirm(){
        const event = new CustomEvent( 'dwengo-list-item-delete', {
            bubbles: true,
            composed: true,
            detail: {
                uuid: this.uuid
            }
        })
        this.dispatchEvent(event)
    }

    handleList(){
        const event = new CustomEvent( 'dwengo-list-item-action', {
            bubbles: true,
            composed: true,
            detail: {
                uuid: this.uuid
            }
        })
        this.dispatchEvent(event)
    }

    renderButtons(){
        return html`
        <span class="button_container">
            <vaadin-button class="button ${this.header ? "hidden" : ""}" theme="icon tertiary"
                    aria-label=${msg("Delete")} title=${msg("Delete")} @click=${this.handleDelete}>
                <span class="material-symbols-outlined" aria-hidden="true">${this.button_icons[0]}</span>
            </vaadin-button>
            <vaadin-button class="button ${this.header ? "hidden" : ""}" theme="icon tertiary"
                    aria-label=${msg("Open")} title=${msg("Open")} @click=${this.handleList}>
                <span class="material-symbols-outlined" aria-hidden="true">${this.button_icons[1]}</span>
            </vaadin-button>
        </span>`
    }

    protected render(): unknown {
        return html`
        ${getGoogleMateriaIconsLinkTag()}
        <tr class="container ${this.header ? "tableheader" : ""}">
            ${this.fields?.map(field => {
                return html`<td class="item">${field}</td>`
            })} 
            ${this.renderButtons()}
        </tr>
        `
    }

    static styles?: CSSResultGroup = css`
    :host {
        background-color: inherit;
        padding: 5px 0;
    }
    .container {
        width: 100%;
        display: flex;
        flex-direction: row;
        align-items: center;
        justify-content: space-between;
        background-color: inherit;
        padding: 5px 0;
    }
    vaadin-button {
        color: var(--dwengo-primary);
    }
    vaadin-button:hover {
        background: var(--dwengo-green-light);
    }
    .item {
        margin: 2px 5px;
        overflow-x: hidden; 
        white-space: nowrap;
        min-width: 60px;
    }
    .button {
        margin: 2px 5px;
    }
    .item:nth-of-type(2){
        flex-grow: 5;
    }
    .item:nth-of-type(odd){
    }
    .no-decoration {
        text-decoration: none;
    }
    .button_container {
        display: flex;
        flex-direction: row;
    }
    .hidden {
        visibility: hidden;
    }
    .tableheader {
        background-color: var(--theme-accentFillSelected);
        color: var(--theme-white);
        padding: 0px 2px;
    }
    `

}

export default DeletableListItem