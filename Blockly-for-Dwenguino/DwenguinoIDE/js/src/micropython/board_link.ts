/**
 * Talks to MicroPython on a board (REFACTORING_PLAN.md A18.4): stops what runs, writes a file,
 * restarts, and passes on what the program prints. It speaks MicroPython's "raw REPL" (Ctrl-A:
 * code in, Ctrl-D to run it, then its output and its error, each closed by Ctrl-D) over a
 * Transport, which is the USB serial port in the browser (web_serial.ts) and a made-up board in
 * the tests. Without the DOM; tested in tests/unit/.../micropython/board_link.test.js.
 */

/** The wire to the board: bytes out, bytes in. */
export interface Transport {
    write(data: Uint8Array): Promise<void>;
    close(): Promise<void>;
    /** Set by the link: called with what the board sends. */
    onData: ((data: Uint8Array) => void) | null;
    /** Set by the link: called once when the wire is gone (the cable is pulled). */
    onClosed: (() => void) | null;
}

/** Why the board did not do what was asked. `kind` is what the editor explains; `detail` is for the console. */
export class BoardError extends Error {
    readonly kind: "no-answer" | "python" | "closed";
    readonly detail: string;

    constructor(kind: "no-answer" | "python" | "closed", detail = "") {
        super(detail ? `${kind}: ${detail}` : kind);
        this.kind = kind;
        this.detail = detail;
    }
}

const CTRL_A = "\x01"; // to the raw REPL
const CTRL_B = "\x02"; // to the normal prompt
const CTRL_C = "\x03"; // stops the running program
const CTRL_D = "\x04"; // runs what was sent (raw REPL), or restarts MicroPython

const RAW_PROMPT = "raw REPL; CTRL-B to exit\r\n>";
const PROMPT = ">>> ";
/** The second line MicroPython prints before its prompt, after a start and when a program ends. */
const BANNER_END = `Type "help()" for more information.\r\n${PROMPT}`;
const BANNER_START = "MicroPython v";
const REBOOT_LINE = "MPY: soft reboot\r\n";

/** Bytes per write and the pause after it: MicroPython reads the raw REPL without flow control. */
const CHUNK = 256;
const CHUNK_PAUSE_MS = 10;
/** Bytes of a file per command: the command itself stays far below what the board holds in memory. */
const FILE_CHUNK = 384;

export interface LinkTimers {
    setTimeout: (run: () => void, ms: number) => unknown;
    clearTimeout: (timer: unknown) => void;
}

const encoder = new TextEncoder();

/** `text` as a Python bytes literal, e.g. b'a\\n\\xc3\\xa9'. */
export function pythonBytes(data: Uint8Array): string {
    let out = "b'";
    for (const byte of data) {
        if (byte === 0x27 || byte === 0x5c) {
            out += "\\" + String.fromCharCode(byte);
        } else if (byte >= 0x20 && byte < 0x7f) {
            out += String.fromCharCode(byte);
        } else {
            out += "\\x" + byte.toString(16).padStart(2, "0");
        }
    }
    return out + "'";
}

/**
 * How much of the end of `text` may be the start of MicroPython's banner and prompt, which
 * follow a program that has ended: "whole" when all of it is there.
 */
function bannerAt(text: string): "no" | "part" | "whole" {
    if (text.length <= BANNER_START.length) {
        return BANNER_START.startsWith(text) ? "part" : "no";
    }
    if (!text.startsWith(BANNER_START)) {
        return "no";
    }
    const lineEnd = text.indexOf("\r\n");
    if (lineEnd < 0) {
        return text.length < 200 && !text.includes("\n") ? "part" : "no";
    }
    const rest = text.slice(lineEnd + 2);
    if (rest === BANNER_END) {
        return "whole";
    }
    return BANNER_END.startsWith(rest) ? "part" : "no";
}

/**
 * What a running program prints, without MicroPython's own lines around it: `feed` gives the
 * text to show, and `ended` becomes true when the prompt is back, so the program is over.
 */
export class ProgramOutput {
    ended = false;
    private held = "";
    private start = true;

