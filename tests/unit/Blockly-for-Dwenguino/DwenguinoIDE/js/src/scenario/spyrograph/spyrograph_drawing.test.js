/**
 * @jest-environment jsdom
 */
// The spirograph's drawing is kept as dots in the machine's millimetres, so it is still right
// after the field got another size (A12.6).
import { afterEach, beforeEach, describe, expect, jest, test } from "@jest/globals";
import spyrograph from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/spyrograph/manifest.ts";
import { SpyrographDrawing } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/spyrograph/spyrograph_drawing.ts";
import BoardState from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/board_state.ts";

describe("the dots of the drawing", () => {
    test("are kept in the order they were made, each with its colour", () => {
        const drawing = new SpyrographDrawing();
        expect(drawing.add(10, 20, "#ff0000")).toBe(true);
        expect(drawing.add(11, 20, "#00ff00")).toBe(true);
        expect(drawing.length).toBe(2);
        expect(drawing.from(0)).toEqual([{ x: 10, y: 20, color: "#ff0000" }, { x: 11, y: 20, color: "#00ff00" }]);
        expect(drawing.from(1)).toEqual([{ x: 11, y: 20, color: "#00ff00" }]);
    });

    test("a pen that stands still makes one dot, unless its colour changes", () => {
        const drawing = new SpyrographDrawing();
        drawing.add(10, 20, "#ff0000");
        expect(drawing.add(10, 20, "#ff0000")).toBe(false);
        expect(drawing.add(10.01, 20, "#ff0000")).toBe(false);
        expect(drawing.add(10, 20, "#0000ff")).toBe(true);
        expect(drawing.length).toBe(2);
    });

    test("a place the arms cannot reach makes no dot", () => {
        const drawing = new SpyrographDrawing();
        expect(drawing.add(NaN, 20, "#ff0000")).toBe(false);
        expect(drawing.add(10, Infinity, "#ff0000")).toBe(false);
        expect(drawing.length).toBe(0);
    });

    test("past the limit the oldest tenth goes", () => {
        const drawing = new SpyrographDrawing();
        for (let i = 0; i <= SpyrographDrawing.LIMIT; i++) {
            drawing.add(i, 0, "#ff0000");
            if (i < SpyrographDrawing.LIMIT) {
                continue;
            }
            expect(drawing.trim()).toBe(true);
        }
        expect(drawing.length).toBe(SpyrographDrawing.LIMIT + 1 - SpyrographDrawing.LIMIT / 10);
        expect(drawing.from(0)[0].x).toBe(SpyrographDrawing.LIMIT / 10);
        expect(drawing.trim()).toBe(false);
    });

    test("clear takes them all away", () => {
        const drawing = new SpyrographDrawing();
        drawing.add(1, 1, "#ff0000");
        drawing.clear();
        expect(drawing.length).toBe(0);
    });
});

