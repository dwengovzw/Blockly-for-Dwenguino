// A picture of the project (A15.1): the sheet the pictures are laid out on, and the file's name.
import { describe, expect, it } from "@jest/globals";
import { GAP, MARGIN, MAX_PNG_SIDE, escapeXml, join, listPicture, pictureFileName, pngScale, sheet, sideBySide } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/project/picture/sheet.ts";
import { contentBox } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/project/picture/pane_box.ts";

const picture = (width, height, body = "<rect/>") => ({ width, height, body });

describe("the sheet", () => {
    it("puts one picture on a white sheet with a margin", () => {
        const made = sheet([picture(200, 100, '<circle r="5"/>')]);
        expect(made.width).toBe(200 + 2 * MARGIN);
        expect(made.height).toBe(100 + 2 * MARGIN);
        expect(made.svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
        expect(made.svg).toContain(`<rect width="${made.width}" height="${made.height}" fill="#ffffff"/>`);
        expect(made.svg).toContain(`<svg x="${MARGIN}" y="${MARGIN}" width="200" height="100" viewBox="0 0 200 100"><circle r="5"/></svg>`);
    });

    it("puts the simulator next to a long program", () => {
        const blocks = picture(300, 900);
        const scene = picture(600, 480);
        expect(sideBySide(blocks, scene)).toBe(true);
        const made = sheet([blocks, scene]);
        expect(made.width).toBe(300 + GAP + 600 + 2 * MARGIN);
        expect(made.height).toBe(900 + 2 * MARGIN);
        expect(made.svg).toContain(`<svg x="${300 + GAP}" y="0" width="600" height="480"`);
    });

    it("puts the simulator under a wide program", () => {
        const blocks = picture(1200, 150);
        const scene = picture(600, 480);
        expect(sideBySide(blocks, scene)).toBe(false);
        const made = sheet([blocks, scene]);
        expect(made.width).toBe(1200 + 2 * MARGIN);
        expect(made.height).toBe(150 + GAP + 480 + 2 * MARGIN);
        expect(made.svg).toContain(`<svg x="0" y="${150 + GAP}" width="600" height="480"`);
    });

    it("shows a drawing at the size it asks for", () => {
        const made = sheet([{ width: 31, height: 24, body: "<g/>", shown: { width: 620, height: 480 } }]);
        expect(made.width).toBe(620 + 2 * MARGIN);
        expect(made.svg).toContain('width="620" height="480" viewBox="0 0 31 24"');
    });

    it("keeps the last pictures together: the blocks next to the circuit with its list", () => {
        const blocks = picture(300, 900, "<a/>");
        const scene = picture(620, 480, "<b/>");
        const list = picture(260, 150, "<c/>");
        const made = sheet([blocks, scene, list]);
        // The list goes under the circuit (620 x 654), and that pair next to the long program.
        expect(made.width).toBe(300 + GAP + 620 + 2 * MARGIN);
        expect(made.height).toBe(900 + 2 * MARGIN);
        expect(made.svg.indexOf("<a/>")).toBeLessThan(made.svg.indexOf("<b/>"));
        expect(made.svg).toContain(`<svg x="0" y="${480 + GAP}" width="260" height="150" viewBox="0 0 260 150"><c/></svg>`);
    });

    it("joins two pictures into one that holds both", () => {
        const both = join(picture(100, 400), picture(200, 100));
        expect(both).toMatchObject({ width: 100 + GAP + 200, height: 400 });
    });

    it("gives a sheet for no pictures too", () => {
        expect(sheet([])).toMatchObject({ width: 2 * MARGIN, height: 2 * MARGIN });
    });
});

describe("the PNG", () => {
    it("has two pixels for a pixel of the sheet", () => {
        expect(pngScale(800, 600)).toBe(2);
    });
    it("stays within what a browser can draw", () => {
        expect(pngScale(12000, 500) * 12000).toBeCloseTo(MAX_PNG_SIDE);
        expect(pngScale(500, 9000) * 9000).toBeCloseTo(MAX_PNG_SIDE);
    });
});

describe("the file's name", () => {
    it("is the project's name", () => {
        expect(pictureFileName("Blinking LED", "png")).toBe("Blinking LED.png");
        expect(pictureFileName("Blinking LED", "svg")).toBe("Blinking LED.svg");
    });
    it("leaves out what a file name cannot have", () => {
        expect(pictureFileName('a/b:c*?"<>|d', "png")).toBe("a b c d.png");
        expect(pictureFileName("..hidden", "png")).toBe("hidden.png");
    });
    it("has a name for a project without one", () => {
        expect(pictureFileName("", "svg")).toBe("project.svg");
        expect(pictureFileName("   ", "png")).toBe("project.png");
    });
});

describe("text in a drawing", () => {
    it("is escaped", () => {
        expect(escapeXml('<a b="c">&</a>')).toBe("&lt;a b=&quot;c&quot;&gt;&amp;&lt;/a&gt;");
    });
});

describe("the part of a pane that shows something", () => {
    const image = (width, height, paint) => {
        const data = new Uint8ClampedArray(width * height * 4);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                data.set(paint(x, y), (y * width + x) * 4);
            }
        }
        return data;
    };
    const grey = [240, 240, 240, 255];

    it("is what differs from the background", () => {
        const data = image(10, 8, (x, y) => (x >= 3 && x <= 6 && y >= 2 && y <= 4 ? [200, 0, 0, 255] : grey));
        expect(contentBox(data, 10, 8, [240, 240, 240])).toEqual({ x: 3, y: 2, width: 4, height: 3 });
    });
    it("takes a nearly equal colour and a see-through pixel for background", () => {
        const data = image(6, 6, (x, y) => (x === 2 && y === 3 ? [0, 0, 0, 255] : x === 0 ? [0, 0, 0, 0] : [243, 238, 241, 255]));
        expect(contentBox(data, 6, 6, [240, 240, 240])).toEqual({ x: 2, y: 3, width: 1, height: 1 });
    });
    it("is nothing for an empty pane", () => {
        expect(contentBox(image(4, 4, () => grey), 4, 4, [240, 240, 240])).toBeNull();
    });
});

describe("a counted list as a picture", () => {
    const list = { title: "Parts", lines: [{ count: 1, name: "Dwenguino with the expansion shield" }, { count: 2, name: "Resistor 220 \u03a9" }, { count: 12, name: "Wire" }] };

    it("has the title and a line for each, with its number", () => {
        const made = listPicture(list);
        expect(made.body).toContain(">Parts</text>");
        expect(made.body).toContain(">2 \u00d7</text>");
        expect(made.body).toContain(">Resistor 220 \u03a9</text>");
        expect((made.body.match(/<text /g) || []).length).toBe(1 + 2 * 3);
    });
    it("grows with its lines and its longest line", () => {
        const short = listPicture({ title: "Parts", lines: [{ count: 1, name: "LED" }] });
        const made = listPicture(list);
        expect(made.height).toBeGreaterThan(short.height);
        expect(made.width).toBeGreaterThan(short.width);
        expect(made.width).toBeGreaterThan(35 * 8);
    });
    it("escapes a name", () => {
        expect(listPicture({ title: "<b>", lines: [{ count: 1, name: "a & b" }] }).body).toContain("&lt;b&gt;");
    });
});
