/**
 * The IDE's code view (REFACTORING_PLAN.md A9.4): a toolbar, the open files as tabs, the editor, and
 * below it a panel with the compiler's Output and the serial monitor. The two share the height with a
 * handle to drag. When the view is narrower than 768 px, the editor, the Output and the serial monitor
 * are shown one at a time, with tabs to switch.
 *
 * This element only lays out and asks; the IDE (DwenguinoIDE/js/src/textual_editor/) owns the files
 * and the Monaco editor. The editor, the Output and the serial monitor stay in the light DOM (slots
 * "editor", "output" and "serial"): Monaco puts its styles in the page's <head>, so it only works in
 * the light DOM, and the IDE finds them by id.
 *
 * The IDE sets `files`, `selected` and `examples`, and reads `fontSize` and `compact`.
 * Events (bubbling): file-select {id}, file-close {id} (after the student confirmed closing an
 * unsaved file), file-rename {id, title}, file-new, copy-code, example-open {name},
 * editor-settings-changed {fontSize, compact}.
 */
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state, query } from "lit/decorators.js";
import { localized, msg, str } from "@lit/localize";
import "@vaadin/button";
import "@vaadin/tabs";
import "@vaadin/text-field";
import "@vaadin/tooltip";
import type { TextField } from "@vaadin/text-field";
import "./split_handle";
import { confirmDialog, showDialog } from "../util/dialog";

export interface CodeFile {
    id: string;
    title: string;
    unsaved: boolean;
}

export type CodePanel = "output" | "serial" | "board";
type CodeArea = "editor" | CodePanel;

export interface EditorSettings {
    fontSize: number;
    /** A narrow view: a larger font and no minimap. */
    compact: boolean;
}

const FONT_SIZE_KEY = "dwengo_code_font_size";
const SPLIT_KEY = "dwengo_code_split";
const FONT_SIZE = { min: 10, max: 32, normal: 14, compact: 16 };
const SPLIT = { min: 0.3, max: 0.85, normal: 0.7 };

function stored(key: string): number {
    return Number(window.localStorage?.getItem(key)) || 0;
}

function isMac(): boolean {
    return /Mac|iPhone|iPad/.test(navigator.platform);
}

@localized()
@customElement("dwengo-code-view")
export class CodeView extends LitElement {
    @property({ attribute: false })
    files: CodeFile[] = [];

    /** Id of the file in the editor. */
    @property({ attribute: false })
    selected: string | null = null;

    /** Names of the example programs, for the Examples menu. */
    @property({ attribute: false })
    examples: string[] = [];

    /** Below this width (px) the editor and the panel are shown one at a time. */
    @property({ type: Number, attribute: "narrow-width" })
    narrowWidth = 768;

    @state()
    private narrow = false;

    /** What is shown on a narrow view. */
    @state()
    private area: CodeArea = "editor";

    /** The panel's tab on a wide view. */
    @state()
    private panel: CodePanel = "output";

    @state()
    private split = stored(SPLIT_KEY) || SPLIT.normal;

    /** The font size the student chose; 0: the default for the view's width. */
    @state()
    private chosenFontSize = stored(FONT_SIZE_KEY);

    @state()
    private examplesOpen = false;

    @state()
    private status = "";

    @query("#examples-menu")
    private examplesMenu?: HTMLElement;

    @query("#examples")
    private examplesButton?: HTMLElement;

    private statusTimer: number | undefined;

    private resizeObserver = new ResizeObserver((entries) => {
        const width = entries[0]?.contentRect.width ?? 0;
        const narrow = width > 0 && width < this.narrowWidth;
        if (narrow !== this.narrow) {
            this.narrow = narrow;
            this.toggleAttribute("narrow", narrow);
            if (!narrow) {
                this.area = "editor";
            }
        }
    });

