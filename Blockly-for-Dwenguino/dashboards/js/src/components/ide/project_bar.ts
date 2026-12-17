/**
 * <dwengo-project-bar>: the project of this editor window, in the IDE's header (REFACTORING_PLAN.md
 * A11.2): its name, where it is kept, and a menu with what can be done with it.
 *
 * The IDE (DwenguinoIDE/js/src/dwenguino_blockly.js) sets the properties and does the work: the
 * element only fires "project-action" with {action}.
 */
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state, query } from "lit/decorators.js";
import { localized, msg, str } from "@lit/localize";
import { deadlineText, moment, stateText } from "../assignments/assignment_text";
import { handInState, type AssignmentForPupil, type HandInShown } from "../../../../../../shared/types/assignment";
import type { VersionShown } from "../../../../../../shared/types/project_version";

/** Where the project stands (SaveStatus in DwenguinoIDE/js/src/project/project_saver.ts). */
export type ProjectStatus = "saved" | "saving" | "failed" | "conflict" | "draft" | "notYours";

export type ProjectAction = "new" | "open" | "save" | "save-copy" | "rename" | "download" | "open-file" | "export" | "picture" | "share" | "unlock" | "handin" | "feedback" | "versions" | "restore" | "checks" | "presentation";

declare global {
    interface HTMLElementTagNameMap {
        "dwengo-project-bar": ProjectBar;
    }
}

// @localized() under @customElement: decorators run from the bottom up, and the element is already
// in the page when it is defined. The other way round it is created before it listens to the locale.
@customElement("dwengo-project-bar")
@localized()
export class ProjectBar extends LitElement {
    /** The project's name; "" for a project without one. */
    @property() name = "";
    @property() status: ProjectStatus = "draft";
    /** Why saving failed, shown with the status "failed". */
    @property() detail = "";
    @property({ type: Boolean, attribute: "logged-in" }) loggedIn = false;
    /** The view that is shown, "blocks" or "text": what "Export" gives. */
    @property() view = "blocks";
    /** Whether presentation mode is on (A15.4): the tick of its menu entry. */
    @property({ type: Boolean }) presenting = false;
    /** The names of what is fixed in the project (a copy of a starter project, A15.6): the menu says so. */
    @property({ attribute: false }) fixedParts: string[] = [];
    /** Whether the user may take away what is fixed: the menu then has an entry for it. */
    @property({ type: Boolean }) unlockable = false;
    /** The assignment this project was started for (A15.10); null for every other project. */
    @property({ attribute: false }) assignment: AssignmentForPupil | null = null;
    /** Set when this is what a pupil handed in, opened by the teacher (A15.11). */
    @property({ attribute: false }) handIn: HandInShown | null = null;
    /** The automatic checks of the project (A15.16): how many, and whether they came with a copy. Null without any. */
    @property({ attribute: false }) checks: { count: number; given: boolean } | null = null;
    /** Set when this is an earlier version of a project (A15.15), opened to look at. */
    @property({ attribute: false }) version: VersionShown | null = null;

    @state() private menuOpen = false;
    @state() private flashing = false;

    @query("#project-button") private button?: HTMLElement;
    @query("#project-menu") private menu?: HTMLElement;

    private flashTimer?: number;

    /** The name as shown: a project without a name is "Untitled project". */
    get displayName(): string {
        return this.name || msg("Untitled project");
    }

    /** Draws the eye to the status for a moment, after a save the user asked for. */
    flash(): void {
        window.clearTimeout(this.flashTimer);
        this.flashing = true;
        this.flashTimer = window.setTimeout(() => (this.flashing = false), 1600);
    }

    connectedCallback(): void {
        super.connectedCallback();
        document.addEventListener("pointerdown", this.onDocumentPointerDown);
    }

    disconnectedCallback(): void {
        document.removeEventListener("pointerdown", this.onDocumentPointerDown);
        window.clearTimeout(this.flashTimer);
        super.disconnectedCallback();
    }

