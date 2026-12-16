/**
 * The page behind a join link (REFACTORING_PLAN.md A15.9). It names the class and asks first;
 * joining stays a request the teacher approves. Without a login it asks for one and the link
 * survives the login.
 */
import { LitElement, css, html, CSSResultGroup } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { localized, msg } from "@lit/localize";
import "@vaadin/button";
import { getLocale } from "../../localization/localization";
import { SHARING_CODE } from "./join_link_model";

type JoinState = "loading" | "login" | "notStudent" | "gone" | "new" | "pending" | "member" | "error";

@localized()
@customElement("dwengo-join-class-page")
class JoinClass extends LitElement {
    /** The sharing code in the link. */
    @property() code: string = "";
    /** Whether the visitor is logged in: the page asks again when this changes. */
    @property({ type: Boolean }) loggedIn: boolean = false;

    @state() private step: JoinState = "loading";
    @state() private groupName: string = "";
    @state() private busy: boolean = false;

    protected willUpdate(changed: Map<PropertyKey, unknown>): void {
        if (changed.has("code") || changed.has("loggedIn")) {
            this.look();
        }
    }

    /** Asks the server which class this is, and where the visitor stands. */
    private async look() {
        const code = this.code;
        if (!SHARING_CODE.test(code)) {
            this.step = "gone";
            return;
        }
        try {
            const response = await fetch(`${globalSettings.hostname}/classgroup/invite/${code}`);
            if (code !== this.code) {
                return;
            }
            if (response.status === 200) {
                const answer = await response.json();
                this.groupName = String(answer.name ?? "");
                this.step = ["member", "pending"].includes(answer.state) ? answer.state : "new";
            } else {
                this.step = response.status === 401 ? "login" : response.status === 403 ? "notStudent"
                    : response.status === 404 ? "gone" : "error";
            }
        } catch {
            this.step = "error";
        }
    }

    private async join() {
        this.busy = true;
        try {
            const response = await fetch(`${globalSettings.hostname}/classgroup/join/${this.code}`, {
                method: "PUT", headers: { "Content-Type": "application/json" },
            });
            if (response.status === 200) {
                await this.look();
            } else {
                this.step = response.status === 401 ? "login" : response.status === 404 ? "gone" : "error";
            }
        } catch {
            this.step = "error";
        } finally {
            this.busy = false;
        }
    }

    private openLogin() {
        window.dispatchEvent(new CustomEvent("dwengo-open-login"));
    }

    private renderState() {
        const classes = `${globalSettings.hostname}/dashboard/studentclasses?lang=${getLocale()}`;
        const toClasses = html`<p><a id="join_to_classes" href=${classes}>${msg("To your class groups")}</a></p>`;
        switch (this.step) {
            case "loading":
                return html`<p>${msg("One moment…")}</p>`;
            case "login":
                return html`
                    <h1>${msg("Join a class")}</h1>
                    <p>${msg("Log in first. You then come back to this page.")}</p>
                    <vaadin-button id="join_login" theme="primary" @click=${this.openLogin}>${msg("Log in")}</vaadin-button>`;
            case "notStudent":
                return html`
                    <h1>${msg("Join a class")}</h1>
                    <p>${msg("This link is for pupils. Your account is not a pupil's account, so you cannot join a class with it.")}</p>`;
            case "gone":
                return html`
                    <h1>${msg("This link does not work")}</h1>
                    <p>${msg("There is no class with this code. Ask your teacher for the link or the code again.")}</p>`;
            case "new":
                return html`
                    <h1>${msg("Join this class?")}</h1>
                    <p class="name" id="join_name">${this.groupName}</p>
                    <p>${msg("Your teacher sees your name and approves you. Until then you are on the waiting list.")}</p>
                    <vaadin-button id="join_confirm" theme="primary" ?disabled=${this.busy} @click=${this.join}>${msg("Join")}</vaadin-button>`;
            case "pending":
                return html`
                    <h1>${msg("Wait for your teacher")}</h1>
                    <p class="name" id="join_name">${this.groupName}</p>
                    <p>${msg("You asked to join this class. You are in it as soon as your teacher approves you.")}</p>
                    ${toClasses}`;
            case "member":
                return html`
                    <h1>${msg("You are in this class")}</h1>
                    <p class="name" id="join_name">${this.groupName}</p>
                    ${toClasses}`;
            default:
                return html`
                    <h1>${msg("Join a class")}</h1>
                    <p>${msg("That did not work. Try again in a moment.")}</p>
                    <vaadin-button id="join_retry" @click=${this.look}>${msg("Try again")}</vaadin-button>`;
        }
    }

    protected render() {
        return html`<div class="join" id="join_page" data-state=${this.step} role="status">${this.renderState()}</div>`;
    }

    static styles?: CSSResultGroup = css`
        .join {
            max-width: 32rem;
            margin: 2rem auto;
            padding: 0 1rem;
        }
        .name {
            font-size: 1.75rem;
            font-weight: 700;
            overflow-wrap: anywhere;
        }
    `
}

export default JoinClass
