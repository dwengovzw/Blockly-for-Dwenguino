/**
 * The download of all handed-in work of an assignment as one zip file (REFACTORING_PLAN.md
 * A15.14): per pupil the project file and, when asked for, a picture of it, and the class list
 * as CSV. Everything is put together in the teacher's browser.
 *
 * A picture is made by the editor itself: the handed-in work is opened in a frame that is not
 * shown, with `picture=1` in its address, and the editor gives the picture back as a message
 * (`pictureForOverview` in dwenguino_blockly.js).
 */
import { LitElement, css, html, nothing, type CSSResultGroup } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { localized, msg, str } from "@lit/localize";
import "@vaadin/button";
import { showDialog } from "../util/dialog";
import { getLocale } from "../../localization/localization";
import type { HandedInWork } from "../../../../../../shared/types/assignment";
import { toProjectFile } from "../../../../../DwenguinoIDE/js/src/project/project_file";
import { csvSeparator, csvText, fileBaseNames, zipFileName } from "./download_model";
import { zip, type ZipEntry } from "./zip";

/** A pupil whose work was handed in. */
export interface PupilWork {
    handIn: string;
    firstname: string;
    lastname: string;
    late: boolean;
}

export interface DownloadOptions {
    /** The assignment's uuid and name. */
    uuid: string;
    name: string;
    /** Who handed in, in the order of the overview. */
    pupils: PupilWork[];
    /** The class list: a row per pupil of the class, given the file name of each hand-in. */
    list(fileOf: Map<string, string>): string[][];
}

/** How long the editor gets to open one project and draw it. */
const PICTURE_TIMEOUT_MS = 45000;

/**
 * The picture of handed-in work, made by the editor in a frame that is not shown; null when
 * there is none (a project of code) or when it did not come in time.
 */
function pictureOf(handIn: string, stopped: () => boolean): Promise<Blob | null> {
    return new Promise((resolve) => {
        const frame = document.createElement("iframe");
        // Not shown and not reachable, but with a size: the editor draws in it as in a window.
        frame.setAttribute("aria-hidden", "true");
        frame.setAttribute("inert", "");
        frame.tabIndex = -1;
        frame.title = "";
        frame.style.cssText = "position: fixed; left: -20000px; top: 0; width: 1400px; height: 900px; border: 0; visibility: hidden;";
        let poll = 0;
        let timer = 0;
        const done = (png: Blob | null) => {
            window.removeEventListener("message", receive);
            window.clearTimeout(timer);
            window.clearInterval(poll);
            frame.remove();
            resolve(png);
        };
        const receive = (event: MessageEvent) => {
            // Only the editor of this site, in this frame, about this work.
            if (event.origin !== window.location.origin || event.source !== frame.contentWindow) {
                return;
            }
            const data = event.data as { type?: unknown; handIn?: unknown; png?: unknown } | null;
            if (data?.type === "dwengo-handin-picture" && data.handIn === handIn) {
                done(data.png instanceof Blob && data.png.type === "image/png" ? data.png : null);
            }
        };
        window.addEventListener("message", receive);
        timer = window.setTimeout(() => done(null), PICTURE_TIMEOUT_MS);
        poll = window.setInterval(() => stopped() && done(null), 200);
        frame.src = `${globalSettings.hostname}/assignment/handedin/${encodeURIComponent(handIn)}?picture=1&lang=${encodeURIComponent(getLocale())}`;
        document.body.append(frame);
    });
}

type Step = "ask" | "busy" | "done" | "failed";

@localized()
@customElement("dwengo-download-all")
export class DownloadAllPanel extends LitElement {
    @property({ attribute: false }) options: DownloadOptions | null = null;

    @state() private step: Step = "ask";
    @state() private pictures = true;
    @state() private progress = "";
    /** Pupils whose picture could not be made. */
    @state() private without: string[] = [];
    private stopped = false;
    private url = "";

    disconnectedCallback(): void {
        super.disconnectedCallback();
        // The dialog is closed: no more pictures, and the file is let go.
        this.stopped = true;
        if (this.url) {
            URL.revokeObjectURL(this.url);
        }
    }

