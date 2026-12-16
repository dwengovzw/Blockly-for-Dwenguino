/**
 * @jest-environment jsdom
 */
// The lesson toolbox (REFACTORING_PLAN.md A15.7): a toolbox without what a lesson leaves out.
import { describe, expect, it } from "@jest/globals";
import { readFileSync } from "node:fs";
import { lessonToolbox, toolboxCategories } from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/project/lesson_toolbox.ts";
import { joinFixedParts, isFixedParts, validFixedParts } from "../../../../../../../shared/types/fixed_parts.ts";

const toolbox = (inner) => {
    const element = document.createElement("xml");
    element.id = "toolbox";
    element.innerHTML = inner;
    return element;
};
const SMALL = `
    <category id="catLogic" colour="0" name="Logic"><block type="controls_if"></block><block type="logic_compare"></block></category>
    <category id="catFunctions" colour="270" custom="PROCEDURE"></category>
    <sep></sep>
    <category id="catDwenguino" colour="315" name="Dwenguino">
        <block type="dwenguino_delay"><value name="DELAY_TIME"><block type="char_type"><field name="BITMASK">100</field></block></value></block>
        <block type="dwenguino_lcd"></block>
        <block type="dwenguino_delay"></block>
    </category>
    <sep></sep>
    <category id="catComments" colour="200" name="Comments"><block type="comment"></block></category>`;
const shape = (element) => Array.from(element.children).map((child) => child.tagName.toLowerCase() === "sep" ? "|" : `${child.id}(${Array.from(child.children).map((b) => b.getAttribute("type")).join(",")})`).join(" ");
const hide = (hidden) => ({ categories: [], blocks: [], breadboard: [], ...hidden });

describe("the lesson toolbox", () => {
    it("lists the categories with their blocks, each type once and without the blocks inside blocks", () => {
        expect(toolboxCategories(toolbox(SMALL))).toEqual([
            { id: "catLogic", name: "Logic", colour: "0", blocks: ["controls_if", "logic_compare"] },
            { id: "catFunctions", name: "catFunctions", colour: "270", blocks: [] },
            { id: "catDwenguino", name: "Dwenguino", colour: "315", blocks: ["dwenguino_delay", "dwenguino_lcd"] },
            { id: "catComments", name: "Comments", colour: "200", blocks: ["comment"] },
        ]);
    });

    it("is the whole toolbox when nothing is hidden, as a copy", () => {
        const page = toolbox(SMALL);
        const given = lessonToolbox(page, null);
        expect(shape(given)).toBe(shape(page));
        expect(given).not.toBe(page);
        expect(given.id).toBe("");
        expect(page.id).toBe("toolbox");
    });

    it("leaves out hidden blocks, every time they are offered, and keeps the blocks inside the others", () => {
        const given = lessonToolbox(toolbox(SMALL), hide({ blocks: ["dwenguino_delay", "logic_compare", "char_type"] }));
        expect(shape(given)).toBe("catLogic(controls_if) catFunctions() | catDwenguino(dwenguino_lcd) | catComments(comment)");
        const kept = lessonToolbox(toolbox(SMALL), hide({ blocks: ["char_type"] }));
        expect(kept.querySelector("block[type=dwenguino_delay] block[type=char_type]")).not.toBeNull();
    });

    it("leaves out a hidden category, one that is emptied, and the lines that separate nothing any more", () => {
        expect(shape(lessonToolbox(toolbox(SMALL), hide({ categories: ["catFunctions", "catComments"] })))).toBe("catLogic(controls_if,logic_compare) | catDwenguino(dwenguino_delay,dwenguino_lcd,dwenguino_delay)");
        expect(shape(lessonToolbox(toolbox(SMALL), hide({ blocks: ["dwenguino_delay", "dwenguino_lcd"] })))).toBe("catLogic(controls_if,logic_compare) catFunctions() | catComments(comment)");
        expect(shape(lessonToolbox(toolbox(SMALL), hide({ categories: ["catLogic", "catFunctions"] })))).toBe("catDwenguino(dwenguino_delay,dwenguino_lcd,dwenguino_delay) | catComments(comment)");
        // A category that is filled as it is opened has no blocks here: it only goes when it is named.
        expect(shape(lessonToolbox(toolbox(SMALL), hide({ blocks: ["controls_if", "logic_compare"] })))).toContain("catFunctions()");
    });

    it("reads every toolbox file of the IDE", () => {
        for (const file of ["board.xml", "socialrobot.xml"]) {
            const page = toolbox(readFileSync(`Blockly-for-Dwenguino/DwenguinoIDE/levels/${file}`, "utf8"));
            const categories = toolboxCategories(page);
            expect(categories.length).toBeGreaterThan(5);
            const first = categories.find((category) => category.blocks.length > 1);
            const given = lessonToolbox(page, hide({ blocks: [first.blocks[0]], categories: ["catComments"] }));
            expect(toolboxCategories(given).find((category) => category.id === first.id).blocks).toEqual(first.blocks.slice(1));
            expect(given.querySelector("#catComments")).toBeNull();
        }
    });
});

describe("hidden parts with the fixed parts", () => {
    it("is read with them, also when nothing is fixed", () => {
        expect(validFixedParts({ parts: [], hidden: { blocks: ["a", "a", "b c", 3], breadboard: ["servo"] } })).toEqual({ parts: [], unlockable: false, hidden: { categories: [], blocks: ["a"], breadboard: ["servo"] } });
        expect(validFixedParts({ hidden: { categories: ["catLogic"] }, unlockable: true })).toEqual({ parts: [], unlockable: true, hidden: { categories: ["catLogic"], blocks: [], breadboard: [] } });
        expect(validFixedParts({ parts: ["board"], hidden: { blocks: [] } })).toEqual({ parts: ["board"], unlockable: false });
        expect(validFixedParts({ parts: [], hidden: {} })).toBeNull();
    });

    it("is checked in a request", () => {
        expect(isFixedParts({ parts: [], hidden: { blocks: ["dwenguino_lcd"], categories: [], breadboard: ["led"] } })).toBe(true);
        for (const hidden of [[], "x", { other: [] }, { blocks: "x" }, { blocks: [1] }, { blocks: ["<script>"] }, { blocks: new Array(401).fill("a") }]) {
            expect(isFixedParts({ parts: [], hidden })).toBe(false);
        }
    });

    it("adds up in a copy of a copy", () => {
        const first = { parts: [], unlockable: true, hidden: { categories: ["catMath"], blocks: ["a"], breadboard: [] } };
        const second = { parts: ["board"], unlockable: true, hidden: { categories: [], blocks: ["a", "b"], breadboard: ["servo"] } };
        expect(joinFixedParts(first, second)).toEqual({ parts: ["board"], unlockable: true, hidden: { categories: ["catMath"], blocks: ["a", "b"], breadboard: ["servo"] } });
        expect(joinFixedParts({ parts: ["board"], unlockable: true }, { parts: ["code"], unlockable: true })).toEqual({ parts: ["code", "board"], unlockable: true });
    });
});