describe("the spirograph's drawing on its canvas", () => {
    /** The size of the field, which the test sets as a window would. */
    let size;
    /** Tells the scenario that its field got another size. */
    let resize;
    /** The arcs and the clears on each canvas, by the id of the canvas. */
    let painted;
    let scenario;
    let board;

    beforeEach(async () => {
        size = { width: 400, height: 420 };
        painted = {};
        globalThis.ResizeObserver = class {
            constructor(callback) { this.callback = callback; }
            observe(element) { if (element.id === "sim_field_pane") { resize = this.callback; } }
            disconnect() {}
        };
        globalThis.DwengoUI = { t: (id) => id };
        globalThis.settings = { basepath: "/" };
        jest.spyOn(console, "log").mockImplementation(() => {});
        // jsdom has no canvas: each canvas gets a context that writes down its dots and clears.
        jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function () {
            const log = (painted[this.id] ||= { dots: [], clears: 0 });
            if (!this.recorder) {
                this.recorder = new Proxy({}, {
                    get(target, name) {
                        if (name in target) return target[name];
                        if (name === "arc") return (x, y, radius) => log.dots.push({ x, y, radius, color: target.fillStyle });
                        if (name === "clearRect") return () => { log.clears++; log.dots = []; };
                        return () => {};
                    },
                    set(target, name, value) { target[name] = value; return true; },
                });
            }
            return this.recorder;
        });
        jest.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => { callback(0); return 0; });
        document.body.innerHTML = '<div id="panes"></div>';
        scenario = (await spyrograph.load()).default.create({ recordEvent() {}, createEvent() {} }, spyrograph.name);
        // The field has the size the test gives it (jsdom lays nothing out).
        jest.spyOn(globalThis.$.fn, "width").mockImplementation(() => size.width);
        jest.spyOn(globalThis.$.fn, "height").mockImplementation(() => size.height);
        board = new BoardState("dwenguino");
        scenario.init(board, "panes");
    });
    afterEach(() => { jest.restoreAllMocks(); delete globalThis.ResizeObserver; });

    const dots = () => painted.spyrograph_drawing_canvas.dots;
    const draw = (steps, dt = 16) => {
        for (let i = 0; i < steps; i++) {
            scenario.update(dt, board);
        }
    };

    test("a turning motor draws a dot per step, in the colour that is set", () => {
        board.setMotorSpeed(1, 255);
        draw(20);
        expect(dots()).toHaveLength(20);
        expect(new Set(dots().map((dot) => dot.color))).toEqual(new Set(["#4a9234"]));
        const first = dots()[0];
        expect(dots().some((dot) => Math.hypot(dot.x - first.x, dot.y - first.y) > 5)).toBe(true);
    });

    test("motors that stand still draw one dot, however long", () => {
        draw(50);
        expect(dots()).toHaveLength(1);
    });

    test("the arms turn by the time that passed, not by the number of steps", () => {
        board.setMotorSpeed(1, 255);
        board.setMotorSpeed(2, -100);
        draw(10, 16);
        const coarse = [...scenario.representationScale.motorAngles];
        scenario.reset(board);
        draw(40, 4);
        expect(scenario.representationScale.motorAngles[0]).toBeCloseTo(coarse[0], 9);
        expect(scenario.representationScale.motorAngles[1]).toBeCloseTo(coarse[1], 9);
        expect(coarse[0]).toBeCloseTo(0.16 * 1000 / (16 * 15), 9); // as fast as before A12.6
    });

    test("a field of another size shows the same drawing, at that size", () => {
        board.setMotorSpeed(1, 255);
        board.setMotorSpeed(2, 180);
        draw(60);
        const before = dots().map((dot) => ({ ...dot }));
        const canvas = document.getElementById("spyrograph_drawing_canvas");
        expect(canvas.width).toBe(400);
        const clears = painted.spyrograph_drawing_canvas.clears;

        size = { width: 200, height: 210 };
        resize();
        expect(canvas.width).toBe(200);
        expect(painted.spyrograph_drawing_canvas.clears).toBeGreaterThan(clears);
        expect(dots()).toHaveLength(60);
        dots().forEach((dot, i) => {
            // Half as wide: every dot at half the distance from the left and from the bottom.
            expect(dot.x).toBeCloseTo(before[i].x / 2, 6);
            expect(210 - dot.y).toBeCloseTo((420 - before[i].y) / 2, 6);
        });

        // And back: the drawing is where it was, no dot lost and none twice.
        size = { width: 400, height: 420 };
        resize();
        expect(dots()).toEqual(before);
    });

    test("it goes on in the same drawing after the size changed", () => {
        board.setMotorSpeed(1, 255);
        draw(10);
        size = { width: 300, height: 315 };
        resize();
        draw(10);
        expect(dots()).toHaveLength(20);
    });

    test("the drawing is still there after the user left the scenario and came back", () => {
        board.setMotorSpeed(1, 255);
        draw(30);
        const before = dots().map((dot) => ({ ...dot }));
        scenario.destroy();
        painted = {};
        scenario.init(board, "panes");
        expect(dots()).toEqual(before);
    });

    test("Stop leaves the drawing, and the clear button empties it for good", () => {
        board.setMotorSpeed(1, 255);
        draw(30);
        scenario.reset(board);
        scenario.render(board);
        expect(dots()).toHaveLength(30);
        document.querySelector(".sim_spyrograph_controls button").click();
        expect(dots()).toHaveLength(0);
        resize();
        expect(dots()).toHaveLength(0);
    });
});
