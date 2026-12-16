/**
 * @author Tom Neutens <tomneutens@gmail.com>
 */

import { LitElement, css, html, CSSResultGroup, svg } from "lit";
import {customElement, state} from 'lit/decorators.js';
import { store } from "../../state/store"
import { localized, msg } from '@lit/localize';
import { connect } from "pwa-helpers"
import { fetchPlatforms } from "../../state/features/oauth_slice";
import { fetchUserInfo } from "../../state/features/user_slice";
import { getGoogleMateriaIconsLinkTag, escapeRegExp } from "../../util"

import '@vaadin/avatar';
import '@vaadin/button';
import { getLocale, setLocaleFromUrl } from "../../localization/localization";
import { buttonStyles } from "../../styles/shared";

/**
 * The backend lists this platform (and serves its login route) only when it runs with
 * NODE_ENV=development. The frontend asks instead of checking its own build mode, so a server
 * that runs a production bundle (the Docker image) still offers the test logins in development.
 */
const TEST_PLATFORM = "test";

@localized()
@customElement("dwengo-login-menu")
class LoginMenu extends connect(store)(LitElement) {
    
    @state() loggedIn: boolean;
    @state() name: string;
    @state() sessionToken: string;
    @state() username: string;
    @state() originalRequestInfo: string;
    @state() platforms: string[];
    @state() menuIsOpen: boolean;

    @state() platformToLabelMap: Record<string, string>

    readonly platformToIconMap: Record<string, string>;
    readonly platformToIconClass: Record<string, string>;

    stateChanged(state: any): void {
        this.platforms = state.oauth.platforms
        this.loggedIn = state.user.loggedIn
        this.name = state.user.firstname
    }