    /** How much larger the text is shown than the size the user chose: above 1 in presentation mode (A15.4). */
    @property({ type: Number }) magnify = 1;
    /** The code is fixed (a starter project, A15.6): no file is made, renamed or closed. */
    @property({ type: Boolean }) fixed = false;
    /**
     * The panel has a tab "Board" (slot "board"): the console of a board that runs the program itself
     * (MicroPython, A18). It is the first tab, and the one shown when it comes.
     */
    @property({ type: Boolean, attribute: "board-panel" }) boardPanel = false;

    /** The panel's tabs. */
    private get panels(): CodePanel[] {
        return this.boardPanel ? ["board", "output", "serial"] : ["output", "serial"];
    }

    protected willUpdate(changed: Map<string, unknown>): void {
        if (changed.has("boardPanel")) {
            if (this.boardPanel) {
                this.panel = "board";
            } else {
                if (this.panel === "board") {
                    this.panel = "output";
                }
                if (this.area === "board") {
                    this.area = "editor";
                }
            }
        }
    }

    /** The text size the user chose, or the usual one. */
    private get ownFontSize(): number {
        return this.chosenFontSize || (this.narrow ? FONT_SIZE.compact : FONT_SIZE.normal);
    }

    /** The text size that is shown. */
    get fontSize(): number {
        return Math.round(this.ownFontSize * this.magnify);
    }

    get compact(): boolean {
        return this.narrow;
    }

    connectedCallback(): void {
        super.connectedCallback();
        this.resizeObserver.observe(this);
        document.addEventListener("pointerdown", this.onDocumentPointerDown, true);
    }

    disconnectedCallback(): void {
        this.resizeObserver.disconnect();
        document.removeEventListener("pointerdown", this.onDocumentPointerDown, true);
        super.disconnectedCallback();
    }

    /** Shows a short message (e.g. "copied") over the editor for a few seconds. */
    showStatus(text: string): void {
        this.status = text;
        window.clearTimeout(this.statusTimer);
        this.statusTimer = window.setTimeout(() => (this.status = ""), 3000);
    }

    /** Brings the Output or the serial monitor into view, e.g. after a compile error. */
    revealPanel(panel: CodePanel): void {
        this.panel = panel;
        if (this.narrow) {
            this.area = panel;
        }
    }

    /** Brings the editor into view: on a narrow view it shares the space with the Output (A9.6). */
    revealEditor(): void {
        if (this.narrow) {
            this.area = "editor";
        }
    }

    protected updated(changed: Map<string, unknown>): void {
        if (changed.has("narrow") || changed.has("chosenFontSize") || changed.has("magnify")) {
            const detail: EditorSettings = { fontSize: this.fontSize, compact: this.compact };
            this.emit("editor-settings-changed", detail);
        }
    }