    private async make() {
        const options = this.options;
        if (!options) {
            return;
        }
        this.step = "busy";
        this.stopped = false;
        this.without = [];
        this.progress = msg("Collecting the work…");
        try {
            const response = await fetch(`${globalSettings.hostname}/assignment/work/${encodeURIComponent(options.uuid)}`, { headers: { Accept: "application/json" } });
            if (!response.ok) {
                throw new Error(`work: ${response.status}`);
            }
            const work = (await response.json()) as HandedInWork;
            const contentOf = new Map(work.handIns.map((handIn) => [handIn.uuid, handIn.content]));
            const pupils = options.pupils.filter((pupil) => contentOf.has(pupil.handIn));
            const names = fileBaseNames(pupils, msg("late"));
            const encoder = new TextEncoder();
            const entries: ZipEntry[] = [];
            const fileOf = new Map<string, string>();
            const without: string[] = [];
            for (const [index, pupil] of pupils.entries()) {
                const person = `${pupil.firstname} ${pupil.lastname}`.trim();
                const { name: _own, ...content } = contentOf.get(pupil.handIn) as Record<string, unknown>;
                // The file opens in the editor as a project with the assignment's and the pupil's name.
                entries.push({ name: `${names[index]}.dwengo`, data: encoder.encode(toProjectFile(content as never, `${options.name} – ${person}`)) });
                fileOf.set(pupil.handIn, `${names[index]}.dwengo`);
                if (this.pictures) {
                    this.progress = msg(str`Picture ${index + 1} of ${pupils.length}: ${person}`);
                    const png = await pictureOf(pupil.handIn, () => this.stopped);
                    if (this.stopped) {
                        return;
                    }
                    if (png) {
                        entries.push({ name: `${names[index]}.png`, data: new Uint8Array(await png.arrayBuffer()) });
                    } else {
                        without.push(person);
                    }
                }
            }
            entries.push({ name: `${msg("class list")}.csv`, data: encoder.encode(csvText(options.list(fileOf), csvSeparator())) });
            this.url = URL.createObjectURL(new Blob([zip(entries).buffer as ArrayBuffer], { type: "application/zip" }));
            this.without = without;
            this.step = "done";
            await this.updateComplete;
            // The download starts by itself; the link stays for a browser that holds it back.
            this.renderRoot.querySelector<HTMLAnchorElement>("#download_link")?.click();
        } catch (error) {
            console.error("The download of the handed-in work failed", error);
            this.step = "failed";
        }
    }

    protected render() {
        const options = this.options;
        if (!options) {
            return nothing;
        }
        const count = options.pupils.length;
        if (this.step === "busy") {
            return html`
                <p id="download_progress" role="status">${this.progress}</p>
                <p class="aside">${msg("Closing this dialog stops it.")}</p>`;
        }
        if (this.step === "done") {
            return html`
                <p id="download_done" role="status">${msg("The file is ready and is being downloaded.")}</p>
                ${this.without.length > 0 ? html`<p id="download_without">${msg(str`Without a picture (a project of code has none): ${this.without.join(", ")}.`)}</p>` : nothing}
                <p><a id="download_link" href=${this.url} download=${zipFileName(options.name)}>${msg("Download again")}</a></p>`;
        }
        return html`
            ${this.step === "failed" ? html`<p id="download_failed" role="alert">${msg("That did not work. Check your connection and try again.")}</p>` : nothing}
            <p>${count === 1
                ? msg("One zip file with the project file of the pupil who handed in, and the class list as a spreadsheet file (CSV).")
                : msg(str`One zip file with the project file of each of the ${count} pupils who handed in, and the class list as a spreadsheet file (CSV).`)}</p>
            <label>
                <input id="download_pictures" type="checkbox" .checked=${this.pictures}
                    @change=${(event: Event) => { this.pictures = (event.target as HTMLInputElement).checked; }}>
                <span>${msg("With a picture of each project: the blocks and the simulator on one sheet")}
                    <span class="aside">${msg(str`This takes a few seconds per pupil.`)}</span></span>
            </label>
            <p class="aside">${msg("The files hold pupils' names and work: keep them as carefully as the rest of your class administration.")}</p>
            <vaadin-button id="download_start" theme="primary" @click=${this.make}>${msg("Make the file")}</vaadin-button>`;
    }

    static styles?: CSSResultGroup = css`
        :host {
            display: block;
        }
        p {
            margin: 0 0 0.75rem;
        }
        label {
            display: flex;
            gap: 0.5rem;
            align-items: flex-start;
            margin: 0 0 0.75rem;
        }
        label .aside {
            display: block;
        }
        input {
            width: 1.125rem;
            height: 1.125rem;
            margin: 0.2rem 0 0;
        }
        .aside {
            color: #555;
            font-size: 0.875rem;
        }
        [role="alert"] {
            color: #a1260d;
            font-weight: 500;
        }
    `;
}

/** Opens the dialog for the download of all handed-in work of an assignment. */
export function showDownloadAll(options: DownloadOptions) {
    const panel = document.createElement("dwengo-download-all") as DownloadAllPanel;
    panel.options = options;
    return showDialog({
        id: "download_all_dialog",
        title: `${msg("Download all handed-in work")}: ${options.name}`,
        width: "32rem",
        body: panel,
        buttons: [{ label: msg("Close"), value: "close", theme: "tertiary" }],
    });
}