    constructor(){
        super();
        this.loggedIn = false;
        this.name = "noname";
        this.sessionToken = "";
        this.username = "";
        this.originalRequestInfo = "";
        this.platforms = [];
        this.menuIsOpen = false;
        this.platformToIconMap = {
        "leerId": "LeerID_pos_kl_36x36.svg",
        "beACM": "vlaanderen.svg",
        "github": "github-mark.svg",
        };
        this.platformToIconClass = {
            "leerId": "leerId",
            "beACM": "beACM",
            "github": "github",
        };
        // Hack to make translations work
        setLocaleFromUrl().then(() => {
            this.platformToLabelMap = {
                "github": msg("GitHub"),
                "leerId": msg("LeerID Flanders (students only)"),
                "beACM": msg("Flemish government")
            }
            this.requestUpdate()
        });
        this.platformToLabelMap = {
            "github": msg("GitHub"),
            "leerId": msg("LeerID Flanders (students only)"),
            "beACM": msg("Flemish government")
        }
        const params:URLSearchParams = new URLSearchParams(window.location.search);
        let reqInfo:string = params.get("originalRequestInfo")?.toString() as string;
        if (reqInfo){
          this.originalRequestInfo = `&originalRequestInfo=${encodeURIComponent(reqInfo)}`
        } else {
            let targetRegex = new RegExp(`${escapeRegExp(globalSettings.hostname)}(.*)$`)
            let targetMatches = window.location.href.match(targetRegex)
            let target = "/"
            if (targetMatches){
                // The path only: the query goes apart, and the server joins the two with "?".
                target = targetMatches[1].split(/[?#]/)[0] || "/"
            }
            const query = window.location.search.replace(/^\?/, "")
            this.originalRequestInfo = `&originalRequestInfo=${encodeURIComponent(JSON.stringify({originalTarget: target, originalQuery: query}))}`
        }
        store.dispatch(fetchUserInfo())
        store.dispatch(fetchPlatforms())
    }

    // Another part of the page (the join page of a class) asks for the list of logins.
    private openMenu = () => {
        this.menuIsOpen = true
        this.updateComplete.then(() => (this.renderRoot.querySelector("a.login_link, .dwengo-login-menu-dropdown a") as HTMLElement | null)?.focus())
    }

    connectedCallback(): void {
        super.connectedCallback()
        window.addEventListener("dwengo-open-login", this.openMenu)
    }

    disconnectedCallback(): void {
        window.removeEventListener("dwengo-open-login", this.openMenu)
        super.disconnectedCallback()
    }

    getLoginURI(platform: string, originalRequestInfo:string){
        return `${globalSettings.hostname}/oauth/login?platform=${platform}${originalRequestInfo}`
    }


    renderLoginMenuLoggedIn(){
        return html`<div>
                <span class='loggedin-item login-title'>${msg("Welcome")} ${this.name}</span>
                <span class='loggedin-item'><a class="dwengo-button dwengo-button-icon" href='${globalSettings.hostname}/dashboard/home?lang=${getLocale()}'>${msg("Dashboard")}</a></span>
                <span class='loggedin-item'><a class="dwengo-button dwengo-button-icon" rel="external" href='${globalSettings.hostname}/oauth/logout'>${msg("Logout")}</a></span>
            </div>` 
    }

    renderLoginMenuLoggedOut(){
        return html`<div>
            <span class="login-title">${msg("Login with")}</span>
            <ul>
                ${this.platforms.filter(p => p !== TEST_PLATFORM).map(p => {
                    return html`<li class="${this.platformToIconClass[p]}">
                        <a class="login_link" rel="external" href="${this.getLoginURI(p, this.originalRequestInfo)}">
                            <img class="login_button_logo" src="${globalSettings.hostname}/dashboard/assets/img/login_logos/${this.platformToIconMap[p]}" alt="${msg("logo")} ${this.platformToLabelMap[p]}">
                            ${this.platformToLabelMap[p]}
                        </a>
                    </li>`
                })}
                ${this.platforms.includes(TEST_PLATFORM) ? this.renderTestLoginOptions() : html``}
            </ul>
        </div>`
    }

    /**
     * Log in as one of the mock users (backend/utils/add_mock_database_data.ts) without OAuth.
     * Shown when the backend offers the "test" platform, which it does only with NODE_ENV=development.
     */
    renderTestLoginOptions(){
        return html`
        <li class="dwengo-button dwengo-button-icon"><a rel="external" href="${globalSettings.hostname}/oauth/login?platform=test${this.originalRequestInfo}&userId=admin">Login as admin</a></li>
        <li class="dwengo-button dwengo-button-icon"><a rel="external" href="${globalSettings.hostname}/oauth/login?platform=test${this.originalRequestInfo}&userId=teacher1">Login as teacher</a></li>
        <li class="dwengo-button dwengo-button-icon"><a rel="external" href="${globalSettings.hostname}/oauth/login?platform=test${this.originalRequestInfo}&userId=student1">Login as student</a></li>
        `
    }

    renderLoginMenu(){
        return html`${!this.loggedIn ? this.renderLoginMenuLoggedOut() : this.renderLoginMenuLoggedIn()}`
    }
    
    protected render() {
        return html`
        ${getGoogleMateriaIconsLinkTag()}
        <span class="dwengo-login-menu-icon-container"
            @keydown=${(e: KeyboardEvent) => { if (e.key === "Escape") this.menuIsOpen = false }}>
            <vaadin-button class="dwengo-login-menu-icon" theme="tertiary icon"
                aria-haspopup="true" aria-expanded=${this.menuIsOpen ? "true" : "false"}
                aria-label=${this.loggedIn ? `${msg("Welcome")} ${this.name}` : msg("Login with")}
                @click=${() => this.menuIsOpen = !this.menuIsOpen}>
                ${this.loggedIn
                    ? html`<vaadin-avatar .name="${this.name}" aria-hidden="true"></vaadin-avatar>`
                    : html`<span class="material-symbols-outlined" aria-hidden="true">account_circle</span>`}
            </vaadin-button>
        </span>
        ${this.menuIsOpen ? html`<div class='dwengo-login-menu-dropdown'>${this.renderLoginMenu()}</div>` : ""}
        `
    }

    static styles?: CSSResultGroup = [css`
    :host {
        margin: auto 0;
    }

    li.github {
        border: 0.5px solid black;
        background: #ececec;
        background-image: linear-gradient(#f4f4f4, #ececec);
        color: black;
        border-radius: 2.5px;
    }

    li.beACM {
        border-color: #d4d4d4;
        background: #FFED00;
        color: black;
        border-radius: 2.5px;
    }

    li.leerId {
        background-color: rgb(21, 70, 91);
        color: white;
        border-radius: 2.5px;
    }

    li.github a:visited {
        color: black;
    }

    li.beACM a:visited {
        color: black;
    }
    
    li.leerId a:visited {
        color: white;
    }

    .login_button_logo {
        width: 1.5rem;
        height: 1.5rem;
        margin-right: 0.5rem;
    }
    .login_link {
        display: flex !important;
        align-items: center;
        justify-content: center;
        text-decoration: none;
    }

    .dwengo-login-menu-icon {
        color: var(--dwengo-text, #1e2b11);
        border-radius: 50%;
    }
    .dwengo-login-menu-icon .material-symbols-outlined {
        font-size: 1.75rem;
    }
    .dwengo-login-menu-icon:hover {
        cursor: pointer;
    }
    .dwengo-login-menu-icon-container {
        display: flex;
        flex-direction: column;
        align-items: center;
        margin: auto 0;
    }
    .dwengo-login-menu-icon-container {
        position: relative;
    }
    .dwengo-login-menu-dropdown{
        position: absolute;
        right: var(--dwengo-space-s, 8px);
        top: calc(var(--dwengo-header-height, 56px) + 4px);
        min-width: 16rem;
        padding: var(--dwengo-space-l, 1rem);
        border: 1px solid var(--dwengo-border, #d7ddd1);
        border-radius: var(--dwengo-radius-l, 12px);
        box-shadow: var(--dwengo-shadow-l, 0 12px 32px rgb(30 43 17 / 0.22));
        background-color: var(--dwengo-surface, #fff);
        color: var(--dwengo-text, #1e2b11);
        z-index: 10000;
    }
    .dwengo-login-menu-dropdown div {
        display: flex;
        flex-direction: column;
        align-items: stretch;
        gap: var(--dwengo-space-s, 8px);
    }
    .dwengo-login-menu-dropdown div .loggedin-item {
        margin: 0;
    }
    .dwengo-login-menu-dropdown ul {
        display: flex;
        flex-direction: column;
        gap: var(--dwengo-space-s, 8px);
        padding: 0;
        margin: 0;
    }
    .dwengo-login-menu-dropdown li {
        list-style: none;
        box-sizing: border-box;
        width: 100%;
        margin: 0;
        border-radius: var(--dwengo-radius-m, 8px);
    }
    .dwengo-login-menu-dropdown a,
    .dwengo-login-menu-dropdown a:visited {
        display: flex;
        align-items: center;
        justify-content: center;
        box-sizing: border-box;
        min-height: var(--dwengo-touch-target, 44px);
        padding: 0 var(--dwengo-space-m, 12px);
        width: 100%;
        border-radius: var(--dwengo-radius-m, 8px);
        color: inherit;
        font-weight: 500;
        text-decoration: none;
    }
    .dwengo-login-menu-dropdown a:focus-visible {
        outline: 3px solid var(--dwengo-green, #87c544);
        outline-offset: 2px;
    }
    .dwengo-login-menu-dropdown .login-title{
        margin-bottom: var(--dwengo-space-xs, 4px);
        font-size: var(--dwengo-font-size-l, 1.25rem);
        font-weight: 500;
        color: var(--dwengo-text, #1e2b11);
    }
    `, buttonStyles]
}

export default LoginMenu