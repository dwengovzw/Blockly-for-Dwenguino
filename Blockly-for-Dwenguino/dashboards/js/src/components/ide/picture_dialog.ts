/**
 * "Save as picture" (REFACTORING_PLAN.md A15.1): one dialog with a preview, the choice of what
 * is in the picture, and the three ways to take it along: a PNG, an SVG, the clipboard. The IDE
 * opens it with window.DwengoUI.savePicture and makes the pictures
 * (DwenguinoIDE/js/src/project/picture/); this file only shows and hands over.
 */
import "@vaadin/button";
import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { localized, msg, str } from "@lit/localize";
import { showDialog } from "../util/dialog";
import { printHandout } from "./handout";

export type PictureContent = "blocks" | "scene" | "both";

/** A picture as the IDE makes it: an SVG document and its size in CSS pixels. */
export interface PictureSheet {
    svg: string;
    width: number;
    height: number;
}

export interface PrintDetails {
    title: string;
    /** The board, the scenario: what stands under the title. */
    facts: string[];
    /** The code, a file each: of a blocks project the code the blocks make. */
    code: { name: string; text: string; generated?: boolean }[];
    /** The parts list of what the simulator shows; null when it has none. */
    list: { title: string; lines: { count: number; name: string }[] } | null;
}

export interface SavePictureOptions {
    /** Whether the project has blocks to show (not in the text view). */
    blocks: boolean;
    /** The name of the scenario the simulator shows; null when the simulator is closed. */
    scene: string | null;
    /** Whether what the simulator shows has a parts list (the breadboard). */
    partsList?: boolean;
    /** The picture with this content, as things are now; null when there is nothing to show. */
    make(what: PictureContent, withPartsList: boolean): Promise<PictureSheet | null>;
    toPng(sheet: PictureSheet): Promise<Blob>;
    /** For the printed page (A15.3), as things are now: the project's name, board and scenario, its code and its parts list. */
    details(): PrintDetails;
    fileName(extension: "png" | "svg"): string;
}

/** Where the last choice of content is kept. */
const CHOICE_KEY = "dwengo.picture.content";
/** Where the tick of "With the parts list" is kept: "yes" when it was set last. */
const LIST_KEY = "dwengo.picture.partsList";
/** The same for the two choices of the printed page. */
const CODE_KEY = "dwengo.picture.printCode";
const NOTES_KEY = "dwengo.picture.printNotes";

function store(key: string, value: string): void {
    try {
        localStorage.setItem(key, value);
    } catch {
        // Without storage the choice is for this time only.
    }
}

