/**
 * A program on its way to a board with MicroPython, and while it runs there (A18.4): "upload"
 * stops what runs, writes the program as main.py (so it starts again at every power-on) and
 * restarts the board; "stop" restarts it without the program, so that what it switched on goes
 * off. The page shows `state` and what `onOutput` gives. Without the DOM: the port is whatever
 * `open` gives. Tested with a made-up board in tests/unit/.../micropython/upload_session.test.js.
 */
import { BoardError, BoardLink, type LinkTimers, type Transport } from "./board_link";
import { readPythonError, type PythonError } from "./python_error";

/** The program's file on the board: MicroPython runs it at every start. */
export const PROGRAM_FILE = "main.py";

export type SessionState =
    | "idle" // nothing sent yet
    | "connecting" // the port is being opened, the running program stopped
    | "sending" // the program is being written
    | "running"
    | "ended" // the program ran to its end
    | "error" // the program stopped with a Python error (see `error`)
    | "stopping"
    | "stopped" // stopped by the user
    | "failed"; // the program did not get to the board (see `failure`)

export type Failure =
    | "no-board" // no port chosen: no board, or one without MicroPython
    | "busy" // the port is open elsewhere
    | "no-python" // the board does not answer as MicroPython
    | "lost" // the cable was pulled
    | "file"; // the board could not keep the program (its storage is full or broken)

/** Something the user should know that is no failure. */
export type Note =
    | { kind: "old-firmware"; board: string; editor: string }
    | { kind: "other-firmware" }; // MicroPython without the dwenguino package

export interface SessionOptions {
    /** Opens the port. It may reject with an error that has `kind` "none-chosen" or "busy". */
    open: () => Promise<Transport>;
    /** The firmware version the editor offers ("" when unknown): an older one on the board gives a note. */
    editorFirmware?: () => Promise<string> | string;
    /** -1 when version a is older than b (firmware_model.ts). */
    compareVersions?: (a: string, b: string) => number;
    timers?: LinkTimers;
}

/** How much of the program's last output is kept to find its error in. */
const TAIL = 6000;

export class UploadSession {
    state: SessionState = "idle";
    failure: Failure | null = null;
    /** The Python error of state "error". */
    error: PythonError | null = null;
    /** The board's own words about a failure, for the console. */
    detail = "";
    /** Share of the program that is written, in state "sending". */
    progress = 0;

    onChange: (() => void) | null = null;
    onOutput: ((text: string) => void) | null = null;
    onNote: ((note: Note) => void) | null = null;

    private link: BoardLink | null = null;
    private tail = "";
    private checkedFirmware = false;

    private options: SessionOptions;

    constructor(options: SessionOptions) {
        this.options = options;
    }

    /** True while a command is on its way: upload and stop wait for it. */
    get busy(): boolean {
        return this.state === "connecting" || this.state === "sending" || this.state === "stopping";
    }

    private set(state: SessionState, failure: Failure | null = null, detail = ""): void {
        this.state = state;
        this.failure = failure;
        this.detail = detail;
        if (state !== "error") {
            this.error = null;
        }
        this.onChange?.();
    }

    private fail(error: unknown): void {
        const kind = (error as { kind?: string } | null)?.kind;
        if (kind === "none-chosen") {
            this.set("failed", "no-board");
        } else if (kind === "busy") {
            this.set("failed", "busy");
        } else if (kind === "closed") {
            this.drop();
            this.set("failed", "lost");
        } else if (kind === "python") {
            this.set("failed", "file", (error as BoardError).detail);
        } else {
            // No answer, or the port itself failed: close it, so the next upload starts afresh.
            const link = this.link;
            this.drop();
            void link?.close().catch(() => undefined);
            this.set("failed", "no-python", kind === "no-answer" ? "" : String((error as Error)?.message ?? error));
        }
    }

    private drop(): void {
        if (this.link) {
            this.link.onOutput = this.link.onEnded = this.link.onClosed = null;
        }
        this.link = null;
        this.checkedFirmware = false;
    }

    private async connect(): Promise<BoardLink> {
        if (this.link && !this.link.isClosed) {
            return this.link;
        }
        this.drop();
        const link = new BoardLink(await this.options.open(), this.options.timers);
        link.onClosed = () => {
            if (this.link !== link) {
                return;
            }
            const working = this.busy || this.state === "running";
            this.drop();
            if (working) {
                this.set("failed", "lost");
            }
        };
        this.link = link;
        return link;
    }

    private async checkFirmware(link: BoardLink): Promise<void> {
        if (this.checkedFirmware) {
            return;
        }
        this.checkedFirmware = true;
        const board = await link.moduleVersion();
        if (board === "") {
            this.onNote?.({ kind: "other-firmware" });
            return;
        }
        const editor = (await this.options.editorFirmware?.()) ?? "";
        if (editor && this.options.compareVersions && this.options.compareVersions(board, editor) < 0) {
            this.onNote?.({ kind: "old-firmware", board, editor });
        }
    }

    /** Sends the program to the board and starts it. */
    async upload(code: string): Promise<void> {
        if (this.busy) {
            return;
        }
        this.progress = 0;
        this.set("connecting");
        try {
            const link = await this.connect();
            link.onOutput = link.onEnded = null;
            await link.enterRaw();
            await this.checkFirmware(link);
            this.set("sending");
            await link.writeFile(PROGRAM_FILE, code, (share) => {
                this.progress = share;
                this.onChange?.();
            });
            this.tail = "";
            link.onOutput = (text) => {
                this.tail = (this.tail + text).slice(-TAIL);
                this.onOutput?.(text);
            };
            link.onEnded = () => {
                link.onOutput = link.onEnded = null;
                this.error = readPythonError(this.tail, PROGRAM_FILE);
                this.set(this.error ? "error" : "ended");
            };
            await link.run();
            if (this.state === "sending") { // a very short program may have ended already
                this.set("running");
            }
        } catch (error) {
            this.fail(error);
        }
    }

    /**
     * Stops the program and restarts MicroPython without it: motors, LEDs and sound go off. The
     * program stays on the board and starts again at the next power-on.
     */
    async stop(): Promise<void> {
        const link = this.link;
        if (this.state !== "running" || !link) {
            return;
        }
        link.onOutput = link.onEnded = null;
        this.set("stopping");
        try {
            await link.enterRaw();
            await link.restart();
            await link.leaveRaw();
            this.set("stopped");
        } catch (error) {
            this.fail(error);
        }
    }

    /** A line for the running program's input(). */
    async send(text: string): Promise<void> {
        if (this.state === "running" && this.link) {
            await this.link.sendLine(text).catch(() => undefined);
        }
    }

    /** Lets go of the port (the program on the board runs on). */
    async disconnect(): Promise<void> {
        const link = this.link;
        this.drop();
        await link?.close().catch(() => undefined);
        if (this.busy || this.state === "running") {
            this.set("idle");
        }
    }
}
