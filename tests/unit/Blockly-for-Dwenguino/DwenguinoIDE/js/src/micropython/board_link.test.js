/** @jest-environment node */
// Talking to MicroPython on a board (A18.4), against a made-up board.
import { describe, expect, test } from "@jest/globals";
import { BoardLink, ProgramOutput, pythonBytes } from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/micropython/board_link.ts";
import { fakeTransport, makeFakeBoard } from "../../../../../../fixtures/micropython/fake_board.js";

const BANNER = 'MicroPython v1.29.0 on 2026-12-21; Dwenguino V3 with ESP32-S3\r\nType "help()" for more information.\r\n>>> ';

describe("a text as Python bytes", () => {
    test("quotes, backslashes, line ends and other letters are escaped", () => {
        expect(pythonBytes(new TextEncoder().encode("a'b\\c\n"))).toBe("b'a\\'b\\\\c\\x0a'");
        expect(pythonBytes(new TextEncoder().encode("é"))).toBe("b'\\xc3\\xa9'");
    });
});

describe("what a program prints", () => {
    const feedAll = (parts) => {
        const output = new ProgramOutput();
        return [parts.map((part) => output.feed(part)).join(""), output.ended];
    };

    test("MicroPython's own lines are left out, and the prompt ends the program", () => {
        expect(feedAll(["\r\nMPY: soft reboot\r\nhello\r\n" + BANNER])).toEqual(["hello\r\n", true]);
    });

    test("the same in pieces of one letter", () => {
        expect(feedAll([..."\r\nMPY: soft reboot\r\nhello\r\nMore\r\n" + BANNER])).toEqual(["hello\r\nMore\r\n", true]);
    });

    test("a program that goes on has not ended, and a text without a line end is shown at once", () => {
        expect(feedAll(["\r\nMPY: soft reboot\r\n", "Name? "])).toEqual(["Name? ", false]);
    });

    test("a program may print what looks like the start of the banner", () => {
        expect(feedAll(["MPY: soft reboot\r\n", "MicroPython v9 is fun\r\n", "M", "ore\r\n"])).toEqual(["MicroPython v9 is fun\r\nMore\r\n", false]);
    });

    test("the prompt right after a text without a line end", () => {
        expect(feedAll(["MPY: soft reboot\r\nno line end" + BANNER])).toEqual(["no line end", true]);
    });
});

describe("the link", () => {
    const connect = (options) => {
        const board = makeFakeBoard(options);
        const transport = fakeTransport(board);
        return { board, transport, link: new BoardLink(transport) };
    };

    test("a file is written whole, also a long one with other letters", async () => {
        const { board, link } = connect();
        const text = "# é ✓ 'quoted' \\ \n" + "print('a line')\n".repeat(120);
        const shares = [];
        await link.enterRaw();
        await link.writeFile("main.py", text, (share) => shares.push(share));
        expect(board.files["main.py"]).toBe(text);
        expect(shares.at(-1)).toBe(1);
        expect(shares.length).toBeGreaterThan(3);
    });

    test("the firmware's version; none on another MicroPython", async () => {
        const one = connect();
        await one.link.enterRaw();
        expect(await one.link.moduleVersion()).toBe("0.2.0");
        const other = connect({ version: null });
        await other.link.enterRaw();
        expect(await other.link.moduleVersion()).toBe("");
    });

    test("run gives the program's output and says when it ends", async () => {
        const { board, link } = connect();
        board.files["main.py"] = "print('one')\nprint('two')\n";
        let output = "";
        link.onOutput = (text) => { output += text; };
        const ended = new Promise((resolve) => { link.onEnded = resolve; });
        await link.enterRaw();
        await link.run();
        await ended;
        expect(output).toBe("one\r\ntwo\r\n");
    });

    test("a board that does not answer", async () => {
        const { link } = connect({ silent: true });
        await expect(link.enterRaw()).rejects.toMatchObject({ kind: "no-answer" });
    }, 10000);

    test("the cable comes out while waiting", async () => {
        const { transport, link } = connect({ silent: true });
        const waiting = link.enterRaw();
        setTimeout(() => transport.pull(), 300);
        await expect(waiting).rejects.toMatchObject({ kind: "closed" });
        expect(link.isClosed).toBe(true);
    });
});