function storedChoice(key = CHOICE_KEY): string | null {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

function download(name: string, blob: Blob): void {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    // Not put in the page: a click on a link in the page counts as a click outside the dialog, which closes it.
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

@localized()
@customElement("dwengo-picture-panel")
export class PicturePanel extends LitElement {
    @property({ attribute: false }) options: SavePictureOptions | null = null;

    @state() private content: PictureContent = "blocks";
    /** "making", a picture, or null for nothing to show; "failed" when it could not be made. */
    @state() private sheet: PictureSheet | "making" | "failed" | null = "making";
    @state() private status = "";
    @state() private withList = false;
    @state() private withCode = false;
    @state() private withNotes = false;

    /** The PNG of the sheet that is shown, made once. */
    private png: Promise<Blob> | null = null;
    /** Counts the pictures asked for: an answer that comes after a newer question is dropped. */
    private asked = 0;

    private choices(): PictureContent[] {
        const { blocks, scene } = this.options ?? { blocks: false, scene: null };
        return [...(blocks ? ["blocks" as const] : []), ...(scene !== null ? ["scene" as const] : []), ...(blocks && scene !== null ? ["both" as const] : [])];
    }

    protected willUpdate(changed: PropertyValues): void {
        if (changed.has("options") && this.options) {
            const choices = this.choices();
            const stored = storedChoice() as PictureContent | null;
            this.content = stored && choices.includes(stored) ? stored : choices.includes("both") ? "both" : choices[0] ?? "blocks";
            this.withList = storedChoice(LIST_KEY) === "yes";
            // A project of code has little else to print: its code is on the page unless the user took it off.
            this.withCode = this.options.blocks ? storedChoice(CODE_KEY) === "yes" : storedChoice(CODE_KEY) !== "no";
            this.withNotes = storedChoice(NOTES_KEY) === "yes";
            void this.make();
        }
    }

    /** True when the list can be in the picture: the scenario has one and is in the picture. */
    private listOffered(): boolean {
        return !!this.options?.partsList && this.content !== "blocks";
    }

    private setWithList(value: boolean): void {
        this.withList = value;
        try {
            localStorage.setItem(LIST_KEY, value ? "yes" : "no");
        } catch {
            // Without storage the choice is for this time only.
        }
        void this.make();
    }

    private async make(): Promise<void> {
        const options = this.options;
        if (!options || this.choices().length === 0) {
            this.sheet = null;
            return;
        }
        const turn = ++this.asked;
        this.sheet = "making";
        this.png = null;
        this.status = "";
        let made: PictureSheet | "failed" | null;
        try {
            made = await options.make(this.content, this.listOffered() && this.withList);
        } catch (error) {
            console.error(error);
            made = "failed";
        }
        if (turn !== this.asked) {
            return;
        }
        this.sheet = made;
        if (made && made !== "failed") {
            // Made now, so that "Copy" can hand it over within the click.
            this.png = options.toPng(made);
            this.png.catch(() => undefined);
        }
    }

    private choose(content: PictureContent): void {
        if (content === this.content) {
            return;
        }
        this.content = content;
        try {
            localStorage.setItem(CHOICE_KEY, content);
        } catch {
            // Without storage the choice is for this time only.
        }
        void this.make();
    }

    private async save(kind: "png" | "svg"): Promise<void> {
        const sheet = this.sheet;
        if (!this.options || !sheet || sheet === "making" || sheet === "failed") {
            return;
        }
        try {
            const blob = kind === "svg" ? new Blob([sheet.svg], { type: "image/svg+xml" }) : await this.png!;
            const name = this.options.fileName(kind);
            download(name, blob);
            this.status = msg(str`Downloaded as ${name}.`);
        } catch (error) {
            console.error(error);
            this.status = msg("The picture could not be made.");
        }
    }

    private async copy(): Promise<void> {
        if (!this.png) {
            return;
        }
        try {
            // The promise goes in as it is: Safari only accepts a copy that starts within the click.
            await navigator.clipboard.write([new ClipboardItem({ "image/png": this.png })]);
            this.status = msg("Copied. Paste it in your document.");
        } catch (error) {
            console.error(error);
            this.status = msg("Copying did not work in this browser. Download the picture instead.");
        }
    }

    /** Prints the page: the picture that is shown, and what is ticked. */
    private async print(): Promise<void> {
        const options = this.options;
        if (!options) {
            return;
        }
        try {
            const listed = this.listOffered() && this.withList;
            let picture = this.sheet && this.sheet !== "making" && this.sheet !== "failed" ? this.sheet : null;
            if (picture && listed) {
                // The list is printed as text, so the picture is taken without it.
                picture = await options.make(this.content, false);
            }
            const details = options.details();
            this.status = "";
            await printHandout({
                title: details.title,
                facts: details.facts,
                picture,
                list: listed ? details.list : null,
                code: this.withCode ? details.code : [],
                notes: this.withNotes,
            });
        } catch (error) {
            console.error(error);
            this.status = msg("The page could not be printed.");
        }
    }

    private label(content: PictureContent): string {
        return content === "blocks" ? msg("Blocks") : content === "scene" ? (this.options?.scene ?? "") : msg("Both");
    }

    private renderPreview(): TemplateResult {
        const sheet = this.sheet;
        if (sheet === "making") {
            return html`<p class="note">${msg("Making the picture…")}</p>`;
        }
        if (sheet === "failed") {
            return html`<p class="note">${msg("The picture could not be made.")}</p>`;
        }
        if (sheet === null) {
            const text = this.choices().length === 0
                ? msg("There is nothing to make a picture of. Open the simulator for a picture of it. The code can be printed.")
                : this.content === "blocks"
                    ? msg("There are no blocks yet.")
                    : msg("There is nothing to show yet.");
            return html`<p class="note">${text}</p>`;
        }
        const alt = this.content === "blocks" ? msg("Preview: the blocks of the project") : this.content === "scene" ? msg(str`Preview: ${this.label("scene")}`) : msg(str`Preview: the blocks and ${this.label("scene")}`);
        return html`<img id="picture_preview" alt=${alt} src=${"data:image/svg+xml;charset=utf-8," + encodeURIComponent(sheet.svg)} />`;
    }

    render() {
        const choices = this.choices();
        const ready = this.sheet !== null && this.sheet !== "making" && this.sheet !== "failed";
        // A page without a picture can still be printed, when it has the code.
        const canPrint = this.sheet !== "making" && (ready || this.withCode);
        const canCopy = typeof ClipboardItem !== "undefined" && !!navigator.clipboard?.write;
        return html`
            ${choices.length > 1
                ? html`<fieldset>
                      <legend>${msg("In the picture")}</legend>
                      ${choices.map((choice) => html`
                          <label><input type="radio" name="content" value=${choice} .checked=${choice === this.content} @change=${() => this.choose(choice)} /><span>${this.label(choice)}</span></label>
                      `)}
                  </fieldset>`
                : nothing}
            ${this.listOffered()
                ? html`<label class="extra"><input type="checkbox" id="picture_parts" .checked=${this.withList} @change=${(event: Event) => this.setWithList((event.target as HTMLInputElement).checked)} /><span>${msg("With the parts list")}</span></label>`
                : nothing}
            <div class="preview">${this.renderPreview()}</div>
            <div class="actions">
                <vaadin-button id="picture_png" theme="primary" ?disabled=${!ready} @click=${() => this.save("png")}>${msg("Download PNG")}</vaadin-button>
                <vaadin-button id="picture_svg" ?disabled=${!ready} title=${msg("A drawing that stays sharp at every size")} @click=${() => this.save("svg")}>${msg("Download SVG")}</vaadin-button>
                ${canCopy ? html`<vaadin-button id="picture_copy" ?disabled=${!ready} @click=${() => this.copy()}>${msg("Copy")}</vaadin-button>` : nothing}
                <vaadin-button id="picture_print" ?disabled=${!canPrint} @click=${() => this.print()}>${msg("Print")}</vaadin-button>
            </div>
            <fieldset class="printed">
                <legend>${msg("On the printed page")}</legend>
                <label><input type="checkbox" id="print_code" .checked=${this.withCode} @change=${(event: Event) => { this.withCode = (event.target as HTMLInputElement).checked; store(CODE_KEY, this.withCode ? "yes" : "no"); }} /><span>${msg("With the code")}</span></label>
                <label><input type="checkbox" id="print_notes" .checked=${this.withNotes} @change=${(event: Event) => { this.withNotes = (event.target as HTMLInputElement).checked; store(NOTES_KEY, this.withNotes ? "yes" : "no"); }} /><span>${msg("With room for notes")}</span></label>
            </fieldset>
            <div id="picture_status" class="status" role="status">${this.status}</div>
        `;
    }

    static styles = css`
        :host {
            display: block;
            color: var(--dwengo-text, #1e2b11);
            font-family: var(--dwengo-font, sans-serif);
        }
        fieldset {
            display: flex;
            flex-wrap: wrap;
            gap: 4px 16px;
            margin: 0 0 12px;
            padding: 0;
            border: 0;
        }
        legend {
            padding: 0;
            margin-bottom: 4px;
            font-size: var(--dwengo-font-size-s, 0.875rem);
            color: var(--dwengo-text-secondary, #56614b);
        }
        label {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            min-height: 32px;
            cursor: pointer;
        }
        input {
            width: 18px;
            height: 18px;
            margin: 0;
            accent-color: var(--dwengo-primary, #4e7d24);
        }
        .printed {
            margin: 10px 0 0;
        }
        .extra {
            margin: -4px 0 10px;
        }
        .preview {
            display: flex;
            align-items: center;
            justify-content: center;
            height: min(46vh, 380px);
            padding: 12px;
            box-sizing: border-box;
            border: 1px solid var(--dwengo-border, #d7ddd1);
            border-radius: var(--dwengo-radius-m, 8px);
            background: var(--dwengo-surface-alt, #f4f6f1);
        }
        img {
            max-width: 100%;
            max-height: 100%;
            box-shadow: 0 1px 4px rgb(0 0 0 / 0.25);
            background: #fff;
        }
        .note {
            margin: 0;
            max-width: 26rem;
            text-align: center;
            color: var(--dwengo-text-secondary, #56614b);
        }
        .actions {
            display: flex;
            flex-wrap: wrap;
            gap: 8px;
            margin-top: 12px;
        }
        .status {
            min-height: 1.4em;
            margin-top: 6px;
            font-size: var(--dwengo-font-size-s, 0.875rem);
            color: var(--dwengo-text-secondary, #56614b);
        }
    `;
}

/** Opens the dialog. */
export function savePicture(options: SavePictureOptions): void {
    const panel = document.createElement("dwengo-picture-panel") as PicturePanel;
    panel.options = options;
    showDialog({
        id: "picture-dialog",
        title: msg("Save as picture or print"),
        body: panel,
        width: "40rem",
        buttons: [{ label: msg("Close"), value: "close", theme: "tertiary" }],
    });
}
