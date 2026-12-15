/**
 * @jest-environment jsdom
 */
// Leaving the spirograph leaves nothing behind that watches the page (A12.4).
import { afterEach, beforeEach, describe, expect, jest, test } from "@jest/globals";
import spyrograph from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/spyrograph/manifest.ts";
import BoardState from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/board_state.ts";

/** Stands in for the browser's ResizeObserver, which jsdom does not have: it counts who is watching. */
let watching;
class CountingObserver {
    observe() { watching.add(this); }
    disconnect() { watching.delete(this); }
}

let scenario;
beforeEach(async () => {
    watching = new Set();
    globalThis.ResizeObserver = CountingObserver;
    globalThis.DwengoUI = { t: (id) => id };
    globalThis.settings = { basepath: "/" };
    jest.spyOn(console, "log").mockImplementation(() => {});
    // jsdom has no canvas to draw on: every drawing call is accepted and does nothing.
    const context = new Proxy({}, { get: (target, name) => (name in target ? target[name] : () => ({ data: [] })), set: (target, name, value) => { target[name] = value; return true; } });
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context);
    jest.spyOn(window, "requestAnimationFrame").mockReturnValue(0);
    document.body.innerHTML = '<div id="panes"></div>';
    scenario = (await spyrograph.load()).default.create({ recordEvent() {}, createEvent() {} }, spyrograph.name);
});
afterEach(() => { jest.restoreAllMocks(); delete globalThis.ResizeObserver; });

describe("the spirograph", () => {
    // Two watch: the drawing its field, and the board picture its pane (A12.5).
    test("watches the size of its field and of the board's pane while it is shown", () => {
        scenario.init(new BoardState("dwenguino"), "panes");
        expect(watching.size).toBe(2);
        expect(document.querySelector("#panes > #sim_field_pane canvas")).not.toBeNull();
        expect(document.querySelector("#panes > #sim_board_pane #sim_board")).not.toBeNull();
    });

    test("stops watching when the user leaves it", () => {
        scenario.init(new BoardState("dwenguino"), "panes");
        scenario.destroy();
        expect(watching.size).toBe(0);
    });

    test("watches once, however often it is shown again", () => {
        for (let visit = 0; visit < 5; visit++) {
            scenario.init(new BoardState("dwenguino"), "panes");
        }
        expect(watching.size).toBe(2);
        scenario.destroy();
        expect(watching.size).toBe(0);
        scenario.destroy(); // a second time does no harm
        expect(watching.size).toBe(0);
    });
});
