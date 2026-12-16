/**
 * "Share…" (REFACTORING_PLAN.md A15.5): the dialog of a project's share link. The link is off
 * until the owner makes it; it then shows the project as it is, and whoever opens it works in a
 * copy. The IDE opens the dialog with window.DwengoUI.shareProject and asks the server; this file
 * only shows and hands over.
 */
import "@vaadin/button";
import { LitElement, css, html, type TemplateResult } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { localized, msg, str } from "@lit/localize";
import { showDialog } from "../util/dialog";

/** What is fixed in the copies (A15.6): see shared/types/fixed_parts.ts. */
export interface StarterChoice {
    parts: string[];
    unlockable: boolean;
}

export interface ShareProjectOptions {
    /** The project's share link as it is now; "" while it is not shared. */
    url: string;
    /** What is fixed in the copies as it is now; null: nothing. */
    starter?: StarterChoice | null;
    /**
     * Switches the link on or off at the server, and keeps what is fixed in the copies: the link
     * after it ("" when off). Rejects when it failed.
     */
    change(shared: boolean, starter: StarterChoice | null): Promise<string>;
}

declare global {
    interface HTMLElementTagNameMap {
        "dwengo-share-panel": SharePanel;
    }
}

@localized()
@customElement("dwengo-share-panel")
export class SharePanel extends LitElement {
    @property() url = "";
    @property({ attribute: false }) change: ShareProjectOptions["change"] = async () => "";
    @property({ attribute: false }) starter: StarterChoice | null = null;

    @state() private busy = false;
    /** What the last action gave, said to a screen reader too. */
    @state() private note: "" | "made" | "copied" | "stopped" | "failed" | "copyFailed" | "kept" = "";

    private async set(shared: boolean): Promise<void> {
        if (this.busy) return;
        this.busy = true;
        this.note = "";
        try {
            this.url = await this.change(shared, this.starter);
            this.note = shared ? "made" : "stopped";
        } catch {
            this.note = "failed";
        }
        this.busy = false;
        await this.updateComplete;
        // The button that was pressed is gone: the focus goes to what took its place.
        this.renderRoot.querySelector<HTMLElement>(this.url ? "#share_link" : "#share_on")?.focus();
    }

    /** A tick box of the options: kept at once, so the link that is out follows. */
    private async choose(part: string | null, on: boolean): Promise<void> {
        const before = this.starter;
        const parts = new Set(before?.parts ?? []);
        let unlockable = before?.unlockable ?? false;
        if (part === null) {
            unlockable = on;
        } else if (on) {
            parts.add(part);
        } else {
            parts.delete(part);
        }
        this.starter = parts.size > 0 ? { parts: [...parts], unlockable } : null;
        this.note = "";
        try {
            this.url = await this.change(this.url !== "", this.starter);
            this.note = "kept";
        } catch {
            this.starter = before;
            this.note = "failed";
        }
    }

    private renderStarter(): TemplateResult {
        const parts: [string, string][] = [
            ["blocks", msg("The blocks: they stay as they are, and blocks can be added")],
            ["code", msg("The code: it is read, not changed")],
            ["circuit", msg("The breadboard circuit: it works, and stays as it is")],
            ["board", msg("The board")],
            ["scenario", msg("The scenario of the simulator")],
        ];
        const chosen = this.starter?.parts ?? [];
        return html`
            <details id="share_options" ?open=${chosen.length > 0}>
                <summary>${chosen.length > 0 ? msg(str`Fixed in the copy: ${chosen.length}`) : msg("Fix parts of the copy")}</summary>
                <p class="small">${msg("What others cannot change in their copy: for a starter project. Your own project stays as it is.")}</p>
                ${parts.map(
                    ([part, label]) => html`<label><input type="checkbox" data-part=${part} .checked=${chosen.includes(part)}
                        @change=${(event: Event) => this.choose(part, (event.target as HTMLInputElement).checked)} />${label}</label>`
                )}
                <label class="unlock"><input type="checkbox" id="share_unlockable" .checked=${this.starter?.unlockable ?? false} ?disabled=${chosen.length === 0}
                    @change=${(event: Event) => this.choose(null, (event.target as HTMLInputElement).checked)} />${msg("They may make everything editable again themselves")}</label>
            </details>
        `;
    }

    private async copy(): Promise<void> {
        const field = this.renderRoot.querySelector<HTMLInputElement>("#share_link");
        try {
            await navigator.clipboard.writeText(this.url);
            this.note = "copied";
        } catch {
            // No clipboard (an old browser, a page in a frame): the link is selected, for Ctrl+C.
            this.note = "copyFailed";
        }
        field?.select();
    }

    private noteText(): string {
        switch (this.note) {
            case "made": return msg("The link is made.");
            case "copied": return msg("The link is copied.");
            case "stopped": return msg("Sharing is stopped: the link no longer works.");
            case "failed": return msg("That did not work. Check your connection and try again.");
            case "kept": return this.url ? msg("Kept: the link now gives a copy like this.") : msg("Kept for when you make a link.");
            case "copyFailed": return msg("Copying did not work: the link is selected, copy it with Ctrl+C.");
            default: return "";
        }
    }