    feed(text: string): string {
        if (this.ended) {
            return "";
        }
        let pending = this.held + text;
        if (this.start) {
            // The restart is echoed first: "\r\nMPY: soft reboot\r\n".
            const lead = "\r\n" + REBOOT_LINE;
            if (lead.startsWith(pending)) {
                this.held = pending;
                return "";
            }
            if (pending.startsWith(lead)) {
                pending = pending.slice(lead.length);
            } else if (pending.startsWith(REBOOT_LINE)) {
                pending = pending.slice(REBOOT_LINE.length);
            }
            this.start = false;
        }
        // Hold back what may be the banner; it starts at an "M".
        for (let at = pending.indexOf("M"); at >= 0; at = pending.indexOf("M", at + 1)) {
            const state = bannerAt(pending.slice(at));
            if (state === "whole") {
                this.ended = true;
                this.held = "";
                return pending.slice(0, at);
            }
            if (state === "part") {
                this.held = pending.slice(at);
                return pending.slice(0, at);
            }
        }
        this.held = "";
        return pending;
    }
}

export class BoardLink {
    /** What the running program prints (only between run() and the next command). */
    onOutput: ((text: string) => void) | null = null;
    /** The program that run() started is over: the prompt is back. */
    onEnded: (() => void) | null = null;
    /** The wire is gone. */
    onClosed: (() => void) | null = null;

    private received = "";
    private decoder = new TextDecoder();
    private waiting: { ending: string; done: (text: string) => void } | null = null;
    private program: ProgramOutput | null = null;
    private closed = false;
    private failWaiting: ((error: BoardError) => void) | null = null;

    private transport: Transport;
    private timers: LinkTimers;

    constructor(transport: Transport, timers?: LinkTimers) {
        this.transport = transport;
        this.timers = timers ?? { setTimeout: (run, ms) => setTimeout(run, ms), clearTimeout: (t) => clearTimeout(t as ReturnType<typeof setTimeout>) };
        transport.onData = (data) => this.take(data);
        transport.onClosed = () => {
            this.closed = true;
            this.program = null;
            this.failWaiting?.(new BoardError("closed"));
            this.onClosed?.();
        };
    }

    get isClosed(): boolean {
        return this.closed;
    }

    private take(data: Uint8Array): void {
        const text = this.decoder.decode(data, { stream: true });
        if (this.program) {
            const shown = this.program.feed(text);
            if (shown) {
                this.onOutput?.(shown);
            }
            if (this.program.ended) {
                this.program = null;
                this.onEnded?.();
            }
            return;
        }
        this.received += text;
        this.check();
    }

    private check(): void {
        if (!this.waiting) {
            return;
        }
        const at = this.received.indexOf(this.waiting.ending);
        if (at >= 0) {
            const before = this.received.slice(0, at);
            this.received = this.received.slice(at + this.waiting.ending.length);
            const done = this.waiting.done;
            this.waiting = null;
            done(before);
        }
    }

    /** What the board sent up to `ending` (without it); fails when that takes longer than `ms`. */
    private readUntil(ending: string, ms: number): Promise<string> {
        if (this.closed) {
            return Promise.reject(new BoardError("closed"));
        }
        return new Promise((resolve, reject) => {
            const timer = this.timers.setTimeout(() => {
                this.waiting = null;
                this.failWaiting = null;
                reject(new BoardError("no-answer", this.received.slice(-200)));
            }, ms);
            const finish = () => {
                this.timers.clearTimeout(timer);
                this.failWaiting = null;
            };
            this.failWaiting = (error) => {
                finish();
                this.waiting = null;
                reject(error);
            };
            this.waiting = { ending, done: (text) => { finish(); resolve(text); } };
            this.check();
        });
    }

    private pause(ms: number): Promise<void> {
        return new Promise((resolve) => this.timers.setTimeout(resolve, ms));
    }

    private async write(text: string): Promise<void> {
        if (this.closed) {
            throw new BoardError("closed");
        }
        const data = encoder.encode(text);
        for (let start = 0; start < data.length; start += CHUNK) {
            await this.transport.write(data.subarray(start, start + CHUNK));
            if (start + CHUNK < data.length) {
                await this.pause(CHUNK_PAUSE_MS);
            }
        }
    }

