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


import '@vaadin/button';
import '@vaadin/checkbox';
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
                <div><vaadin-text-field label="${msg("You are logged in with")}" readonly value="${this.userInfo?.platform}"></vaadin-text-field></div>
                <vaadin-button theme="primary" @click=${this.handleSave}>${msg("Save")}</vaadin-button>
            </div>
            <div class="your-data">
                <h2>${msg("Your data")}</h2>
                <p>${msg("Download everything we store about you: your profile, programs, portfolios, classes and activity logs.")}</p>
                <a class="link-button" href="${exportUserDataUrl()}" download>
                    <span class="material-symbols-outlined" aria-hidden="true">download</span>${msg("Download my data")}
                </a>
                <h3>${msg("Delete my account")}</h3>
                <p>${msg("This deletes your account with your programs, portfolios and activity logs. Classes you created alone are deleted too. This cannot be undone.")}</p>
                <vaadin-checkbox
                    label="${msg("I understand that my account and data will be deleted for good.")}"
                    @change=${(e) => this.deleteConfirmed = e.target.checked}
                ></vaadin-checkbox>
                <div>
                    <vaadin-button theme="primary error" ?disabled=${!this.deleteConfirmed} @click=${this.handleDeleteAccount}>${msg("Delete my account")}</vaadin-button>
                </div>
            </div>
        `
    }

    static styles?: CSSResultGroup = css`
        :host{
            padding: var(--theme-main-page-margin);
            margin: 0;
        }
        .profile-info div {
            margin: 1rem 0;
        }
        .profile-info vaadin-text-field,
        .profile-info vaadin-email-field,
        .profile-info vaadin-date-picker {
            width: min(22rem, 100%);
        }
        .your-data {
            margin-top: 3rem;
            max-width: 40rem;
        }
        .your-data vaadin-checkbox {
            margin: 0.5rem 0 1rem;
        }
        .link-button {
            display: inline-flex;
            align-items: center;
            gap: var(--dwengo-space-s, 0.5rem);
            min-height: var(--dwengo-touch-target, 44px);
            padding: 0 var(--dwengo-space-l, 1rem);
            border: 1px solid var(--dwengo-primary, #4e7d24);
            border-radius: var(--dwengo-radius-m, 8px);
            color: var(--dwengo-primary, #4e7d24);
            font-weight: 500;
            text-decoration: none;
        }
        .link-button:hover {
            background: var(--dwengo-green-light, #eef6e6);
        }
    `
}

export default Profile