    render(): TemplateResult {
        return html`
            ${this.url
                ? html`
                      <p>${msg("Anyone who has this link can open the project, without logging in. They work in a copy of their own: your project does not change.")}</p>
                      <div class="link">
                          <input id="share_link" type="text" readonly .value=${this.url} aria-label=${msg("Share link")} @focus=${(event: FocusEvent) => (event.target as HTMLInputElement).select()} />
                          <vaadin-button id="share_copy" theme="primary" @click=${() => this.copy()}>${msg("Copy link")}</vaadin-button>
                      </div>
                      <p class="small">${msg("The link shows the project as it is at that moment, also after you change it.")}</p>
                      <div class="stop">
                          <vaadin-button id="share_off" theme="tertiary error" ?disabled=${this.busy} @click=${() => this.set(false)}>${msg("Stop sharing")}</vaadin-button>
                          <span class="small">${msg("The link then no longer works. Copies that were made stay.")}</span>
                      </div>
                  `
                : html`
                      <p>${msg("Make a link to this project, for your slides or your learning platform. Anyone who has the link can open the project, without logging in. They work in a copy of their own: your project does not change.")}</p>
                      <vaadin-button id="share_on" theme="primary" ?disabled=${this.busy} @click=${() => this.set(true)}>${msg("Make a link")}</vaadin-button>
                  `}
            ${this.renderStarter()}
            <p id="share_status" class="status ${this.note === "failed" || this.note === "copyFailed" ? "failed" : ""}" role="status">${this.noteText()}</p>
        `;
    }

    static styles = css`
        :host {
            display: block;
            color: var(--dwengo-text, #1f2a14);
        }
        p {
            margin: 0 0 var(--dwengo-space-m, 12px);
        }
        .small {
            color: var(--dwengo-text-secondary, #56614b);
            font-size: var(--dwengo-font-size-s, 0.875rem);
        }
        .link {
            display: flex;
            gap: var(--dwengo-space-s, 8px);
            align-items: center;
            margin-bottom: var(--dwengo-space-s, 8px);
        }
        .link input {
            flex: 1 1 auto;
            min-width: 0;
            height: 2.25rem;
            padding: 0 var(--dwengo-space-s, 8px);
            border: 1px solid var(--dwengo-border-strong, #aab59c);
            border-radius: var(--dwengo-radius-m, 8px);
            background: var(--dwengo-surface-alt, #f4f6f1);
            color: inherit;
            font: inherit;
            font-size: var(--dwengo-font-size-s, 0.875rem);
        }
        .link input:focus-visible {
            outline: none;
            box-shadow: var(--dwengo-focus-ring, 0 0 0 3px rgb(78 125 36 / 0.4));
        }
        .stop {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: var(--dwengo-space-s, 8px);
            padding-top: var(--dwengo-space-s, 8px);
            border-top: 1px solid var(--dwengo-border, #d7ddd1);
        }
        details {
            margin-top: var(--dwengo-space-m, 12px);
            padding: var(--dwengo-space-s, 8px) var(--dwengo-space-m, 12px);
            border: 1px solid var(--dwengo-border, #d7ddd1);
            border-radius: var(--dwengo-radius-m, 8px);
        }
        summary {
            cursor: pointer;
            font-weight: 500;
        }
        details p {
            margin: var(--dwengo-space-s, 8px) 0;
        }
        details label {
            display: flex;
            align-items: flex-start;
            gap: var(--dwengo-space-s, 8px);
            padding: 3px 0;
        }
        details label.unlock {
            margin-top: var(--dwengo-space-s, 8px);
            padding-top: var(--dwengo-space-s, 8px);
            border-top: 1px solid var(--dwengo-border, #d7ddd1);
        }
        details input {
            flex: none;
            width: 1.1rem;
            height: 1.1rem;
            margin: 0.15rem 0 0;
            accent-color: var(--dwengo-primary, #4e7d24);
        }
        .status {
            min-height: 1.4em;
            margin: var(--dwengo-space-s, 8px) 0 0;
            color: var(--dwengo-text-secondary, #56614b);
            font-size: var(--dwengo-font-size-s, 0.875rem);
        }
        .status.failed {
            color: var(--dwengo-error, #b3261e);
        }
    `;
}

/** Shows the dialog; it closes with its button, Escape or a click next to it. */
export function shareProject(options: ShareProjectOptions): void {
    showDialog({
        id: "share-dialog",
        title: msg("Share this project"),
        width: "34rem",
        buttons: [{ label: msg("Close"), value: "close", theme: "tertiary" }],
        body: html`<dwengo-share-panel .url=${options.url} .starter=${options.starter ?? null} .change=${options.change}></dwengo-share-panel>`,
    });
}
