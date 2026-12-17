/**
 * "Versions…" (REFACTORING_PLAN.md A15.15): the earlier versions of a project as a timeline, each
 * with its moment and its size, to open read-only in a new tab. For the owner of a project, and
 * for a teacher on handed-in work (the versions up to the hand-in). The IDE opens the dialog with
 * window.DwengoUI.showVersions and asks the server; this file only shows.
 */
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { localized, msg, str } from "@lit/localize";
import { showDialog } from "../util/dialog";
import { moment } from "../assignments/assignment_text";
import type { VersionList, VersionSize } from "../../../../../../shared/types/project_version";

export interface ShowVersionsOptions {
    /** The project's name, for the dialog's title. */
    name: string;
    /** The owner's own project (true) or handed-in work a teacher has open (false). */
    own: boolean;
    /** Asks the server for the versions. Rejects when that failed. */
    load(): Promise<VersionList>;
    /** The address that opens a version in the editor. */
    href(uuid: string): string;
}

declare global {
    interface HTMLElementTagNameMap {
        "dwengo-versions-panel": VersionsPanel;
    }
}

/** "12 blocks, 3 parts and 4 wires on the breadboard", or the lines of a project of code. */
export function sizeText(size: VersionSize): string {
    const work = size.codeLines > 0
        ? (size.codeLines === 1 ? msg("1 line of code") : msg(str`${size.codeLines} lines of code`))
        : (size.blocks === 1 ? msg("1 block") : msg(str`${size.blocks} blocks`));
    const onBoard = size.parts + size.wires;
    return onBoard > 0 ? `${work}, ${onBoard === 1 ? msg("1 part or wire on the breadboard") : msg(str`${onBoard} parts and wires on the breadboard`)}` : work;
}

@localized()
@customElement("dwengo-versions-panel")
export class VersionsPanel extends LitElement {
    @property({ attribute: false }) options: ShowVersionsOptions | null = null;

    @state() private list: VersionList | null = null;
    @state() private failed = false;

    protected async firstUpdated(): Promise<void> {
        try {
            this.list = (await this.options?.load()) ?? null;
        } catch {
            this.failed = true;
        }
    }

    protected render() {
        const options = this.options;
        if (!options) {
            return nothing;
        }
        if (this.failed) {
            return html`<p id="versions_failed" role="alert">${msg("The versions could not be read. Check your connection and try again.")}</p>`;
        }
        if (!this.list) {
            return html`<p role="status">${msg("Loading…")}</p>`;
        }
        const { versions, current } = this.list;
        return html`
            <p id="versions_about" class="aside">${options.own
                ? msg("While you work, a version of this project is kept at most every 10 minutes, 50 in all, and one each time you hand in. Only you see them; of work you hand in, your teacher sees the versions up to that moment. They are deleted with the project.")
                : msg("The versions of this project up to the moment it was handed in: one at most every 10 minutes of work. What the pupil did since is not shown.")}</p>
            ${versions.length === 0
                ? html`<p id="versions_none">${options.own
                      ? msg("There are no earlier versions yet. The first one is kept at your next save.")
                      : msg("There are no earlier versions of this work.")}</p>`
                : html`
                    <table id="versions_table">
                        <thead>
                            <tr><th scope="col">${msg("Saved")}</th><th scope="col">${msg("Size")}</th><th scope="col"><span class="sr-only">${msg("Open")}</span></th></tr>
                        </thead>
                        <tbody>
                            ${current ? html`<tr class="now"><td>${msg("Now")}</td><td>${sizeText(current.size)}</td><td></td></tr>` : nothing}
                            ${versions.map((version) => html`
                                <tr>
                                    <td>${moment(version.savedAt)}${version.handedIn ? html`<br><span class="mark">${msg("handed in")}</span>` : nothing}</td>
                                    <td>${sizeText(version.size)}</td>
                                    <td><a class="open" target="_blank" rel="noopener" href=${options.href(version.uuid)}>${msg("Open")}<span class="sr-only"> ${msg(str`the version of ${moment(version.savedAt)}`)}</span></a></td>
                                </tr>`)}
                        </tbody>
                    </table>
                    <p class="aside">${options.own
                        ? msg("A version opens in a new tab, where you can look at it and go back to it.")
                        : msg("A version opens in a new tab. Nothing you do there changes the pupil's work.")}</p>`}`;
    }

    static styles = css`
        :host {
            display: block;
        }
        p {
            margin: 0 0 0.75rem;
        }
        .aside {
            color: #555;
            font-size: 0.875rem;
        }
        table {
            width: 100%;
            border-collapse: collapse;
            margin: 0 0 0.75rem;
        }
        th,
        td {
            padding: 0.4rem 0.5rem;
            border-bottom: 1px solid #ddd;
            text-align: start;
            vertical-align: top;
        }
        th {
            font-size: 0.875rem;
            font-weight: 500;
            color: #444;
        }
        tr.now td {
            color: #555;
        }
        .mark {
            display: inline-block;
            padding: 0 0.4rem;
            border-radius: 999px;
            background: #e6f2dc;
            color: #23490d;
            font-size: 0.8125rem;
        }
        [role="alert"] {
            color: #a1260d;
        }
        .sr-only {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip-path: inset(50%);
            white-space: nowrap;
        }
        table,
        td {
            position: relative;
        }
    `;
}

/** Opens the dialog with the versions of a project. */
export function showVersions(options: ShowVersionsOptions) {
    const panel = document.createElement("dwengo-versions-panel");
    panel.options = options;
    return showDialog({
        id: "versions_dialog",
        title: `${msg("Versions")}: ${options.name}`,
        width: "36rem",
        body: panel,
        buttons: [{ label: msg("Close"), value: "close", theme: "tertiary" }],
    });
}
