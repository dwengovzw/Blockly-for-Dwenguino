/**
 * @author Tom Neutens <tomneutens@gmail.com>
 */

import { LitElement, css, html, CSSResultGroup } from "lit";
import {customElement, state, property} from 'lit/decorators.js';
import { store } from "../../state/store"
import { localized, msg } from '@lit/localize';
import { connect } from "pwa-helpers"
import { getGoogleMateriaIconsLinkTag } from "../../util"
import { UserInfo, initialUserState, putUserInfo, deleteAccount, exportUserDataUrl } from "../../state/features/user_slice"


import "@material/mwc-textfield"
import "@material/mwc-button"
import "@material/mwc-checkbox"
import "@material/mwc-formfield"
import "@material/mwc-icon"
import "@material/mwc-circular-progress"
import '@vaadin/date-picker';
import '@vaadin/text-field';
import '@vaadin/email-field';


@localized()
@customElement("dwengo-profile-page")
class Profile extends connect(store)(LitElement) {
    @property({type: Object}) 
    userInfo: UserInfo = store.getState().user

    @state() checkboxFocussed: boolean = false;
    /** The user ticked that they understand deleting cannot be undone. */
    @state() deleteConfirmed: boolean = false;

    handleSave(){
        console.log(this.userInfo)
        store.dispatch(putUserInfo(this.userInfo))
    }

    addRole(role:string){
        if ((role === "student" || role === "teacher") && !this.userInfo.roles.includes(role)){
            this.userInfo.roles.push(role);
        }
    }

    handleDeleteAccount(){
        if (this.deleteConfirmed) {
            store.dispatch(deleteAccount())
        }
    }

    removeRole(role:string){
        this.userInfo.roles = this.userInfo.roles.filter((r) => r !== role);
    }

    
    protected render() {
        return html`
            ${getGoogleMateriaIconsLinkTag()}
            <h1>${msg("Profile")} ${this.userInfo?.firstname} ${this.userInfo?.lastname}</h1>
            <div class="profile-info">
                <div><vaadin-text-field @change=${(e) => this.userInfo.firstname = e.target.value } outlined label="${msg("Firstname")}" type="text" value="${this.userInfo?.firstname}"></vaadin-text-field></div>
                <div><vaadin-text-field @change=${(e) => this.userInfo.lastname = e.target.value } outlined label="${msg("Lastname")}" type="text" value="${this.userInfo?.lastname}"></vaadin-text-field></div>
                <div><vaadin-email-field @change=${(e) => this.userInfo.email = e.target.value } outlined label="${msg("Email")}" type="email" value="${this.userInfo?.email}"></vaadin-email-field></div>
                <div><vaadin-date-picker @change=${(e) => this.userInfo.birthdate = new Date(e.target.value).toISOString()} outlined label="${msg("Birthdate")}" value="${this.userInfo?.birthdate ? `${new Date(this.userInfo?.birthdate as string).toISOString().split('T')[0]}`: ""}"></vaadin-date-picker></div>
                <div><mwc-textfield outlined label="${msg("You are logged in with")}" type="text" disabled="true" value= "${this.userInfo?.platform}"></mwc-textfield></div>
                <mwc-button @click=${this.handleSave} raised>${msg("Save")}</mwc-button>
            </div>
            <div class="your-data">
                <h2>${msg("Your data")}</h2>
                <p>${msg("Download everything we store about you: your profile, programs, portfolios, classes and activity logs.")}</p>
                <a href="${exportUserDataUrl()}" download><mwc-button outlined>${msg("Download my data")}</mwc-button></a>
                <h3>${msg("Delete my account")}</h3>
                <p>${msg("This deletes your account with your programs, portfolios and activity logs. Classes you created alone are deleted too. This cannot be undone.")}</p>
                <mwc-formfield label="${msg("I understand that my account and data will be deleted for good.")}">
                    <mwc-checkbox @change=${(e) => this.deleteConfirmed = e.target.checked}></mwc-checkbox>
                </mwc-formfield>
                <mwc-button class="danger" raised ?disabled=${!this.deleteConfirmed} @click=${this.handleDeleteAccount}>${msg("Delete my account")}</mwc-button>
            </div>
        `
    }

    static styles?: CSSResultGroup = css`
        :host{
            padding: var(--theme-main-page-margin);
            margin: 0;
        }
        vaadin-email-field::part(label) {
            color: var(--theme-accentFillSelected);
        }
        
        vaadin-date-picker::part(label) {
            color: var(--theme-accentFillSelected);
        }
        
        vaadin-text-field::part(label) {
            color: var(--theme-accentFillSelected);
        }

        mwc-textfield {
            --mdc-theme-primary: var(--theme-accentFillSelected);
        }
        mwc-button {
            --mdc-theme-primary: var(--theme-accentFillSelected);
        }
        mwc-checkbox {
            --mdc-theme-primary: var(--theme-accentFillSelected);
        }
        .profile-info div {
            margin: 1rem 0;
        }
        .your-data {
            margin-top: 3rem;
            max-width: 40rem;
        }
        mwc-button.danger {
            --mdc-theme-primary: #b00020;
        }
        mwc-formfield {
            display: block;
        }
        .checkbox-container.highlightborder {
            border-color: var(--theme-accentFillSelected);
        }
        .checkbox-container {
            display: inline-block;
            padding: 0px 27px 10px 16px;
            border-radius: 4px;
            border: 1px solid rgba(0, 0, 0, 0.38);
        }
        .checkbox-label.highlightlabel {
            color: var(--theme-accentFillSelected);
        }
        .checkbox-label {
            position: relative;
            top: -0.65rem;
            padding: 0.3rem;
            left: 0.2rem;
            font-size: 0.75rem;
            color: rgba(0, 0, 0, 0.6);
            background-color: var(--theme-neutralFocusInnerAccent);
            z-index: 5;
        }
        mwc-checkbox {
            --mdc-theme-secondary: var(--theme-accentFillSelected);
        }
        mwc-circular-progress {
            --mdc-theme-primary: var(--theme-accentFillSelected);
        }
        
    `
}

export default Profile