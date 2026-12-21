/**
 * The console of a board with MicroPython (REFACTORING_PLAN.md A18.4): how the upload goes, what
 * the program on the board prints, its error, a line to type for it, and "Stop". In the block view
 * it lies over the bottom of the editor pane (index.ejs); in the code view it is `docked`: the tab
 * "Board" of the code view's panel, next to the Output and the serial monitor. The IDE fills it from the upload session
 * (DwenguinoIDE/js/src/micropython/upload_session.ts) and acts on its events:
 * console-stop, console-input ({ text }), console-line ({ line }), console-help, console-close.
 */
import "@vaadin/button";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators.js";
import { localized, msg, str } from "@lit/localize";

/** The session's states, and "no-serial": this browser has no Web Serial. */
export type ConsoleState = "idle" | "connecting" | "sending" | "running" | "ended" | "error" | "stopping" | "stopped" | "failed" | "no-serial";
export type ConsoleFailure = "no-board" | "busy" | "no-python" | "lost" | "file";
export interface ConsoleError {
    type: string;
    message: string;
    line: number | null;
}
export type ConsoleNote = { kind: "old-firmware"; board: string; editor: string } | { kind: "other-firmware" };

/** The most text the console keeps: a program that prints for ever must not fill the page's memory. */
const MAX_TEXT = 100_000;

declare global {
    interface HTMLElementTagNameMap {
        "dwengo-python-console": PythonConsole;
    }
}

@localized()
@customElement("dwengo-python-console")
export class PythonConsole extends LitElement {
    @property({ type: Boolean, reflect: true }) open = false;
    /** In a panel that gives it its place and is closed there: always shown, without a close button. */
    @property({ type: Boolean, reflect: true }) docked = false;
    @property() state: ConsoleState = "idle";
    @property() failure: ConsoleFailure | null = null;
    @property({ attribute: false }) error: ConsoleError | null = null;
    @property({ attribute: false }) note: ConsoleNote | null = null;
    /** Share of the program that is sent, in state "sending". */
    @property({ type: Number }) progress = 0;
    /** Whether a line of the program can be shown (the code view is open). */
    @property({ type: Boolean }) lines = false;
    @state() private text = "";
    @query("#python_console_output") private output!: HTMLElement;

    /** Adds what the program printed. */
    write(text: string): void {
        const all = this.text + text.replace(/\r\n?/g, "\n");
        this.text = all.length > MAX_TEXT ? all.slice(all.indexOf("\n", all.length - MAX_TEXT) + 1) : all;
    }

    clear(): void {
        this.text = "";
    }

    protected updated(changed: Map<string, unknown>): void {
        if (changed.has("text") && this.output) {
            this.output.scrollTop = this.output.scrollHeight; // the newest line stays in view
        }
    }

    private send(name: string, detail?: unknown): void {
        this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
    }

    private status(): string {
        switch (this.state) {
            case "connecting": return msg("Connecting to the board…");
            case "sending": return msg(str`Sending the program to the board… ${Math.round(this.progress * 100)}%`);
            case "running": return msg("Your program is running on the board.");
            case "ended": return msg("Your program has ended.");
            case "stopping": return msg("Stopping…");
            case "stopped": return msg("Stopped. Your program is still on the board: it starts again when the board is switched on.");
            case "no-serial": return msg("This browser cannot send a program to the board. Use Chrome or Edge on a computer.");
            case "error": {
                const error = this.error;
                if (!error) {
                    return msg("Your program stopped with an error.");
                }
                const what = error.message ? `${error.type}: ${error.message}` : error.type;
                return error.line === null
                    ? msg(str`Your program stopped with an error: ${what}`)
                    : msg(str`Your program stopped with an error on line ${error.line}: ${what}`);
            }
            case "failed":
                switch (this.failure) {
                    case "no-board": return msg("No board was chosen. Connect the board with a USB cable and send the program again. A board that is not in the browser's list does not run Python yet.");
                    case "busy": return msg("The board is in use by another tab or program. Close it there and send the program again.");
                    case "lost": return msg("The connection with the board is gone. Check the USB cable and send the program again.");
                    case "file": return msg("The board could not keep the program. What the board said is below.");
                    default: return msg("The board does not answer. Press RESET on the board and send the program again.");
                }
            default: return msg("Nothing has been sent to the board yet.");
        }
    }

    private noteText(note: ConsoleNote): string {
        return note.kind === "old-firmware"
            ? msg(str`The firmware on the board (${note.board}) is older than the one of this editor (${note.editor}). Some parts of your program may not work.`)
            : msg("The MicroPython on this board is not Dwengo's firmware: programs that use the board's parts will not work.");
    }

    private onKey(event: KeyboardEvent): void {
        const input = event.target as HTMLInputElement;
        if (event.key === "Enter") {
            this.send("console-input", { text: input.value });
            input.value = "";
        }
    }

