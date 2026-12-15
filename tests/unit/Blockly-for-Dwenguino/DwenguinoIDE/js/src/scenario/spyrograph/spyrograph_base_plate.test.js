// The plate under the spirograph's motors keeps its shape at every size of the drawing (A12.5).
import { describe, expect, test } from "@jest/globals";
import SpyrographGraphicsLib from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/spyrograph/spyrograph_graphics_lib.js";
import Point from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/graphics_lib/point.js";

/** A canvas context that keeps the points of the path that is drawn, and the font of the text. */
function recordingContext() {
    const ys = [];
    const xs = [];
    const point = (x, y) => { xs.push(x); ys.push(y); };
    return new Proxy({ xs, ys, texts: [] }, {
        get(target, name) {
            if (name in target) return target[name];
            if (name === "moveTo" || name === "lineTo") return point;
            if (name === "quadraticCurveTo") return (cx, cy, x, y) => { point(cx, cy); point(x, y); };
            if (name === "arcTo") return (x1, y1, x2, y2) => { point(x1, y1); point(x2, y2); };
            if (name === "fillText") return (text, x, y) => target.texts.push({ text, x, y, font: target.font });
            return () => {};
        },
        set(target, name, value) { target[name] = value; return true; },
    });
}

/** Draws the plate between two motors that are `span` apart, and measures it. */
function plate(span) {
    const context = recordingContext();
    new SpyrographGraphicsLib().drawBasePlate(context, new Point(100, 300), new Point(100 + span, 300));
    return {
        height: Math.max(...context.ys) - Math.min(...context.ys),
        width: Math.max(...context.xs) - Math.min(...context.xs),
        font: parseInt(context.texts[0].font, 10),
        text: context.texts[0],
    };
}

describe("the plate of the spirograph", () => {
    test("is as it was drawn at the size it was made for: 80 px high with 40 px letters, motors 345 px apart", () => {
        const drawn = plate(345);
        expect(Math.round(drawn.height)).toBe(80);
        expect(drawn.font).toBe(40);
    });

    test("is half as high, with letters half as large, in a drawing half as wide", () => {
        const large = plate(400);
        const small = plate(200);
        expect(small.height / large.height).toBeCloseTo(0.5, 2);
        expect(small.font / large.font).toBeCloseTo(0.5, 1);
        expect(small.width / large.width).toBeCloseTo(0.5, 2);
    });

    test("has the name in the middle between the motors", () => {
        const drawn = plate(200);
        expect(drawn.text.text).toBe("dwengo");
        expect(drawn.text.x).toBe(200);
        expect(drawn.text.y).toBe(300);
    });
});