    private statusInfo(): { icon: string; text: string; tooltip: string } {
        switch (this.status) {
            case "saved":
                return { icon: "cloud_done", text: msg("Saved in your account"), tooltip: msg("Every change is saved in your account by itself.") };
            case "saving":
                return { icon: "cloud_sync", text: msg("Saving…"), tooltip: msg("Your changes are being saved in your account.") };
            case "failed":
                return { icon: "cloud_off", text: msg("Not saved"), tooltip: this.detail || msg("Your last changes are not saved in your account.") };
            case "conflict":
                return {
                    icon: "sync_problem",
                    text: msg("Changed in another window"),
                    tooltip: msg("This project was saved from another window or device. Nothing is saved from this window until you choose which version to keep: choose “Save” in the project menu."),
                };
            case "notYours":
                if (this.version) {
                    return {
                        icon: "history",
                        text: msg("Earlier version"),
                        tooltip: this.version.own
                            ? msg("This is an earlier version of your project. Your changes here are not saved. Choose “Go back to this version” in the project menu to work on from it.")
                            : msg("This is an earlier version of the pupil's work. Your changes are not saved and the pupil does not see them."),
                    };
                }
                if (this.handIn) {
                    return {
                        icon: "visibility",
                        text: msg("Handed-in work"),
                        tooltip: msg("This is the copy the pupil handed in. Your changes are not saved and the pupil does not see them. Choose “Save a copy” in the project menu to keep them in your own account."),
                    };
                }
                return {
                    icon: "visibility",
                    text: msg("Someone else's project"),
                    tooltip: msg("Your changes are not saved. Choose “Save a copy” in the project menu to keep them in your own account."),
                };
            default:
                return {
                    icon: "computer",
                    text: msg("Only in this browser"),
                    tooltip: this.loggedIn
                        ? msg("This project is only kept in this browser, until 30 days after your last change. Choose “Save in your account” in the project menu to keep it.")
                        : msg("This project is only kept in this browser, until 30 days after your last change. Log in to save it in your account."),
                };
        }
    }

    /** The note in the header of a project of an assignment: short, the menu and the dialog say more. */
    private assignmentNote(): string {
        const assignment = this.assignment!;
        const unread = !!assignment.feedback && !assignment.feedback.read;
        switch (handInState(assignment)) {
            case "toImprove":
                return msg("To improve: see the feedback");
            case "handedIn":
                return unread ? msg("Handed in – new feedback") : msg("Handed in");
            case "handedInLate":
                return msg("Handed in late");
            case "overdue":
                return msg("Deadline passed");
            default:
                return deadlineText(assignment) || msg("Assignment");
        }
    }