    render() {
        const bad = this.state === "error" || this.state === "failed" || this.state === "no-serial";
        const working = this.state === "connecting" || this.state === "sending" || this.state === "stopping";
        const help = this.state === "failed" && (this.failure === "no-board" || this.failure === "no-python");
        const line = this.state === "error" && this.lines ? this.error?.line ?? null : null;
        return html`
            <section aria-label=${msg("The board's console")}>
                <header>
                    <p id="python_console_status" class=${bad ? "status bad" : "status"} role="status" aria-live="polite">
                        ${working ? html`<span class="busy" aria-hidden="true"></span>` : nothing}
                        <span>${this.status()}</span>
                    </p>
                    <div class="buttons">
                        ${line !== null ? html`
                            <vaadin-button id="python_console_line" theme="small" @click=${() => this.send("console-line", { line })}>
                                ${msg(str`Show line ${line}`)}
                            </vaadin-button>` : nothing}
                        ${help ? html`
                            <vaadin-button id="python_console_help" theme="small" @click=${() => this.send("console-help")}>
                                ${msg("Python on the board")}
                            </vaadin-button>` : nothing}
                        ${this.state === "running" ? html`
                            <vaadin-button id="python_console_stop" theme="small error primary" @click=${() => this.send("console-stop")}>
                                ${msg("Stop")}
                            </vaadin-button>` : nothing}
                        <vaadin-button id="python_console_clear" theme="small tertiary" ?disabled=${this.text === ""} @click=${() => this.clear()}>
                            ${msg("Clear")}
                        </vaadin-button>
                        ${this.docked ? nothing : html`
                            <vaadin-button id="python_console_close" theme="small tertiary icon" aria-label=${msg("Close the console")}
                                title=${msg("Close the console")} @click=${() => this.send("console-close")}>
                                <span class="material-symbols-outlined" aria-hidden="true">close</span>
                            </vaadin-button>`}
                    </div>
                </header>
                ${this.note ? html`
                    <p id="python_console_note" class="note" role="note">
                        <span>${this.noteText(this.note)}</span>
                        <vaadin-button theme="small tertiary" @click=${() => this.send("console-help")}>${msg("Python on the board")}</vaadin-button>
                    </p>` : nothing}
                <pre id="python_console_output" role="log" aria-label=${msg("What your program prints")} tabindex="0">${this.text}</pre>
                <input id="python_console_input" type="text" autocomplete="off" spellcheck="false"
                    aria-label=${msg("A line for your program")}
                    placeholder=${msg("Type a line for your program and press Enter")}
                    ?disabled=${this.state !== "running"} @keydown=${this.onKey}>
            </section>
        `;
    }

    static styles = css`
        :host {
            position: absolute;
            right: 0;
            bottom: 0;
            left: 0;
            z-index: 80; /* above Blockly's toolbox (70) */
            height: min(17rem, 55%);
            display: none;
            background: var(--dwengo-surface, #fff);
            border-top: 2px solid var(--dwengo-primary, #4e7d24);
            box-shadow: 0 -4px 12px rgb(0 0 0 / 15%);
            color: var(--dwengo-text, #1e2b11);
            font-family: var(--dwengo-font, sans-serif);
        }
        :host([open]) {
            display: block;
        }
        :host([docked]) {
            position: static;
            z-index: auto;
            height: auto;
            display: flex;
            flex-direction: column;
            border-top: none;
            box-shadow: none;
        }
        :host([docked]) section {
            flex: 1 1 auto;
            min-height: 0;
            height: auto;
        }
        section {
            display: flex;
            flex-direction: column;
            height: 100%;
        }
        header {
            flex: none;
            display: flex;
            gap: 0.75rem;
            align-items: center;
            justify-content: space-between;
            padding: 0.25rem 0.5rem 0.25rem 0.75rem;
            background: var(--dwengo-surface-alt, #f4f6f1);
            border-bottom: 1px solid var(--dwengo-border, #d6dbd0);
        }
        .status {
            display: flex;
            gap: 0.5rem;
            align-items: center;
            min-width: 0;
            margin: 0;
            font-weight: 500;
        }
        .status.bad {
            color: var(--dwengo-error, #a3261a);
        }
        .busy {
            flex: none;
            width: 1rem;
            height: 1rem;
            border: 2px solid var(--dwengo-border, #d6dbd0);
            border-top-color: var(--dwengo-primary, #4e7d24);
            border-radius: 50%;
            animation: turn 0.9s linear infinite;
        }
        @keyframes turn {
            to { transform: rotate(360deg); }
        }
        @media (prefers-reduced-motion: reduce) {
            .busy { animation: none; }
        }
        .buttons {
            flex: none;
            display: flex;
            gap: 0.25rem;
            align-items: center;
        }
        .material-symbols-outlined {
            font-family: "Material Symbols Outlined";
            font-size: 1.25rem;
            line-height: 1;
        }
        .note {
            flex: none;
            display: flex;
            gap: 0.5rem;
            align-items: center;
            margin: 0;
            padding: 0.25rem 0.75rem;
            border-left: 4px solid var(--dwengo-warning, #b26a00);
            background: #fff6e5;
            font-size: 0.875rem;
        }
        pre {
            flex: 1 1 auto;
            min-height: 0;
            margin: 0;
            padding: 0.5rem 0.75rem;
            overflow: auto;
            font-family: var(--dwengo-font-mono, ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace);
            font-size: 0.9375rem;
            line-height: 1.4;
            white-space: pre-wrap;
            overflow-wrap: anywhere;
        }
        pre:focus-visible,
        input:focus-visible {
            outline: 2px solid var(--dwengo-focus, #1b6ac9);
            outline-offset: -2px;
        }
        input {
            flex: none;
            box-sizing: border-box;
            width: 100%;
            min-height: 2.25rem;
            padding: 0 0.75rem;
            border: none;
            border-top: 1px solid var(--dwengo-border, #d6dbd0);
            background: var(--dwengo-surface, #fff);
            color: inherit;
            font: inherit;
            font-family: var(--dwengo-font-mono, ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace);
        }
        input:disabled {
            background: var(--dwengo-surface-alt, #f4f6f1);
        }
    `;
}
