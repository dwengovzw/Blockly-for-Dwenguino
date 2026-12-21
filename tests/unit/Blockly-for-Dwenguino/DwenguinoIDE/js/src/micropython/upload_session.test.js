/** @jest-environment node */
// A program on its way to a board and while it runs there (A18.4), against a made-up board.
import { describe, expect, test } from "@jest/globals";
import { UploadSession } from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/micropython/upload_session.ts";
import { fakeTransport, makeFakeBoard } from "../../../../../../fixtures/micropython/fake_board.js";

function setUp(options = {}, sessionOptions = {}) {
    const board = makeFakeBoard(options);
    const made = { board, transport: null, opened: 0, states: [], output: "", notes: [] };
    made.session = new UploadSession({
        open: async () => {
            made.opened++;
            made.transport = fakeTransport(board);
            return made.transport;
        },
        ...sessionOptions,
    });
    made.session.onChange = () => {
        if (made.states.at(-1) !== made.session.state) {
            made.states.push(made.session.state);
        }
    };
    made.session.onOutput = (text) => { made.output += text; };
    made.session.onNote = (note) => made.notes.push(note);
    made.until = async (...states) => {
        for (let i = 0; i < 400 && !states.includes(made.session.state); i++) {
            await new Promise((resolve) => setTimeout(resolve, 5));
        }
        expect(states).toContain(made.session.state);
    };
    return made;
}

describe("upload", () => {
    test("the program is kept as main.py, runs and ends", async () => {
        const t = setUp();
        await t.session.upload("print('hello')\n");
        await t.until("ended");
        expect(t.board.files["main.py"]).toBe("print('hello')\n");
        expect(t.output).toBe("hello\r\n");
        expect(t.states).toEqual(["connecting", "sending", "running", "ended"]);
        expect(t.session.error).toBeNull();
    });

    test("a Python error is read from what the program printed", async () => {
        const t = setUp();
        await t.session.upload("print('one')\nprint(nothing)\n");
        await t.until("error");
        expect(t.session.error).toEqual({ type: "NameError", message: "name 'nothing' isn't defined", line: 2 });
        expect(t.output).toContain("NameError");
    });

    test("a second upload stops the running program and uses the same port", async () => {
        const t = setUp();
        await t.session.upload("while True:\n    pass\n");
        await t.until("running");
        expect(t.board.running).toBe(true);
        t.output = "";
        await t.session.upload("print('second')\n");
        await t.until("ended");
        expect(t.opened).toBe(1);
        expect(t.output).toBe("second\r\n"); // nothing of the stopped program
        expect(t.session.error).toBeNull();
    });

    test("a line typed for the program", async () => {
        const t = setUp();
        await t.session.upload("name = input('Name? ')\nprint('Hello', name)\n");
        await t.until("running");
        await new Promise((resolve) => setTimeout(resolve, 20));
        await t.session.send("Tom");
        await t.until("ended");
        expect(t.output).toBe("Name? Tom\r\nHello Tom\r\n");
    });
});

describe("stop", () => {
    test("restarts MicroPython without the program and puts the board's parts in their start state", async () => {
        const t = setUp();
        await t.session.upload("while True:\n    pass\n");
        await t.until("running");
        t.board.log.length = 0;
        await t.session.stop();
        expect(t.session.state).toBe("stopped");
        expect(t.board.running).toBe(false);
        expect(t.board.log).toEqual(["stop", "stop", "restart", "import"]);
        expect(t.board.files["main.py"]).toBeDefined(); // the program stays on the board
        expect(t.output).not.toContain("KeyboardInterrupt");
    });

    test("does nothing when no program runs", async () => {
        const t = setUp();
        await t.session.stop();
        expect(t.session.state).toBe("idle");
        expect(t.opened).toBe(0);
    });
});

describe("what can go wrong", () => {
    test("no port chosen, or the port in use", async () => {
        for (const [kind, failure] of [["none-chosen", "no-board"], ["busy", "busy"]]) {
            const session = new UploadSession({ open: async () => { throw Object.assign(new Error(kind), { kind }); } });
            await session.upload("print('x')\n");
            expect([session.state, session.failure]).toEqual(["failed", failure]);
        }
    });

    test("a board that does not answer; the next upload opens the port again", async () => {
        const t = setUp({ silent: true });
        await t.session.upload("print('x')\n");
        expect([t.session.state, t.session.failure]).toEqual(["failed", "no-python"]);
        expect(t.transport.closed).toBe(true);
        t.board.silent = false;
        await t.session.upload("print('x')\n");
        await t.until("ended");
        expect(t.opened).toBe(2);
    }, 15000);

    test("the cable comes out while the program runs", async () => {
        const t = setUp();
        await t.session.upload("while True:\n    pass\n");
        await t.until("running");
        t.transport.pull();
        expect([t.session.state, t.session.failure]).toEqual(["failed", "lost"]);
        await t.session.upload("print('back')\n");
        await t.until("ended");
        expect(t.opened).toBe(2);
    });

    test("the board cannot keep the program", async () => {
        const t = setUp({ full: true });
        await t.session.upload("print('x')\n");
        expect([t.session.state, t.session.failure]).toEqual(["failed", "file"]);
        expect(t.session.detail).toContain("OSError");
    });
});

describe("the firmware on the board", () => {
    const compareVersions = (a, b) => (a === b ? 0 : a < b ? -1 : 1);

    test("an older firmware gives a note, once per connection, and the program still runs", async () => {
        const t = setUp({ version: "0.1.0" }, { editorFirmware: () => "0.2.0", compareVersions });
        await t.session.upload("print('x')\n");
        await t.until("ended");
        await t.session.upload("print('x')\n");
        await t.until("ended");
        expect(t.notes).toEqual([{ kind: "old-firmware", board: "0.1.0", editor: "0.2.0" }]);
    });

    test("the same or a newer firmware gives none", async () => {
        const t = setUp({ version: "0.2.0" }, { editorFirmware: () => "0.2.0", compareVersions });
        await t.session.upload("print('x')\n");
        await t.until("ended");
        expect(t.notes).toEqual([]);
    });

    test("a MicroPython that is not Dwengo's gives a note", async () => {
        const t = setUp({ version: null });
        await t.session.upload("print('x')\n");
        await t.until("ended");
        expect(t.notes).toEqual([{ kind: "other-firmware" }]);
    });
});
