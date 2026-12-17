/**
 * @jest-environment jsdom
 */
// The automatic checks of a project (A15.16): programs run on a board of their own and are judged.
import { describe, expect, test } from "@jest/globals";
import { runChecks } from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/checks/check_run.ts";
import { validChecks, MAX_CHECKS } from "../../../../../../../shared/types/project_checks.ts";

const S = "DwenguinoSimulation";
const blink = (pin, onMs, offMs = onMs) => `while (true) { ${S}.digitalWrite(${pin}, 1); ${S}.sleep(${onMs}); ${S}.digitalWrite(${pin}, 0); ${S}.sleep(${offMs}); }`;
const run = (code, checks, extra = {}) => runChecks(checks, { code, board: "dwenguino", blocks: [], parts: [], ...extra });
const one = (code, check, extra) => run(code, [{ id: "a", ...check }], extra)[0];

describe("a check that a pin blinks", () => {
    const check = { kind: "blinks", pin: "LED13", seconds: 1 };

    test("holds for a program that blinks at that pace, also a little off", () => {
        expect(one(blink("LED13", 500), check)).toEqual({ id: "a", passed: true, seen: null });
        expect(one(blink("LED13", 450), check).passed).toBe(true);
        expect(one(blink("LED13", 200, 800), check).passed).toBe(true); // short on, long off: still once a second
    });

    test("tells another pace, a pin that stays as it is, and one that changes only once", () => {
        expect(one(blink("LED13", 100), check)).toEqual({ id: "a", passed: false, seen: { kind: "blinks", seconds: 0.2 } });
        expect(one(`${S}.digitalWrite(LED13, 1); while (true) { ${S}.sleep(100); }`, check).seen).toEqual({ kind: "stayedOn" });
        expect(one(`while (true) { ${S}.sleep(100); }`, check).seen).toEqual({ kind: "stayedOff" });
        expect(one(`${S}.sleep(300); ${S}.digitalWrite(LED13, 1);`, check).seen).toEqual({ kind: "changedOnce" });
        // the other LED blinks: not this one
        expect(one(blink("LED0", 500), check).seen).toEqual({ kind: "stayedOff" });
    });

    test("holds for a slow blink too: the run is as long as it needs", () => {
        expect(one(blink("LED13", 5000), { ...check, seconds: 10 }).passed).toBe(true);
    });
});

describe("a check that a pin is on or off at a moment", () => {
    const code = `${S}.sleep(1000); ${S}.digitalWrite(LED13, 1); ${S}.sleep(1000); ${S}.digitalWrite(LED13, 0);`;

    test("looks at that moment, also after the program has ended", () => {
        expect(one(code, { kind: "on", pin: "LED13", seconds: 1.5 }).passed).toBe(true);
        expect(one(code, { kind: "off", pin: "LED13", seconds: 0.5 }).passed).toBe(true);
        expect(one(code, { kind: "off", pin: "LED13", seconds: 10 }).passed).toBe(true);
        expect(one(code, { kind: "on", pin: "LED13", seconds: 0.5 }).seen).toEqual({ kind: "wasOff" });
        expect(one(code, { kind: "off", pin: "LED13", seconds: 1.5 }).seen).toEqual({ kind: "wasOn" });
    });
});

describe("checks of the LCD, the buzzer and a servo", () => {
    test("the LCD shows the text at some moment, whatever the capitals", () => {
        const code = `${S}.writeLcd('Hello World', 0, 0); ${S}.sleep(500); ${S}.clearLcd(); ${S}.writeLcd('Bye', 1, 0);`;
        expect(one(code, { kind: "lcd", text: "hello" }).passed).toBe(true);
        expect(one(code, { kind: "lcd", text: "Bye" }).passed).toBe(true);
        expect(one(code, { kind: "lcd", text: "Dwengo" }).seen).toEqual({ kind: "lcd", rows: ["Bye"] });
        expect(one(`${S}.sleep(10);`, { kind: "lcd", text: "x" }).seen).toEqual({ kind: "lcd", rows: [] });
    });

    test("the buzzer sounds", () => {
        expect(one(`${S}.tone(BUZZER, 440); ${S}.sleep(200); ${S}.noTone(BUZZER);`, { kind: "sound" }).passed).toBe(true);
        expect(one(`${S}.sleep(200);`, { kind: "sound" }).seen).toEqual({ kind: "silent" });
    });

    test("a servo reaches an angle", () => {
        const code = `${S}.servo(1, 90); ${S}.sleep(500); ${S}.servo(1, 30);`;
        expect(one(code, { kind: "servo", servo: 1, angle: 88 }).passed).toBe(true);
        expect(one(code, { kind: "servo", servo: 1, angle: 150 }).seen).toEqual({ kind: "servoAt", angle: 30 });
        expect(one(code, { kind: "servo", servo: 2, angle: 90 }).seen).toEqual({ kind: "servoUnused" });
    });
});

