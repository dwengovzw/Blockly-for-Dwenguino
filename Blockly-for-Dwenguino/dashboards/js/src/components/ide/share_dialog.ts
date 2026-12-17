/**
 * "Share…" (REFACTORING_PLAN.md A15.5): the dialog of a project's share link. The link is off
 * until the owner makes it; it then shows the project as it is, and whoever opens it works in a
 * copy. The IDE opens the dialog with window.DwengoUI.shareProject and asks the server; this file
 * only shows and hands over.
 */
import "@vaadin/button";
import { LitElement, css, html, nothing, type TemplateResult } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { localized, msg, str } from "@lit/localize";
import { showDialog } from "../util/dialog";

/** What is fixed in the copies (A15.6): see shared/types/fixed_parts.ts. */
export interface StarterChoice {
    parts: string[];
    unlockable: boolean;
    /** What the copy does not offer (A15.7): toolbox categories by id, block types, breadboard part types. */
    hidden?: { categories: string[]; blocks: string[]; breadboard: string[] };
}

/** What there is to leave out of a copy (A15.7): the project's toolbox and its scenario's parts. */
export interface LessonChoices {
    categories: { id: string; name: string; blocks: { type: string; label: string }[] }[];
    parts: { name: string; label: string }[];
}

export interface ShareProjectOptions {
    /** The project's share link as it is now; "" while it is not shared. */
    url: string;
    /** What is fixed in the copies as it is now; null: nothing. */
    starter?: StarterChoice | null;
    choices?: LessonChoices;
    /**
     * Switches the link on or off at the server, and keeps what is fixed in the copies: the link
     * after it ("" when off). Rejects when it failed.
     */
    change(shared: boolean, starter: StarterChoice | null): Promise<string>;
    /** The automatic checks that go along with the copies (A15.16): how many there are, and what opens them. */
    checks?: { count: number; edit(): void };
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
    @property({ attribute: false }) choices: LessonChoices = { categories: [], parts: [] };
    @property({ attribute: false }) checks: ShareProjectOptions["checks"] | null = null;
    /** The category whose blocks are listed; "" when none is. */
    @state() private openCategory = "";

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
    private choose(part: string | null, on: boolean): Promise<void> {
        const parts = new Set(this.starter?.parts ?? []);
        let unlockable = this.starter?.unlockable ?? false;
        if (part === null) {
            unlockable = on;
        } else if (on) {
            parts.add(part);
        } else {
            parts.delete(part);
        }
        return this.keep({ parts: [...parts], unlockable, hidden: this.starter?.hidden });
    }

    /** A tick box of "what the copy offers": off hides a category, a block or a breadboard part. */
    private offer(kind: "categories" | "blocks" | "breadboard", names: string[], offered: boolean): Promise<void> {
        const hidden = { categories: [...(this.starter?.hidden?.categories ?? [])], blocks: [...(this.starter?.hidden?.blocks ?? [])], breadboard: [...(this.starter?.hidden?.breadboard ?? [])] };
        hidden[kind] = offered ? hidden[kind].filter((name) => !names.includes(name)) : [...new Set([...hidden[kind], ...names])];
        if (kind === "categories" && offered) {
            // A category that is offered again is offered whole.
            const blocks = this.choices.categories.filter((category) => names.includes(category.id)).flatMap((category) => category.blocks.map((block) => block.type));
            hidden.blocks = hidden.blocks.filter((type) => !blocks.includes(type));
        }
        return this.keep({ parts: this.starter?.parts ?? [], unlockable: this.starter?.unlockable ?? false, hidden });
    }

