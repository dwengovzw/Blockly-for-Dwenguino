/**
 * "Python on the board" (REFACTORING_PLAN.md A18.3): what a pupil needs to know when the board
 * with MicroPython is chosen, and the firmware to put on the board once. The IDE opens it with
 * window.DwengoUI.showPythonBoard: when the board is chosen (unless "don't show this again"),
 * and from the help button next to the board list. The firmware is the .uf2 the server serves
 * from the board's firmware folder; this file reads firmware.json there and offers the download.
 */
import "@vaadin/button";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { localized, msg, str } from "@lit/localize";
import { showDialog } from "../util/dialog";
import { canUseSerial, firmwareUrl, readFirmware, type Firmware } from "./firmware_model";

export interface PythonBoardOptions {
    /** The board's name, as in the board list. */
    board: string;
    /** The name of the USB drive the board's bootloader shows. */
    drive: string;
    /** The page's base path (globalSettings.basepath). */
    basepath: string;
    /** The board's firmware folder (shared/types/boards.ts). */
    folder: string;
    /** Shows "Don't show this again"; called with its state when the dialog closes. */
    onClosed?: (hide: boolean) => void;
}

declare global {
    interface HTMLElementTagNameMap {
        "dwengo-python-board-panel": PythonBoardPanel;
    }
}

@localized()
@customElement("dwengo-python-board-panel")
export class PythonBoardPanel extends LitElement {
    @property() board = "";
    @property() drive = "";
    @property() basepath = "";
    @property() folder = "";
    @property({ type: Boolean }) askHide = false;
    /** Whether "Don't show this again" is ticked. */
    @state() hide = false;
    /** The firmware on offer; "loading" until firmware.json is read, "missing" when it cannot be. */
    @state() private firmware: Firmware | "loading" | "missing" = "loading";

    connectedCallback(): void {
        super.connectedCallback();
        void this.load();
    }

    private async load(): Promise<void> {
        try {
            const response = await fetch(firmwareUrl(this.basepath, this.folder, "firmware.json"), { cache: "no-cache" });
            this.firmware = (response.ok && readFirmware(await response.json())) || "missing";
        } catch {
            this.firmware = "missing";
        }
    }

    private download() {
        const firmware = this.firmware;
        if (firmware === "loading") {
            return html`<p id="python_board_firmware" class="aside" role="status">${msg("Looking for the firmware…")}</p>`;
        }
        if (firmware === "missing") {
            return html`<p id="python_board_firmware" class="failed" role="alert">${msg("The firmware could not be found on this site.")}</p>`;
        }
        return html`
            <p>
                <a id="python_board_download" class="download" href=${firmwareUrl(this.basepath, this.folder, firmware.file)}
                    download=${firmware.file}>
                    <span class="material-symbols-outlined" aria-hidden="true">download</span>
                    ${msg("Download the firmware")}
                </a>
            </p>
            <p id="python_board_firmware" class="aside">
                ${firmware.micropython
                    ? msg(str`Version ${firmware.version}, with MicroPython ${firmware.micropython}. The file is ${firmware.file}.`)
                    : msg(str`Version ${firmware.version}. The file is ${firmware.file}.`)}
            </p>`;
    }

    render() {
        return html`
            <p>${msg(str`With the board "${this.board}" you write your program in Python, with blocks or as text. The simulator works as for the Dwenguino V3.`)}</p>
            <p>${msg("The board runs Python with MicroPython: a firmware that you put on the board once. Your programs then go to the board over the USB cable.")}</p>

            <h3>${msg("Put the firmware on the board")}</h3>
            <ol>
                <li>${msg("Download the firmware with the button below.")}</li>
                <li>${msg("Connect the board to your computer with a USB cable.")}</li>
                <li>${msg("Press RESET, then press S within half a second.")}</li>
                <li>${msg(str`A USB drive called ${this.drive} appears. Copy the firmware file onto that drive.`)}</li>
                <li>${msg("The drive disappears and the board restarts. It now runs Python.")}</li>
            </ol>
            ${this.download()}

            <h3>${msg("Good to know")}</h3>
            <ul>
                <li>${msg("A C++ program replaces the firmware. To use Python again after one, put the firmware on the board again. Your Python files stay on the board.")}</li>
                <li>${msg("Sending a program to the board works in Chrome and Edge.")}</li>
            </ul>
            ${canUseSerial() ? nothing : html`
                <p id="python_board_no_serial" class="warning" role="note">
                    ${msg("This browser cannot send a program to the board. Writing a program and the simulator do work.")}
                </p>`}
            ${this.askHide ? html`
                <label class="tick">
                    <input id="python_board_hide" type="checkbox" .checked=${this.hide}
                        @change=${(e: Event) => { this.hide = (e.target as HTMLInputElement).checked; }}>
                    <span>${msg("Don't show this again when I choose this board")}</span>
                </label>` : nothing}
        `;
    }

    static styles = css`
        :host {
            display: block;
            color: var(--dwengo-text, #1e2b11);
            font-family: var(--dwengo-font, sans-serif);
        }
        p {
            margin: 0 0 0.75rem;
        }
        h3 {
            margin: 1.25rem 0 0.5rem;
            font-size: 1rem;
            font-weight: 600;
        }
        ol,
        ul {
            margin: 0 0 0.75rem;
            padding-left: 1.5rem;
        }
        li {
            margin-bottom: 0.25rem;
        }
        .download {
            display: inline-flex;
            gap: 0.5rem;
            align-items: center;
            min-height: 2.75rem;
            padding: 0 1rem;
            border-radius: 4px;
            background: var(--dwengo-primary, #4e7d24);
            color: #fff;
            font-weight: 500;
            text-decoration: none;
        }
        .download:hover {
            background: var(--dwengo-primary-hover, #44701f);
        }
        .download:focus-visible {
            outline: 3px solid var(--dwengo-focus, #1b6ac9);
            outline-offset: 2px;
        }
        .material-symbols-outlined {
            font-family: "Material Symbols Outlined";
            font-size: 1.25rem;
            line-height: 1;
        }
        .aside {
            color: var(--dwengo-text-secondary, #56614b);
            font-size: 0.875rem;
        }
        .failed {
            color: var(--dwengo-error, #a3261a);
        }
        .warning {
            padding: 0.5rem 0.75rem;
            border-left: 4px solid var(--dwengo-warning, #b26a00);
            background: #fff6e5;
        }
        .tick {
            display: flex;
            gap: 0.5rem;
            align-items: flex-start;
            margin-top: 1rem;
        }
        .tick input {
            flex: none;
            width: 1.25rem;
            height: 1.25rem;
            margin: 0;
        }
    `;
}

export function showPythonBoard(options: PythonBoardOptions): void {
    const panel = document.createElement("dwengo-python-board-panel");
    panel.board = options.board;
    panel.drive = options.drive;
    panel.basepath = options.basepath;
    panel.folder = options.folder;
    panel.askHide = !!options.onClosed;
    const dialog = showDialog({
        id: "python-board-dialog",
        title: msg("Python on the board"),
        width: "36rem",
        buttons: [{ label: msg("Close"), value: "close", theme: "primary" }],
        body: panel,
    });
    void dialog.closed.then(() => options.onClosed?.(panel.hide));
}