describe("a check while a button is held", () => {
    const code = `while (true) { ${S}.digitalWrite(LED13, ${S}.digitalRead(SW_N) == 0 ? 1 : 0); ${S}.sleep(20); }`;

    test("runs the program with that button down, and the others without", () => {
        const results = run(code, [
            { id: "a", kind: "on", pin: "LED13", seconds: 1, button: "N" },
            { id: "b", kind: "off", pin: "LED13", seconds: 1 },
            { id: "c", kind: "on", pin: "LED13", seconds: 1, button: "S" },
        ]);
        expect(results.map((result) => [result.id, result.passed])).toEqual([["a", true], ["b", true], ["c", false]]);
    });
});

describe("checks of what the project holds", () => {
    test("a block and a part, without running anything", () => {
        const checks = [{ id: "a", kind: "block", block: "controls_repeat_ext" }, { id: "b", kind: "part", part: "resistor" }];
        expect(run(null, checks, { blocks: ["controls_repeat_ext"], parts: ["led"] })).toEqual([
            { id: "a", passed: true, seen: null },
            { id: "b", passed: false, seen: { kind: "noPart" } },
        ]);
    });
});

describe("a program that cannot be judged", () => {
    test("a project of code is not run", () => {
        expect(one(null, { kind: "sound" }).seen).toEqual({ kind: "code" });
    });

    test("a program that stops with an error fails with that error, unless it did what was asked before", () => {
        const code = `${S}.tone(BUZZER, 440); ${S}.sleep(100); nothing.here();`;
        expect(one(code, { kind: "sound" }).passed).toBe(true);
        expect(one(code, { kind: "lcd", text: "x" }).seen).toEqual({ kind: "error", message: expect.any(String) });
        expect(one("this is not a program", { kind: "sound" }).seen.kind).toBe("error");
    });

    test("a program that never waits does not hang the check", () => {
        const started = Date.now();
        expect(one(`var n = 0; while (true) { n++; }`, { kind: "sound" }).seen).toEqual({ kind: "silent" });
        expect(Date.now() - started).toBeLessThan(20000);
    });
});

describe("the checks of a project from anywhere", () => {
    const good = { id: "a1", kind: "blinks", pin: "LED13", seconds: 1 };

    test("are kept when every one is a check, with nothing more than a check holds", () => {
        expect(validChecks({ items: [{ ...good, extra: "x", text: "no" }], given: true, more: 1 })).toEqual({ items: [good], given: true });
        expect(validChecks({ items: [{ id: "b", kind: "lcd", text: "Hi" }, { id: "c", kind: "servo", servo: 2, angle: 90, button: "C" }] }).items).toHaveLength(2);
    });

    test("are refused as a whole when one is wrong", () => {
        const wrong = [
            null, [], {}, { items: [] }, { items: "x" },
            { items: [good, { ...good }] },                                   // the same id twice
            { items: [{ ...good, seconds: 0.01 }] }, { items: [{ ...good, seconds: 1e9 }] }, { items: [{ ...good, seconds: "1" }] },
            { items: [{ ...good, pin: "D13; drop" }] }, { items: [{ ...good, id: "../x" }] }, { items: [{ ...good, kind: "run" }] },
            { items: [{ id: "a", kind: "lcd", text: " " }] }, { items: [{ id: "a", kind: "lcd", text: "x".repeat(33) }] },
            { items: [{ id: "a", kind: "servo", servo: 3, angle: 90 }] }, { items: [{ id: "a", kind: "servo", servo: 1, angle: 200 }] },
            { items: [{ id: "a", kind: "block", block: "<script>" }] }, { items: [{ id: "a", kind: "block", block: "x", button: "N" }] },
            { items: [{ ...good, button: "X" }] },
            { items: Array.from({ length: MAX_CHECKS + 1 }, (_, n) => ({ ...good, id: `a${n}` })) },
        ];
        for (const value of wrong) {
            expect([JSON.stringify(value).slice(0, 80), validChecks(value)]).toEqual([JSON.stringify(value).slice(0, 80), null]);
        }
    });
});