    /**
     * Stops the running program and waits for the raw REPL. A board that does not answer has no
     * MicroPython on it (or is not this kind of board): BoardError "no-answer".
     */
    async enterRaw(): Promise<void> {
        this.program = null;
        let last: unknown;
        for (let attempt = 0; attempt < 3; attempt++) {
            await this.write("\r" + CTRL_C + CTRL_C);
            await this.pause(200); // the program's last words and its KeyboardInterrupt
            this.received = "";
            await this.write("\r" + CTRL_A);
            try {
                await this.readUntil(RAW_PROMPT, 1500);
                return;
            } catch (error) {
                last = error;
                if (error instanceof BoardError && error.kind === "closed") {
                    throw error;
                }
            }
        }
        throw last;
    }

    /** Runs code in the raw REPL and gives what it printed. A Python error: BoardError "python" with the traceback. */
    async exec(code: string, ms = 5000): Promise<string> {
        await this.write(code);
        await this.write(CTRL_D);
        await this.readUntil("OK", 2000);
        const out = await this.readUntil(CTRL_D, ms);
        const err = await this.readUntil(CTRL_D, ms);
        await this.readUntil(">", 2000);
        if (err) {
            throw new BoardError("python", err);
        }
        return out;
    }

    /**
     * Writes a file on the board. It is written beside the old one and put in its place at the
     * end, so that a cable pulled half-way leaves the old file.
     */
    async writeFile(name: string, text: string, onProgress?: (share: number) => void): Promise<void> {
        const data = encoder.encode(text);
        const path = JSON.stringify(name);
        const temporary = JSON.stringify(name + ".new");
        await this.exec(`_f = open(${temporary}, 'wb')`);
        for (let start = 0; start < data.length; start += FILE_CHUNK) {
            await this.exec(`_f.write(${pythonBytes(data.subarray(start, start + FILE_CHUNK))})`);
            onProgress?.(Math.min(1, (start + FILE_CHUNK) / data.length));
        }
        await this.exec(
            `_f.close()\ndel _f\nimport os\ntry:\n    os.remove(${path})\nexcept OSError:\n    pass\nos.rename(${temporary}, ${path})`,
            10000
        );
    }

    /**
     * The version of the `dwenguino` package in the board's firmware; "" when the board's
     * MicroPython has none (it is not Dwengo's firmware).
     */
    async moduleVersion(): Promise<string> {
        try {
            return (await this.exec("import dwenguino\nprint(dwenguino.__version__)", 8000)).trim();
        } catch (error) {
            if (error instanceof BoardError && error.kind === "python") {
                return "";
            }
            throw error;
        }
    }

    /**
     * Restarts MicroPython without running main.py (from the raw REPL): the program's variables
     * are gone and its PWM signals stop. With `quiet`, the board's own parts go back to their
     * start state too (LEDs off, display empty), as far as the firmware has the dwenguino package.
     */
    async restart(quiet = true): Promise<void> {
        await this.write(CTRL_D);
        await this.readUntil(RAW_PROMPT, 5000);
        if (quiet) {
            try {
                await this.exec("import dwenguino", 8000);
            } catch (error) {
                if (!(error instanceof BoardError) || error.kind !== "python") {
                    throw error;
                }
            }
        }
    }

    /** Leaves the raw REPL: the board waits at its normal prompt. */
    async leaveRaw(): Promise<void> {
        await this.write(CTRL_B);
        await this.readUntil(PROMPT, 2000);
    }

    /**
     * From the raw REPL: restarts MicroPython, which runs main.py. What the program prints goes
     * to onOutput until it ends (onEnded) or the next command.
     */
    async run(): Promise<void> {
        await this.leaveRaw();
        this.received = "";
        this.program = new ProgramOutput();
        await this.write(CTRL_D);
    }

    /** A line for the running program's input(). */
    async sendLine(text: string): Promise<void> {
        await this.write(text.replace(/[\x00-\x1f]/g, "") + "\r\n");
    }

    async close(): Promise<void> {
        this.closed = true;
        this.program = null;
        await this.transport.close();
    }
}
