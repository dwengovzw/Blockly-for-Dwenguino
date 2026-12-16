/**
 * @jest-environment jsdom
 */
// What a starter project fixes (REFACTORING_PLAN.md A15.6): shared/types/fixed_parts.ts, and that a project file keeps it.
import { describe, expect, it } from "@jest/globals";
import { fixBlocks, freeBlocks, isFixedParts, joinFixedParts, validFixedParts } from "../../../../../../../shared/types/fixed_parts.ts";
import { parseProjectFile, toProjectFile } from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/project/project_file.ts";

describe("fixed parts", () => {
    it("reads what is fixed, in one order, and null when nothing is", () => {
        expect(validFixedParts({ parts: ["scenario", "blocks", "nonsense", "blocks"], unlockable: true })).toEqual({ parts: ["blocks", "scenario"], unlockable: true });
        expect(validFixedParts({ parts: ["circuit"] })).toEqual({ parts: ["circuit"], unlockable: false });
        for (const none of [null, undefined, "blocks", [], {}, { parts: [] }, { parts: ["x"] }, { parts: "blocks" }]) {
            expect(validFixedParts(none)).toBeNull();
        }
    });

    it("tells what a request may hold", () => {
        expect(isFixedParts(null)).toBe(true);
        expect(isFixedParts({ parts: [] })).toBe(true);
        expect(isFixedParts({ parts: ["code", "board"], unlockable: false })).toBe(true);
        for (const wrong of [undefined, "x", [], { parts: ["x"] }, { parts: ["code"], unlockable: 1 }, { parts: ["code"], more: true }, { unlockable: true }, { parts: new Array(6).fill("code") }]) {
            expect(isFixedParts(wrong)).toBe(false);
        }
    });

    it("joins what a copy had with what its owner adds; unlocking needs both", () => {
        const a = { parts: ["circuit"], unlockable: true }, b = { parts: ["blocks", "circuit"], unlockable: false };
        expect(joinFixedParts(a, null)).toEqual(a);
        expect(joinFixedParts(null, b)).toEqual(b);
        expect(joinFixedParts(null, null)).toBeNull();
        expect(joinFixedParts(a, b)).toEqual({ parts: ["blocks", "circuit"], unlockable: false });
        expect(joinFixedParts(a, { parts: ["board"], unlockable: true })).toEqual({ parts: ["circuit", "board"], unlockable: true });
    });

    it("fixes every block and shadow in the XML once, and frees them again", () => {
        const xml = '<xml xmlns="https://developers.google.com/blockly/xml"><block type="a" id="1" x="10" y="20"><value name="V"><shadow type="n" id="2"><field name="NUM">1 &lt; 2</field></shadow></value><next><block type="b" id="3" deletable="true"/></next></block></xml>';
        const fixed = fixBlocks(xml);
        expect(fixed.match(/deletable="false" movable="false" editable="false"/g)).toHaveLength(3);
        expect(fixed).not.toContain('deletable="true"');
        expect(fixed).toContain('<block type="b" id="3" deletable="false" movable="false" editable="false"/>');
        expect(fixed).toContain('<field name="NUM">1 &lt; 2</field>');
        expect(fixBlocks(fixed)).toBe(fixed);
        expect(freeBlocks(fixed)).toBe(xml.replace(' deletable="true"', ""));
        expect(new DOMParser().parseFromString(fixed, "text/xml").getElementsByTagName("parsererror")).toHaveLength(0);
    });

    it("stays in a project file", () => {
        const content = { blocklyXml: "", view: "blocks", scenario: "breadboard", board: "dwenguino", socialRobotXml: "", cppCode: [], fixed: { parts: ["circuit"], unlockable: true } };
        expect(parseProjectFile(toProjectFile(content, "Starter")).content.fixed).toEqual({ parts: ["circuit"], unlockable: true });
        expect(parseProjectFile(toProjectFile({ ...content, fixed: null }, "Free")).content.fixed).toBeNull();
        expect(parseProjectFile(toProjectFile({ ...content, fixed: { parts: ["everything"] } }, "Odd")).content.fixed).toBeNull();
    });
});
