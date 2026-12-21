// A made-up board with MicroPython, for the tests of the editor's upload (A18.4): it answers
// the raw REPL as MicroPython 1.29 does on the Dwenguino V3 (checked against a real board) and
// "runs" main.py as far as the tests need: print('...') lines, input('...'), a name that does
// not exist, a line without its colon, and `while True` (runs until it is stopped).
//
// One function without anything from outside it, so that the smoke test can also put it in the
// page (as text) behind a made-up navigator.serial.
export function makeFakeBoard(options = {}) {
    const version = options.version === undefined ? "0.2.0" : options.version; // null: no dwenguino package
    const BANNER = 'MicroPython v1.29.0 on 2026-12-21; Dwenguino V3 with ESP32-S3\r\nType "help()" for more information.\r\n>>> ';
    const decoder = new TextDecoder();
    const encoder = new TextEncoder();
    const board = {
        /** The files on the board. */
        files: {},
        /** Everything done to the board, for the tests: "stop", "restart", "run", "import". */
        log: [],
        /** Set by the user of the board: called with the bytes the board sends. */
        onSend: null,
        /** True while main.py runs. */
        running: false,
        /** Does not answer at all, as a board without MicroPython. */
        silent: !!options.silent,
        receive,
    };
    let raw = false;
    let buffer = "";
    let open = null; // the file being written
    let program = null; // the lines of main.py still to run
    let line = 0;
    let waitsForInput = false;
    let typed = "";

    function send(text) {
        if (text && board.onSend) {
            board.onSend(encoder.encode(text));
        }
    }

    function bytesOf(literal) { // b'...' as board_link.ts writes it
        const out = [];
        for (let i = 0; i < literal.length; i++) {
            if (literal[i] === "\\" && literal[i + 1] === "x") {
                out.push(parseInt(literal.slice(i + 2, i + 4), 16));
                i += 3;
            } else if (literal[i] === "\\") {
                out.push(literal.charCodeAt(i + 1));
                i += 1;
            } else {
                out.push(literal.charCodeAt(i));
            }
        }
        return out;
    }

    function exec(code) {
        let match;
        if ((match = /^_f = open\("([^"]+)", 'wb'\)$/.exec(code))) {
            if (options.full) {
                return ["", "Traceback (most recent call last):\r\n  File \"<stdin>\", line 1, in <module>\r\nOSError: 28\r\n"];
            }
            open = { name: match[1], bytes: [] };
            return ["", ""];
        }
        if ((match = /^_f\.write\(b'(.*)'\)$/s.exec(code)) && open) {
            open.bytes.push(...bytesOf(match[1]));
            return ["", ""];
        }
        if ((match = /^_f\.close\(\)[\s\S]*os\.rename\("([^"]+)", "([^"]+)"\)$/.exec(code)) && open) {
            board.files[match[2]] = new TextDecoder().decode(new Uint8Array(open.bytes));
            open = null;
            return ["", ""];
        }
        if (/^import dwenguino(\nprint\(dwenguino\.__version__\))?$/.test(code)) {
            if (version === null) {
                return ["", "Traceback (most recent call last):\r\n  File \"<stdin>\", line 1, in <module>\r\nImportError: no module named 'dwenguino'\r\n"];
            }
            board.log.push("import");
            return [code.includes("print") ? version + "\r\n" : "", ""];
        }
        return ["", "Traceback (most recent call last):\r\n  File \"<stdin>\", line 1, in <module>\r\nNotImplementedError: the made-up board does not know this\r\n"];
    }

    function end(text = "") {
        board.running = false;
        program = null;
        waitsForInput = false;
        send(text + BANNER);
    }

    function step() { // runs main.py until it ends, waits or loops for ever
        while (program && line < program.length) {
            const text = program[line++];
            let match;
            if (/^\s*(#.*)?$/.test(text) || /^(from|import) /.test(text)) {
                continue;
            }
            if (/^(if|while|for|def) .*[^:]$/.test(text)) {
                return end(`Traceback (most recent call last):\r\n  File "main.py", line ${line}\r\nSyntaxError: invalid syntax\r\n`);
            }
            if (/^while True:/.test(text)) {
                send("tick\r\n");
                return; // runs until Ctrl-C
            }
            if ((match = /^print\('([^']*)'\)$/.exec(text))) {
                send(match[1] + "\r\n");
            } else if ((match = /^(\w+) = input\('([^']*)'\)$/.exec(text))) {
                send(match[2]);
                waitsForInput = true;
                typed = "";
                return;
            } else if ((match = /^print\('([^']*)', (\w+)\)$/.exec(text))) {
                send(`${match[1]} ${typed}\r\n`);
            } else if ((match = /^print\((\w+)\)$/.exec(text))) {
                return end(`Traceback (most recent call last):\r\n  File "main.py", line ${line}, in <module>\r\nNameError: name '${match[1]}' isn't defined\r\n`);
            }
        }
        end();
    }

    function receive(data) {
        if (board.silent) {
            return;
        }
        for (const char of decoder.decode(data, { stream: true })) {
            if (char === "\x03") {
                board.log.push("stop");
                buffer = "";
                if (board.running) {
                    end(`Traceback (most recent call last):\r\n  File "main.py", line ${line}, in <module>\r\nKeyboardInterrupt: \r\n`);
                } else if (!raw) {
                    send("\r\n>>> ");
                }
            } else if (board.running) {
                if (waitsForInput) {
                    if (char === "\n") {
                        waitsForInput = false;
                        send("\r\n");
                        step();
                    } else if (char !== "\r") {
                        typed += char;
                        send(char);
                    }
                }
            } else if (char === "\x01") {
                raw = true;
                buffer = "";
                send("raw REPL; CTRL-B to exit\r\n>");
            } else if (char === "\x02") {
                raw = false;
                buffer = "";
                send("\r\n" + BANNER);
            } else if (char === "\x04" && raw) {
                if (buffer === "") {
                    board.log.push("restart");
                    send("OK\r\nMPY: soft reboot\r\nraw REPL; CTRL-B to exit\r\n>");
                } else {
                    const [out, err] = exec(buffer);
                    buffer = "";
                    send(`OK${out}\x04${err}\x04>`);
                }
            } else if (char === "\x04") {
                board.log.push("run");
                send("\r\nMPY: soft reboot\r\n");
                if (board.files["main.py"] === undefined) {
                    send(BANNER);
                } else {
                    board.running = true;
                    program = board.files["main.py"].split("\n");
                    line = 0;
                    step();
                }
            } else if (raw) {
                buffer += char;
            }
        }
    }
    return board;
}

/** The board behind the Transport of board_link.ts; `pull()` is the cable that comes out. */
export function fakeTransport(board) {
    const transport = {
        onData: null,
        onClosed: null,
        closed: false,
        write: async (data) => {
            if (transport.closed) {
                throw new Error("closed");
            }
            board.receive(data);
        },
        close: async () => { transport.closed = true; },
        pull: () => { transport.closed = true; transport.onClosed?.(); },
    };
    // The board answers a moment later, as over a cable.
    board.onSend = (data) => { setTimeout(() => { if (!transport.closed) { transport.onData?.(data); } }, 0); };
    return transport;
}