    /** The menu's entries for this project; null is a line between groups. */
    private actions(): ({ action: ProjectAction; icon: string; label: string; checked?: boolean } | null)[] {
        const own = this.status !== "notYours";
        const inAccount = this.status === "saved" || this.status === "saving" || this.status === "failed" || this.status === "conflict";
        return [
            { action: "new" as const, icon: "add", label: msg("New project") },
            { action: "open" as const, icon: "folder_open", label: msg("Open project…") },
            null,
            this.loggedIn && inAccount ? { action: "save" as const, icon: "save", label: msg("Save") } : undefined,
            this.loggedIn && this.status === "draft" ? { action: "save" as const, icon: "cloud_upload", label: msg("Save in your account…") } : undefined,
            this.loggedIn && (inAccount || !own) ? { action: "save-copy" as const, icon: "file_copy", label: msg("Save a copy…") } : undefined,
            own ? { action: "rename" as const, icon: "edit", label: msg("Rename…") } : undefined,
            // Only a project of an assignment has this entry (A15.10).
            this.assignment && own && inAccount ? { action: "handin" as const, icon: "assignment_turned_in", label: msg("Assignment: hand in…") } : undefined,
            // Only handed-in work a teacher has open has this one (A15.12).
            this.handIn ? { action: "feedback" as const, icon: "rate_review", label: msg("Feedback…") } : undefined,
            // Only a project with automatic checks has this entry (A15.16); they are written from "Share…".
            // "My work" is for the one who makes the copy, not for a teacher who looks at handed-in work.
            this.checks ? { action: "checks" as const, icon: "checklist", label: this.checks.given && !this.handIn ? msg("Check my work…") : msg("Checks…") } : undefined,
            // Earlier versions (A15.15): of a project in one's own account, and of handed-in work.
            (own && inAccount) || this.handIn ? { action: "versions" as const, icon: "history", label: msg("Versions…") } : undefined,
            this.version?.own ? { action: "restore" as const, icon: "restore", label: msg("Go back to this version…") } : undefined,
            null,
            { action: "download" as const, icon: "download", label: msg("Download project") },
            { action: "open-file" as const, icon: "upload_file", label: msg("Open a file…") },
            this.view === "text"
                ? { action: "export" as const, icon: "code", label: msg("Export this code file") }
                : { action: "export" as const, icon: "extension", label: msg("Export the blocks (blocks.xml)") },
            { action: "picture" as const, icon: "image", label: msg("Save as picture or print…") },
            // A link to the project (A15.5): of a project in one's own account only.
            own && inAccount ? { action: "share" as const, icon: "link", label: msg("Share…") } : undefined,
            this.fixedParts.length > 0 && this.unlockable ? { action: "unlock" as const, icon: "lock_open", label: msg("Make everything editable…") } : undefined,
            null,
            // Not of the project, but of showing it: here because this menu is on every screen.
            { action: "presentation" as const, icon: this.presenting ? "check_box" : "check_box_outline_blank", label: msg("Presentation mode"), checked: this.presenting },
        ].filter((entry) => entry !== undefined);
    }

    // The project menu: a menu button (WAI-ARIA APG), as the Examples menu of the code view.

    private async openMenu(focus: "first" | "last" = "first"): Promise<void> {
        this.menuOpen = true;
        await this.updateComplete;
        const items = this.menuItems();
        (focus === "first" ? items[0] : items[items.length - 1])?.focus();
    }

    private closeMenu(returnFocus: boolean): void {
        this.menuOpen = false;
        if (returnFocus) {
            this.button?.focus();
        }
    }

    private menuItems(): HTMLElement[] {
        return Array.from(this.menu?.querySelectorAll<HTMLElement>("[role^=menuitem]") ?? []);
    }

