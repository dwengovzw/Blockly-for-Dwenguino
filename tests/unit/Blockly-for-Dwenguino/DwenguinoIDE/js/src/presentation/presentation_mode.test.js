// Presentation mode (A15.4): everything larger, kept for the tab.
import { describe, expect, it } from "@jest/globals";
import { PRESENTATION_FACTOR, PRESENTING_CLASS, PresentationMode } from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/presentation/presentation_mode.ts";

function setup(kept = {}) {
    const calls = [];
    const classes = new Set();
    const store = { ...kept };
    const storage = { getItem: (key) => store[key] ?? null, setItem: (key, value) => { store[key] = value; }, removeItem: (key) => { delete store[key]; } };
    const mode = new PresentationMode({
        root: { classList: { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)) } },
        storage,
        scaleBlocks: (factor) => calls.push(["blocks", factor]),
        magnifyCode: (factor) => calls.push(["code", factor]),
        changed: (on) => calls.push(["changed", on]),
    });
    return { mode, calls, classes, store };
}

describe("presentation mode", () => {
    it("is off in a new tab, and says so once", () => {
        const { mode, calls, classes } = setup();
        mode.restore();
        expect(mode.on).toBe(false);
        expect(calls).toEqual([["changed", false]]);
        expect(classes.size).toBe(0);
    });

    it("makes the page, the blocks and the code larger when it is switched on", () => {
        const { mode, calls, classes, store } = setup();
        mode.toggle();
        expect(mode.on).toBe(true);
        expect(classes.has(PRESENTING_CLASS)).toBe(true);
        expect(calls).toEqual([["blocks", PRESENTATION_FACTOR], ["code", PRESENTATION_FACTOR], ["changed", true]]);
        expect(store["dwengo.presenting"]).toBe("on");
    });

    it("brings everything back to its own size when it is switched off", () => {
        const { mode, calls, classes, store } = setup();
        mode.set(true);
        calls.length = 0;
        mode.toggle();
        expect(mode.on).toBe(false);
        expect(classes.has(PRESENTING_CLASS)).toBe(false);
        expect(calls[0][0]).toBe("blocks");
        expect(calls[0][1] * PRESENTATION_FACTOR).toBeCloseTo(1);
        expect(calls.slice(1)).toEqual([["code", 1], ["changed", false]]);
        expect(store["dwengo.presenting"]).toBeUndefined();
    });

    it("does nothing when it is set to what it is", () => {
        const { mode, calls } = setup();
        mode.set(false);
        mode.set(true);
        mode.set(true);
        expect(calls.filter(([what]) => what === "blocks")).toHaveLength(1);
    });

    it("is on again on the next page of the same tab", () => {
        const { mode, calls } = setup({ "dwengo.presenting": "on" });
        mode.restore();
        expect(mode.on).toBe(true);
        expect(calls).toEqual([["blocks", PRESENTATION_FACTOR], ["code", PRESENTATION_FACTOR], ["changed", true]]);
    });

    it("works without storage, for this page only", () => {
        const calls = [];
        const mode = new PresentationMode({ root: { classList: { toggle: () => {} } }, storage: null, scaleBlocks: () => {}, magnifyCode: () => {}, changed: (on) => calls.push(on) });
        mode.restore();
        mode.toggle();
        expect(calls).toEqual([false, true]);
    });

    it("works when storage refuses", () => {
        const refuse = () => { throw new Error("denied"); };
        const mode = new PresentationMode({ root: { classList: { toggle: () => {} } }, storage: { getItem: refuse, setItem: refuse, removeItem: refuse }, scaleBlocks: () => {}, magnifyCode: () => {}, changed: () => {} });
        expect(() => { mode.restore(); mode.set(true); mode.set(false); }).not.toThrow();
    });
});