    private emit(type: string, detail?: unknown): void {
        this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true }));
    }

    private file(id: string | null | undefined): CodeFile | undefined {
        return this.files.find((file) => file.id === id);
    }

    private selectFile(id: string | undefined): void {
        if (id && id !== this.selected) {
            this.emit("file-select", { id });
        }
    }

    private async closeFile(file: CodeFile): Promise<void> {
        if (file.unsaved) {
            const close = await confirmDialog({
                title: msg(str`Close ${file.title}?`),
                body: msg("This file has changes that are not saved. If you close it, they are lost."),
                confirmLabel: msg("Close file"),
                danger: true,
            });
            if (!close) {
                return;
            }
        }
        this.emit("file-close", { id: file.id });
    }

    private async renameFile(file: CodeFile | undefined): Promise<void> {
        if (!file) {
            return;
        }
        const field = document.createElement("vaadin-text-field") as TextField;
        field.label = msg("File name");
        field.helperText = msg("Letters, digits, spaces and . _ - ( )");
        field.value = file.title;
        field.maxlength = 64;
        field.style.width = "100%";
        const dialog = showDialog({
            title: msg("Rename file"),
            body: field,
            width: "26rem",
            buttons: [
                { label: msg("Cancel"), value: "cancel", theme: "tertiary" },
                { label: msg("Rename"), value: "rename", theme: "primary" },
            ],
        });
        field.addEventListener("keydown", (event) => {
            if (event.key === "Enter") {
                dialog.close("rename");
            }
        });
        dialog.element.addEventListener("opened-changed", () => {
            if (dialog.element.opened) {
                requestAnimationFrame(() => {
                    field.focus();
                    (field.inputElement as HTMLInputElement | undefined)?.select();
                });
            }
        });
        const choice = await dialog.closed;
        const title = field.value.trim();
        if (choice === "rename" && title !== "" && title !== file.title) {
            this.emit("file-rename", { id: file.id, title });
        }
    }

    private showShortcuts(): void {
        const ctrl = isMac() ? "⌘" : "Ctrl";
        const tabFocus = isMac() ? "Ctrl+Shift+M" : "Ctrl+M";
        const shortcuts: [string, string][] = [
            [tabFocus, msg("Switch the Tab key between indenting and moving to the next button. Use this to leave the editor with Tab.")],
            [`${ctrl}+Space`, msg("Show suggestions")],
            [`${ctrl}+F`, msg("Find")],
            [`${ctrl}+H`, msg("Find and replace")],
            [`${ctrl}+/`, msg("Turn the line into a comment, or back")],
            ["F2", msg("On a file's tab: rename the file")],
            ["Delete", msg("On a file's tab: close the file")],
            ["Alt+F1", msg("The editor's help for screen readers")],
        ];
        showDialog({
            title: msg("Keyboard shortcuts"),
            width: "34rem",
            body: html`<dl class="dwengo-shortcuts">
                ${shortcuts.map(([keys, text]) => html`<dt><kbd>${keys}</kbd></dt><dd>${text}</dd>`)}
            </dl>`,
        });
    }

    private changeFontSize(step: number): void {
        const size = Math.min(FONT_SIZE.max, Math.max(FONT_SIZE.min, this.ownFontSize + step));
        this.chosenFontSize = size;
        window.localStorage?.setItem(FONT_SIZE_KEY, String(size));
        this.showStatus(msg(str`Text size ${size}`));
    }

    private onSplitChange(event: CustomEvent<{ value: number }>): void {
        this.split = event.detail.value;
        window.localStorage?.setItem(SPLIT_KEY, String(this.split));
    }

    // The Examples menu: a menu button (WAI-ARIA APG) whose items open an example in a new tab.

    private async openExamples(focus: "first" | "last" = "first"): Promise<void> {
        this.examplesOpen = true;
        await this.updateComplete;
        const items = this.menuItems();
        (focus === "first" ? items[0] : items[items.length - 1])?.focus();
    }

    private closeExamples(returnFocus: boolean): void {
        this.examplesOpen = false;
        if (returnFocus) {
            this.examplesButton?.focus();
        }
    }

    private menuItems(): HTMLElement[] {
        return Array.from(this.examplesMenu?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? []);
    }

    private onExamplesButtonKey(event: KeyboardEvent): void {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            this.openExamples(event.key === "ArrowDown" ? "first" : "last");
        }
    }

    private onMenuKey(event: KeyboardEvent): void {
        const items = this.menuItems();
        const index = items.indexOf(this.renderRoot.querySelector<HTMLElement>("[role=menuitem]:focus") ?? items[0]);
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
            this.closeExamples(true);
        } else if (event.key === "Tab") {
            this.closeExamples(false);
        }
    }

    private openExample(name: string): void {
        this.closeExamples(false);
        this.emit("example-open", { name });
    }

    private onDocumentPointerDown = (event: PointerEvent): void => {
        if (this.examplesOpen && !event.composedPath().some((node) => node === this.examplesMenu || node === this.examplesButton)) {
            this.closeExamples(false);
        }
    };

    // File tabs: the arrow keys move between them (vaadin-tabs); F2 renames and Delete closes.

    private onFileTabsKey(event: KeyboardEvent): void {
        const tab = event.composedPath().find((node) => node instanceof HTMLElement && node.localName === "vaadin-tab") as HTMLElement | undefined;
        const file = this.file(tab?.dataset.id);
        if (!file) {
            return;
        }
        if (this.fixed) {
            return;
        }
        if (event.key === "F2") {
            event.preventDefault();
            this.renameFile(file);
        } else if (event.key === "Delete") {
            event.preventDefault();
            this.closeFile(file);
        }
    }

    private renderFileTabs() {
        const index = this.files.findIndex((file) => file.id === this.selected);
        return html`<vaadin-tabs
            class="files"
            aria-label=${msg("Open files")}
            .selected=${index < 0 ? null : index}
            @selected-changed=${(event: CustomEvent<{ value: number }>) => this.selectFile(this.files[event.detail.value]?.id)}
            @keydown=${this.onFileTabsKey}
        >
            ${this.files.map((file) => html`<vaadin-tab data-id=${file.id} @dblclick=${() => (this.fixed ? undefined : this.renameFile(file))}>
                <span class="file-title">${file.title}</span>
                ${file.unsaved
                    ? html`<span class="unsaved" aria-hidden="true" title=${msg("Not saved")}></span><span class="sr-only">${msg("(not saved)")}</span>`
                    : nothing}
                <button
                    class="close"
                    ?hidden=${this.fixed}
                    tabindex="-1"
                    aria-label=${msg(str`Close ${file.title}`)}
                    title=${msg(str`Close ${file.title}`)}
                    @click=${(event: Event) => {
                        event.stopPropagation();
                        this.closeFile(file);
                    }}
                ><span class="icon" aria-hidden="true">close</span></button>
            </vaadin-tab>`)}
        </vaadin-tabs>`;
    }

    private toolButton(id: string, icon: string, label: string, onClick: () => void, extra: Record<string, string> = {}) {
        return html`<vaadin-button
                id=${id}
                theme="tertiary icon"
                aria-label=${label}
                aria-haspopup=${extra["aria-haspopup"] ?? nothing}
                aria-expanded=${extra["aria-expanded"] ?? nothing}
                aria-controls=${extra["aria-controls"] ?? nothing}
                @click=${onClick}
                @keydown=${id === "examples" ? this.onExamplesButtonKey : nothing}
            ><span class="icon" aria-hidden="true">${icon}</span></vaadin-button
            ><vaadin-tooltip for=${id} text=${label}></vaadin-tooltip>`;
    }

    private renderToolbar() {
        const selected = this.file(this.selected);
        return html`<div class="toolbar" role="toolbar" aria-label=${msg("Code tools")}>
            ${this.fixed
                ? html`<span id="code_fixed" class="fixed-note"><span class="icon" aria-hidden="true">lock</span>${msg("This code is fixed")}</span>`
                : html`${this.toolButton("new-file", "note_add", msg("New file"), () => this.emit("file-new"))}
                      ${this.toolButton("rename", "edit", msg("Rename file"), () => this.renameFile(selected))}`}
            ${this.toolButton("copy", "content_copy", msg("Copy the code"), () => this.emit("copy-code"))}
            <span class="menu-anchor" ?hidden=${this.fixed}>
                ${this.toolButton("examples", "menu_book", msg("Examples"), () => (this.examplesOpen ? this.closeExamples(false) : this.openExamples()), {
                    "aria-haspopup": "menu",
                    "aria-expanded": String(this.examplesOpen),
                    "aria-controls": "examples-menu",
                })}
                <div id="examples-menu" class="menu" role="menu" aria-label=${msg("Examples")} ?hidden=${!this.examplesOpen} @keydown=${this.onMenuKey}>
                    ${this.examples.map((name) => html`<button role="menuitem" tabindex="-1" @click=${() => this.openExample(name)}>${name}</button>`)}
                </div>
            </span>
            <span class="separator" aria-hidden="true"></span>
            ${this.toolButton("font-smaller", "text_decrease", msg("Smaller text"), () => this.changeFontSize(-1))}
            ${this.toolButton("font-larger", "text_increase", msg("Larger text"), () => this.changeFontSize(1))}
            ${this.toolButton("shortcuts", "keyboard", msg("Keyboard shortcuts"), () => this.showShortcuts())}
        </div>`;
    }

    private areaLabel(area: CodeArea): string {
        return { editor: msg("Code"), output: msg("Output"), serial: msg("Serial monitor"), board: msg("Board") }[area];
    }

    /** Tabs over the whole view (narrow) or over the panel (wide). */
    private renderAreaTabs(areas: CodeArea[], current: CodeArea, choose: (area: CodeArea) => void, cls: string) {
        return html`<vaadin-tabs
            class=${cls}
            .selected=${areas.indexOf(current)}
            @selected-changed=${(event: CustomEvent<{ value: number }>) => {
                const area = areas[event.detail.value];
                if (area && area !== current) {
                    choose(area);
                }
            }}
        >
            ${areas.map((area) => html`<vaadin-tab id="tab-${area}" aria-controls="area-${area}">${this.areaLabel(area)}</vaadin-tab>`)}
        </vaadin-tabs>`;
    }

    render() {
        const narrow = this.narrow;
        const shown = (area: CodeArea) => (narrow ? this.area === area : area === "editor" || this.panel === area);
        const rows = narrow
            ? "minmax(0, 1fr) 0 0"
            : `minmax(0, ${this.split}fr) var(--dwengo-split-handle, 8px) minmax(0, ${1 - this.split}fr)`;
        return html`
            <div class="top">${this.renderFileTabs()} ${this.renderToolbar()}</div>
            ${narrow
                ? this.renderAreaTabs(["editor", ...this.panels], this.area, (area) => (this.area = area), "areas")
                : nothing}
            <div class="body" style="grid-template-rows: ${rows}">
                <div id="area-editor" class="editor" role=${narrow ? "tabpanel" : "region"} aria-label=${this.areaLabel("editor")} ?hidden=${!shown("editor")}>
                    <slot name="editor"></slot>
                    ${this.files.length === 0
                        ? html`<p class="empty">${msg("No file is open. Start a new file or open an example with the buttons above.")}</p>`
                        : nothing}
                </div>
                <dwengo-split-handle
                    orientation="horizontal"
                    label=${msg("Resize the editor and the output")}
                    .value=${this.split}
                    .min=${SPLIT.min}
                    .max=${SPLIT.max}
                    ?hidden=${narrow}
                    @split-input=${(event: CustomEvent<{ value: number }>) => (this.split = event.detail.value)}
                    @split-change=${this.onSplitChange}
                ></dwengo-split-handle>
                <div class="panel" ?hidden=${narrow && this.area === "editor"}>
                    ${narrow
                        ? nothing
                        : this.renderAreaTabs(this.panels, this.panel, (area) => (this.panel = area as CodePanel), "panel-tabs")}
                    ${this.boardPanel
                        ? html`<div id="area-board" class="panel-content" role="tabpanel" aria-labelledby="tab-board" ?hidden=${!shown("board")}>
                              <slot name="board"></slot>
                          </div>`
                        : nothing}
                    <div id="area-output" class="panel-content" role="tabpanel" aria-labelledby="tab-output" ?hidden=${!shown("output")}>
                        <slot name="output"></slot>
                    </div>
                    <div id="area-serial" class="panel-content" role="tabpanel" aria-labelledby="tab-serial" ?hidden=${!shown("serial")}>
                        <slot name="serial"></slot>
                    </div>
                </div>
                <div class="status ${this.status ? "shown" : ""}" role="status">${this.status}</div>
            </div>
        `;
    }

    static styles = css`
        :host {
            display: flex;
            flex-direction: column;
            min-height: 0;
            overflow: hidden;
            background: var(--dwengo-surface-alt, #f4f6f1);
            color: var(--dwengo-text, #1e2b11);
            font-family: var(--dwengo-font, sans-serif);
        }
        [hidden] {
            display: none !important;
        }
        .icon {
            font-family: "Material Symbols Outlined";
            font-weight: normal;
            font-style: normal;
            font-size: 22px;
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

        /* Files and toolbar: one row; on a narrow view the toolbar gets its own row, above the files. */
        .top {
            display: flex;
            flex-wrap: wrap;
            align-items: stretch;
            flex: 0 0 auto;
            border-bottom: 1px solid var(--dwengo-border, #d7ddd1);
        }
        .files {
            flex: 1 1 12rem;
            min-width: 0;
            align-self: flex-end;
        }
        :host([narrow]) .files {
            flex-basis: 100%;
        }
        .files vaadin-tab {
            gap: var(--dwengo-space-xs, 4px);
            padding-inline: var(--dwengo-space-m, 12px) var(--dwengo-space-xs, 4px);
            min-height: var(--dwengo-touch-target, 44px);
            border-radius: var(--dwengo-radius-s, 4px) var(--dwengo-radius-s, 4px) 0 0;
            font-family: var(--dwengo-font-mono, monospace);
            font-size: var(--dwengo-font-size-s, 0.875rem);
        }
        /* The selected file joins the editor below it. */
        .files vaadin-tab[selected] {
            background: var(--dwengo-code-bg, #1e1e1e);
            color: var(--dwengo-code-text, #d4d4d4);
            box-shadow: inset 0 2px 0 var(--dwengo-green, #87c544);
        }
        /* Unsaved: red, a warning (green read as "all is well"). On the dark tab a lighter red keeps 3:1. */
        .files vaadin-tab[selected] .unsaved {
            background: #ef5350;
        }
        .files vaadin-tab[selected] .close {
            color: inherit;
        }
        .files vaadin-tab[selected] .close:hover {
            background: rgb(255 255 255 / 0.12);
            color: inherit;
        }
        .unsaved {
            width: 8px;
            height: 8px;
            border-radius: 50%;
            background: var(--dwengo-error, #c62828);
            flex: none;
        }
        .close[hidden],
        .menu-anchor[hidden] {
            display: none;
        }
        .fixed-note {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            padding: 0 8px;
            font-size: var(--dwengo-font-size-s, 0.875rem);
            white-space: nowrap;
        }
        .close {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 32px;
            height: 32px;
            padding: 0;
            border: none;
            border-radius: var(--dwengo-radius-s, 4px);
            background: none;
            color: var(--dwengo-text-secondary, #56614b);
            cursor: pointer;
        }
        .close .icon {
            font-size: 18px;
        }
        .close:hover {
            background: var(--dwengo-surface-sunken, #e9ede5);
            color: var(--dwengo-text, #1e2b11);
        }
        .toolbar {
            display: flex;
            align-items: center;
            gap: 2px;
            flex: 0 0 auto;
            padding: 2px var(--dwengo-space-s, 8px);
        }
        :host([narrow]) .toolbar {
            order: -1;
            flex-basis: 100%;
            flex-wrap: wrap;
            border-bottom: 1px solid var(--dwengo-border, #d7ddd1);
        }
        .toolbar vaadin-button {
            min-width: var(--dwengo-touch-target, 44px);
            min-height: var(--dwengo-touch-target, 44px);
            color: var(--dwengo-text, #1e2b11);
        }
        .separator {
            width: 1px;
            align-self: stretch;
            margin: var(--dwengo-space-s, 8px) var(--dwengo-space-xs, 4px);
            background: var(--dwengo-border, #d7ddd1);
        }

        /* The Examples menu */
        .menu-anchor {
            position: relative;
        }
        .menu {
            position: absolute;
            z-index: 10;
            top: 100%;
            inset-inline-end: 0;
            min-width: 12rem;
            max-height: min(24rem, 60vh);
            overflow-y: auto;
            padding: var(--dwengo-space-xs, 4px) 0;
            background: var(--dwengo-surface, #fff);
            border: 1px solid var(--dwengo-border, #d7ddd1);
            border-radius: var(--dwengo-radius-m, 8px);
            box-shadow: var(--dwengo-shadow-m, 0 4px 12px rgb(0 0 0 / 0.16));
        }
        :host([narrow]) .menu {
            inset-inline: 0 auto;
        }
        .menu [role="menuitem"] {
            display: block;
            width: 100%;
            min-height: var(--dwengo-touch-target, 44px);
            padding: 0 var(--dwengo-space-l, 16px);
            border: none;
            background: none;
            color: var(--dwengo-text, #1e2b11);
            font: inherit;
            text-align: start;
            cursor: pointer;
        }
        .menu [role="menuitem"]:hover,
        .menu [role="menuitem"]:focus {
            background: var(--dwengo-green-light, #eef6e6);
            outline: none;
        }
        .menu [role="menuitem"]:focus-visible {
            box-shadow: inset 0 0 0 2px var(--dwengo-primary, #4e7d24);
        }

        /* Narrow: Code / Output / Serial monitor */
        .areas,
        .panel-tabs {
            flex: 0 0 auto;
        }
        .areas,
        .panel-tabs {
            background: var(--dwengo-surface-alt, #f4f6f1);
            border-bottom: 1px solid var(--dwengo-border, #d7ddd1);
        }
        .areas vaadin-tab,
        .panel-tabs vaadin-tab {
            min-height: 40px;
            border-radius: 0;
            padding-inline: var(--dwengo-space-m, 12px);
            color: var(--dwengo-text-secondary, #56614b);
            font-weight: 500;
            white-space: nowrap;
        }
        .areas vaadin-tab {
            flex: 1 1 0;
            justify-content: center;
            min-height: var(--dwengo-touch-target, 44px);
            padding-inline: var(--dwengo-space-xs, 4px);
        }
        .areas vaadin-tab[selected],
        .panel-tabs vaadin-tab[selected] {
            color: var(--dwengo-primary, #4e7d24);
            box-shadow: inset 0 -3px 0 var(--dwengo-primary, #4e7d24);
        }

        /* Editor above, panel below */
        .body {
            position: relative;
            flex: 1 1 auto;
            min-height: 0;
            display: grid;
            grid-template-columns: minmax(0, 1fr);
        }
        .editor,
        .panel,
        .panel-content {
            position: relative;
            min-width: 0;
            min-height: 0;
            display: flex;
            flex-direction: column;
        }
        :host([narrow]) .editor,
        :host([narrow]) .panel {
            grid-area: 1 / 1;
        }
        .editor,
        .panel-content {
            background: var(--dwengo-code-bg, #1e1e1e);
            color: var(--dwengo-code-text, #d4d4d4);
        }
        .panel {
            border-top: 1px solid var(--dwengo-border, #d7ddd1);
        }
        .panel-content {
            flex: 1 1 auto;
        }
        ::slotted(*) {
            flex: 1 1 0;
            min-height: 0;
        }
        .empty {
            position: absolute;
            inset: 0;
            margin: 0;
            padding: var(--dwengo-space-xl, 24px);
            display: flex;
            align-items: center;
            justify-content: center;
            text-align: center;
            color: var(--dwengo-code-text, #d4d4d4);
        }
        .status {
            position: absolute;
            right: var(--dwengo-space-l, 16px);
            bottom: var(--dwengo-space-l, 16px);
            z-index: 5;
            max-width: calc(100% - 2rem);
            padding: var(--dwengo-space-s, 8px) var(--dwengo-space-m, 12px);
            border-radius: var(--dwengo-radius-m, 8px);
            background: var(--dwengo-text, #1e2b11);
            color: var(--dwengo-surface, #fff);
            box-shadow: var(--dwengo-shadow-m, none);
            pointer-events: none;
            opacity: 0;
        }
        /* Always in the page, so screen readers announce what appears in it. */
        .status.shown {
            opacity: 1;
        }
    `;
}

declare global {
    interface HTMLElementTagNameMap {
        "dwengo-code-view": CodeView;
    }
}