    private onButtonKey(event: KeyboardEvent): void {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            this.openMenu(event.key === "ArrowDown" ? "first" : "last");
        }
    }

    private onMenuKey(event: KeyboardEvent): void {
        const items = this.menuItems();
        const index = items.indexOf(this.renderRoot.querySelector<HTMLElement>("[role^=menuitem]:focus") ?? items[0]);
        const moves: Record<string, number> = {
            ArrowDown: (index + 1) % items.length,
            ArrowUp: (index - 1 + items.length) % items.length,
            Home: 0,
            End: items.length - 1,
        };
        if (event.key in moves) {
            event.preventDefault();
            items[moves[event.key]]?.focus();
        } else if (event.key === "Escape") {
            event.preventDefault();
            this.closeMenu(true);
        } else if (event.key === "Tab") {
            this.closeMenu(false);
        }
    }

    private onDocumentPointerDown = (event: PointerEvent): void => {
        if (this.menuOpen && !event.composedPath().some((node) => node === this.menu || node === this.button)) {
            this.closeMenu(false);
        }
    };

    private choose(action: ProjectAction): void {
        this.closeMenu(false);
        this.dispatchEvent(new CustomEvent<{ action: ProjectAction }>("project-action", { detail: { action }, bubbles: true, composed: true }));
    }

    render() {
        const status = this.statusInfo();
        return html`
            <span class="menu-anchor">
                <button
                    id="project-button"
                    class="name"
                    aria-haspopup="menu"
                    aria-expanded=${String(this.menuOpen)}
                    aria-controls="project-menu"
                    title=${`${this.displayName} – ${msg("Project menu")}`}
                    @click=${() => (this.menuOpen ? this.closeMenu(false) : this.openMenu())}
                    @keydown=${this.onButtonKey}
                >
                    <span class="icon narrow-only ${this.status}" aria-hidden="true">${status.icon}</span
                    ><span class="sr-only">${msg("Project:")} </span><span class="name-text">${this.displayName}</span
                    ><span class="icon arrow" aria-hidden="true">arrow_drop_down</span>
                </button>
                <div id="project-menu" class="menu" role="menu" aria-label=${msg("Project menu")} ?hidden=${!this.menuOpen} @keydown=${this.onMenuKey}>
                    <p class="summary narrow-only"><strong>${this.displayName}</strong><span class=${this.status}>${status.text}</span></p>
                    ${this.fixedParts.length > 0
                        ? html`<p class="fixed" id="project-fixed"><span class="icon" aria-hidden="true">lock</span><span>${msg(str`Fixed in this project: ${this.fixedParts.join(", ")}.`)}</span></p>`
                        : nothing}
                    ${this.handIn
                        ? html`<p class="fixed" id="project-handin"><span class="icon" aria-hidden="true">task_alt</span><span>${msg(str`Work of ${this.handIn.student} for “${this.handIn.assignment}”.`)} ${this.handIn.late
                              ? msg(str`Handed in late, on ${moment(this.handIn.handedInAt)}`)
                              : msg(str`Handed in on ${moment(this.handIn.handedInAt)}`)}</span></p>`
                        : nothing}
                    ${this.assignment
                        ? html`<p class="fixed" id="project-assignment"><span class="icon" aria-hidden="true">assignment</span><span>${msg("Assignment:")} ${this.assignment.name}. ${stateText(this.assignment)}</span></p>`
                        : nothing}
                    ${this.actions().map((entry) =>
                        entry === null
                            ? html`<hr />`
                            : html`<button role=${entry.checked === undefined ? "menuitem" : "menuitemcheckbox"} aria-checked=${entry.checked === undefined ? nothing : String(entry.checked)}
                                  title=${entry.action === "presentation" ? msg("Everything larger, for showing on a projector") : nothing}
                                  tabindex="-1" data-action=${entry.action} @click=${() => this.choose(entry.action)}>
                                  <span class="icon" aria-hidden="true">${entry.icon}</span>${entry.label}
                              </button>`
                    )}
                    ${this.loggedIn ? nothing : html`<p class="hint">${msg("Log in to save projects in your account and open them again.")}</p>`}
                </div>
            </span>
            <span class="second-line">
            <span id="status" class="status ${this.status} ${this.flashing ? "flash" : ""}" role="status" title=${status.tooltip}>
                <span class="icon" aria-hidden="true">${status.icon}</span><span class="status-text">${status.text}</span>
            </span>
            ${this.version
                ? html`<span id="version-note" class="assignment-note">
                      <span class="icon" aria-hidden="true">schedule</span><span class="status-text">${msg(str`As it was on ${moment(this.version.savedAt)}`)}</span>
                  </span>`
                : nothing}
            ${this.handIn
                ? html`<span id="handin-note" class="assignment-note ${this.handIn.late ? "handedInLate" : "handedIn"}">
                      <span class="icon" aria-hidden="true">task_alt</span><span class="status-text">${this.handIn.late
                          ? msg(str`Handed in late, on ${moment(this.handIn.handedInAt)}`)
                          : msg(str`Handed in on ${moment(this.handIn.handedInAt)}`)}${this.handIn.feedback
                          ? html` – ${this.handIn.feedback.current ? msg("feedback given") : msg("handed in again since your feedback")}` : nothing}</span>
                  </span>`
                : nothing}
            ${this.assignment
                ? html`<span id="assignment-note" class="assignment-note ${handInState(this.assignment)}" title=${`${msg("Assignment:")} ${this.assignment.name}`}>
                      <span class="icon" aria-hidden="true">${this.assignment.handedInAt ? "task_alt" : "assignment"}</span><span class="status-text">${this.assignmentNote()}</span>
                  </span>`
                : nothing}
            </span>
        `;
    }

    static styles = css`
        /* Two lines: the name (the menu button) above, where the project is kept below. */
        :host {
            display: inline-flex;
            flex-direction: column;
            justify-content: center;
            min-width: 0;
            color: var(--dwengo-text, #1e2b11);
            font-family: var(--dwengo-font, sans-serif);
            font-size: var(--dwengo-font-size-s, 0.875rem);
            line-height: 1.2;
        }
        [hidden] {
            display: none !important;
        }
        .icon {
            font-family: "Material Symbols Outlined";
            font-weight: normal;
            font-style: normal;
            font-size: 20px;
            line-height: 1;
            letter-spacing: normal;
            text-transform: none;
            white-space: nowrap;
            direction: ltr;
            -webkit-font-feature-settings: "liga";
            font-feature-settings: "liga";
            -webkit-font-smoothing: antialiased;
        }
        .sr-only {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip-path: inset(50%);
            white-space: nowrap;
        }
        .menu-anchor {
            position: relative;
            display: inline-flex;
            min-width: 0;
        }
        .name {
            display: inline-flex;
            align-items: center;
            min-width: 0;
            max-width: 18rem;
            min-height: 26px;
            padding: 0 0 0 var(--dwengo-space-s, 8px);
            border: 1px solid transparent;
            border-radius: var(--dwengo-radius-m, 8px);
            background: none;
            color: inherit;
            font: inherit;
            font-weight: 600;
            cursor: pointer;
        }
        .name:hover,
        .name[aria-expanded="true"] {
            background: var(--dwengo-surface-sunken, #eef1ea);
        }
        .name:focus-visible {
            outline: none;
            box-shadow: var(--dwengo-focus-ring, 0 0 0 2px #4e7d24);
        }
        .name-text {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .menu {
            position: absolute;
            z-index: 10;
            top: calc(100% + 4px);
            inset-inline-start: 0;
            min-width: 16rem;
            max-width: calc(100vw - 1rem);
            max-height: min(28rem, 70vh);
            overflow-y: auto;
            padding: var(--dwengo-space-xs, 4px) 0;
            background: var(--dwengo-surface, #fff);
            border: 1px solid var(--dwengo-border, #d7ddd1);
            border-radius: var(--dwengo-radius-m, 8px);
            box-shadow: var(--dwengo-shadow-m, 0 4px 12px rgb(0 0 0 / 0.16));
        }
        .menu [role^="menuitem"] {
            display: flex;
            align-items: center;
            gap: var(--dwengo-space-m, 12px);
            width: 100%;
            min-height: var(--dwengo-touch-target, 44px);
            padding: 0 var(--dwengo-space-l, 16px);
            border: none;
            background: none;
            color: var(--dwengo-text, #1e2b11);
            font: inherit;
            text-align: start;
            white-space: nowrap;
            cursor: pointer;
        }
        .menu [role^="menuitem"] .icon {
            color: var(--dwengo-text-secondary, #56614b);
        }
        .menu [role^="menuitem"]:hover,
        .menu [role^="menuitem"]:focus {
            background: var(--dwengo-green-light, #eef6e6);
            outline: none;
        }
        .menu [role^="menuitem"]:focus-visible {
            box-shadow: inset 0 0 0 2px var(--dwengo-primary, #4e7d24);
        }
        .menu hr {
            margin: var(--dwengo-space-xs, 4px) 0;
            border: none;
            border-top: 1px solid var(--dwengo-border, #d7ddd1);
        }
        .menu .hint {
            max-width: 16rem;
            margin: 0;
            padding: var(--dwengo-space-s, 8px) var(--dwengo-space-l, 16px);
            border-top: 1px solid var(--dwengo-border, #d7ddd1);
            color: var(--dwengo-text-secondary, #56614b);
            white-space: normal;
        }
        .status {
            display: inline-flex;
            align-items: center;
            gap: var(--dwengo-space-xs, 4px);
            align-self: flex-start;
            max-width: 100%;
            padding: 1px var(--dwengo-space-s, 8px);
            border-radius: 999px;
            color: var(--dwengo-text-secondary, #56614b);
            font-size: var(--dwengo-font-size-xs, 0.75rem);
            white-space: nowrap;
            transition: background-color 0.3s, color 0.3s;
        }
        .status .icon,
        .assignment-note .icon {
            font-size: 16px;
        }
        /* Where the project is kept and, for a project of an assignment, where the pupil stands. */
        .second-line {
            display: flex;
            align-items: center;
            min-width: 0;
            max-width: 100%;
        }
        .assignment-note {
            display: inline-flex;
            flex: none;
            align-items: center;
            gap: var(--dwengo-space-xs, 4px);
            padding: 1px var(--dwengo-space-s, 8px);
            border-inline-start: 1px solid var(--dwengo-border, #d7ddd1);
            color: var(--dwengo-text-secondary, #56614b);
            font-size: var(--dwengo-font-size-xs, 0.75rem);
            white-space: nowrap;
        }
        .assignment-note.handedIn {
            color: var(--dwengo-primary, #4e7d24);
        }
        .assignment-note.overdue,
        .assignment-note.toImprove,
        .assignment-note.handedInLate {
            color: var(--dwengo-warning-text, #6b4e00);
        }
        .status {
            flex: 0 1 auto;
            min-width: 0;
        }
        .status-text {
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .status.flash {
            background: var(--dwengo-green-light, #eef6e6);
            color: var(--dwengo-primary, #4e7d24);
        }
        .status.failed.flash,
        .status.conflict.flash {
            background: var(--dwengo-error-bg, #fbe7e7);
            color: var(--dwengo-error, #c62828);
        }
        .menu .fixed {
            display: flex;
            gap: var(--dwengo-space-s, 8px);
            max-width: 18rem;
            margin: 0;
            padding: var(--dwengo-space-s, 8px) var(--dwengo-space-l, 16px);
            border-bottom: 1px solid var(--dwengo-border, #d7ddd1);
            color: var(--dwengo-text-secondary, #56614b);
            font-size: var(--dwengo-font-size-s, 0.875rem);
            white-space: normal;
        }
        .menu .fixed .icon {
            flex: none;
            font-size: 18px;
        }
        .narrow-only {
            display: none;
        }
        .draft,
        .notYours {
            color: var(--dwengo-warning-text, #6b4e00);
        }
        .failed,
        .conflict {
            color: var(--dwengo-error, #c62828);
        }
        /* A phone: one button with the status icon; the menu starts with the name and the status. */
        @media (max-width: 599.98px) {
            .narrow-only {
                display: revert;
            }
            .name {
                min-width: 28px;
                min-height: 36px;
                padding: 0;
                justify-content: center;
            }
            .name-text,
            .arrow,
            .second-line {
                display: none;
            }
            .menu {
                position: fixed;
                top: calc(var(--dwengo-header-height, 56px) + 4px);
                inset-inline: var(--dwengo-space-s, 8px);
                min-width: 0;
                max-width: none;
            }
            .menu .summary {
                display: flex;
                flex-direction: column;
                gap: 2px;
                margin: 0;
                padding: var(--dwengo-space-s, 8px) var(--dwengo-space-l, 16px);
                border-bottom: 1px solid var(--dwengo-border, #d7ddd1);
            }
            .menu .summary strong {
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }
            .menu .hint {
                max-width: none;
            }
        }
        @media (prefers-reduced-motion: reduce) {
            .status {
                transition: none;
            }
        }
    `;
}