    /** Takes over a choice and keeps it at the server; a choice of nothing is no choice. */
    private async keep(next: StarterChoice): Promise<void> {
        const before = this.starter;
        const hides = !!next.hidden && next.hidden.categories.length + next.hidden.blocks.length + next.hidden.breadboard.length > 0;
        this.starter = next.parts.length > 0 || hides ? { parts: next.parts, unlockable: next.unlockable, ...(hides ? { hidden: next.hidden } : {}) } : null;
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
            </details>
        `;
    }

    /** What the copy offers (A15.7): the toolbox's categories, each openable to its blocks, and the breadboard's parts. */
    private renderOffer(): TemplateResult | typeof nothing {
        const { categories, parts } = this.choices;
        if (categories.length === 0 && parts.length === 0) {
            return nothing;
        }
        const hidden = this.starter?.hidden ?? { categories: [], blocks: [], breadboard: [] };
        const left = (category: LessonChoices["categories"][number]): number =>
            hidden.categories.includes(category.id) ? category.blocks.length || 1 : category.blocks.filter((block) => hidden.blocks.includes(block.type)).length;
        const count = categories.filter((category) => left(category) > 0).length + parts.filter((part) => hidden.breadboard.includes(part.name)).length;
        return html`
            <details id="share_offer" ?open=${count > 0}>
                <summary>${count > 0 ? msg(str`Left out of the copy: ${count}`) : msg("Choose what the copy offers")}</summary>
                <p class="small">${msg("Untick what the copy should not offer: a lesson with fewer blocks to choose from. Blocks and parts that are in the project already stay.")}</p>
                ${categories.length > 0 ? html`<p class="group">${msg("Blocks")}</p>` : nothing}
                ${categories.map((category) => {
                    const whole = hidden.categories.includes(category.id);
                    const some = !whole && left(category) > 0 && left(category) < category.blocks.length;
                    const all = !whole && category.blocks.length > 0 && left(category) === category.blocks.length;
                    const open = this.openCategory === category.id;
                    return html`
                        <div class="category">
                            <label><input type="checkbox" data-category=${category.id} .checked=${!whole && !all} .indeterminate=${some}
                                @change=${(event: Event) => this.offer("categories", [category.id], (event.target as HTMLInputElement).checked)} />${category.name}</label>
                            ${category.blocks.length > 1
                                ? html`<button class="open" data-open=${category.id} aria-expanded=${open ? "true" : "false"} ?disabled=${whole}
                                      title=${msg(str`The blocks of ${category.name}`)}
                                      @click=${() => (this.openCategory = open ? "" : category.id)}>
                                      <span class="sr-only">${msg(str`The blocks of ${category.name}`)}</span>${some ? html`<span class="some">${category.blocks.length - left(category)}/${category.blocks.length}</span>` : nothing}<span class="arrow" aria-hidden="true">${open ? "▾" : "▸"}</span>
                                  </button>`
                                : nothing}
                        </div>
                        ${open && !whole
                            ? html`<div class="blocks" role="group" aria-label=${msg(str`The blocks of ${category.name}`)}>
                                  ${category.blocks.map(
                                      (block) => html`<label><input type="checkbox" data-block=${block.type} .checked=${!hidden.blocks.includes(block.type)}
                                          @change=${(event: Event) => this.offer("blocks", [block.type], (event.target as HTMLInputElement).checked)} />${block.label}</label>`
                                  )}
                              </div>`
                            : nothing}
                    `;
                })}
                ${parts.length > 0 ? html`<p class="group">${msg("Breadboard parts")}</p>` : nothing}
                <div class="parts">
                    ${parts.map(
                        (part) => html`<label><input type="checkbox" data-breadboard=${part.name} .checked=${!hidden.breadboard.includes(part.name)}
                            @change=${(event: Event) => this.offer("breadboard", [part.name], (event.target as HTMLInputElement).checked)} />${part.label}</label>`
                    )}
                </div>
            </details>
        `;
    }

    /** One permission for all of the above: whether the copy's user may take it away. */
    private renderUnlock(): TemplateResult {
        return html`<label class="unlock"><input type="checkbox" id="share_unlockable" .checked=${this.starter?.unlockable ?? false} ?disabled=${this.starter === null}
            @change=${(event: Event) => this.choose(null, (event.target as HTMLInputElement).checked)} />${msg("Who works in the copy may make everything editable again")}</label>`;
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
            ${this.renderStarter()} ${this.renderOffer()} ${this.renderUnlock()}
            ${this.checks ? html`
                <p id="share_checks" class="small">${this.checks.count === 0
                    ? msg("Automatic checks in the copy: none. With checks, whoever works in a copy can test the own program against what you wrote down.")
                    : this.checks.count === 1 ? msg("Automatic checks in the copy: 1.") : msg(str`Automatic checks in the copy: ${this.checks.count}.`)}
                    <vaadin-button id="share_checks_edit" theme="tertiary small" @click=${() => this.checks?.edit()}>${this.checks.count === 0 ? msg("Write checks…") : msg("Change the checks…")}</vaadin-button></p>` : nothing}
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
        label {
            display: flex;
            align-items: flex-start;
            gap: var(--dwengo-space-s, 8px);
            padding: 3px 0;
        }
        label.unlock {
            margin: var(--dwengo-space-m, 12px) var(--dwengo-space-m, 12px) 0;
        }
        .group {
            margin: var(--dwengo-space-s, 8px) 0 2px;
            font-weight: 500;
        }
        .category {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: var(--dwengo-space-s, 8px);
        }
        .category label {
            flex: 1 1 auto;
        }
        .open {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            min-width: 2rem;
            min-height: 1.75rem;
            padding: 0 6px;
            border: 0;
            border-radius: var(--dwengo-radius-m, 8px);
            background: none;
            color: var(--dwengo-text-secondary, #56614b);
            font: inherit;
            font-size: var(--dwengo-font-size-s, 0.875rem);
            cursor: pointer;
        }
        .open:hover:not(:disabled),
        .open:focus-visible {
            background: var(--dwengo-green-light, #eef6e6);
            outline: none;
        }
        .open:disabled {
            opacity: 0.4;
            cursor: default;
        }
        .sr-only {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip-path: inset(50%);
            white-space: nowrap;
        }
        .open {
            position: relative;
        }
        .blocks {
            max-height: 14rem;
            overflow-y: auto;
            margin: 0 0 var(--dwengo-space-s, 8px) 1.6rem;
            padding-left: var(--dwengo-space-s, 8px);
            border-left: 2px solid var(--dwengo-border, #d7ddd1);
            font-size: var(--dwengo-font-size-s, 0.875rem);
        }
        .parts {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            column-gap: var(--dwengo-space-m, 12px);
        }
        input[type="checkbox"] {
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
    // The checks open in a dialog of their own: this one closes first.
    const checks = options.checks ? { count: options.checks.count, edit: () => { dialog.close(); options.checks?.edit(); } } : null;
    const dialog = showDialog({
        id: "share-dialog",
        title: msg("Share this project"),
        width: "34rem",
        buttons: [{ label: msg("Close"), value: "close", theme: "tertiary" }],
        body: html`<dwengo-share-panel .url=${options.url} .starter=${options.starter ?? null} .choices=${options.choices ?? { categories: [], parts: [] }} .change=${options.change} .checks=${checks}></dwengo-share-panel>`,
    });
}
