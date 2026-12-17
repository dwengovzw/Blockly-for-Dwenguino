/**
 * @jest-environment jsdom
 */
// The project as one file: everything a save holds (A11.5).
import { describe, expect, it } from "@jest/globals";
import { toProjectFile, parseProjectFile, projectFileName, nameFromFile, isXmlWithRoot } from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/project/project_file.ts";

const blocks = '<xml xmlns="https://developers.google.com/blockly/xml"><block type="setup_loop_structure" x="10" y="10"></block></xml>';
const robot = "<xml xmlns=\"http://www.w3.org/1999/xhtml\"><Item Type='background' Class='background2' Id='2'></Item></xml>";
const project = () => ({
    blocklyXml: blocks,
    view: "text",
    scenario: "conveyor",
    board: "dwenguino",
    socialRobotXml: robot,
    scenarioSettings: { spyrograph: { color: "#ff0000" }, conveyor: { sensorPins: [4, 3, 2, 1, 0], buttonPins: [5, 6, 7, 8, 9] } },
    scenarioDocuments: { breadboard: { version: 2, data: { parts: [{ id: "r1", ohm: 220 }], wires: [] } } },
    cppCode: [{ filename: "blocks.cpp", cppCode: "void setup(){}" }, { filename: "notes.h", cppCode: "" }],
});
const file = (changes) => JSON.stringify({ format: "dwengo-project", version: 1, name: "Lamp", ...project(), ...changes });

describe("a project file", () => {
    it("holds the whole project and its name, and gives them back", () => {
        const text = toProjectFile(project(), "Lamp");
        expect(parseProjectFile(text)).toEqual({ name: "Lamp", content: { ...project(), fixed: null, checks: null } }); // nothing is fixed (A15.6), no checks (A15.16)
        // Readable: one part per line.
        expect(text).toContain('\n  "name": "Lamp"');
    });

    it("takes the automatic checks along, and leaves out checks that are not sound", () => {
        const checks = { items: [{ id: "c1", kind: "blinks", pin: "LED13", seconds: 1 }], given: true };
        expect(parseProjectFile(toProjectFile({ ...project(), checks }, "Lamp")).content.checks).toEqual(checks);
        expect(parseProjectFile(file({ checks: { items: [{ id: "c1", kind: "explode" }] } })).content.checks).toBeNull();
        expect(parseProjectFile(file({ checks: "all of them" })).content.checks).toBeNull();
    });

    it("gets a file name from the project's name", () => {
        expect(projectFileName("Lamp 2")).toBe("Lamp 2.dwengo");
        expect(projectFileName("")).toBe("project.dwengo");
        expect(projectFileName('a/b\\c:d*e?"f<g>h|i')).toBe("a b c d e f g h i.dwengo");
        expect(projectFileName("..")).toBe("project.dwengo");
        expect(projectFileName("x".repeat(300))).toHaveLength(80 + ".dwengo".length);
    });

    it("names a project after a file, but not after a name every download has", () => {
        expect(nameFromFile("Lamp 2.dwengo")).toBe("Lamp 2");
        expect(nameFromFile("lamp.xml")).toBe("lamp");
        expect(nameFromFile("blocks.xml")).toBe("");
        expect(nameFromFile("project.dwengo")).toBe("");
    });

    it.each([
        ["text that is not JSON", "<xml></xml>"],
        ["JSON that is not a project", JSON.stringify({ blocklyXml: blocks })],
        ["a list", "[1, 2]"],
        ["nothing", "null"],
        ["blocks that are not XML", file({ blocklyXml: "<xml><block>" })],
        ["blocks with another root", file({ blocklyXml: "<html></html>" })],
    ])("refuses %s", (_what, text) => {
        expect(parseProjectFile(text)).toBeNull();
    });

    it("gives a missing or unknown part its default", () => {
        const { name, content } = parseProjectFile(JSON.stringify({ format: "dwengo-project", version: 7, extra: "of a newer editor" }));
        expect(name).toBe("");
        expect(content).toEqual({ blocklyXml: "", view: "blocks", scenario: "board", board: "dwenguino", socialRobotXml: "", scenarioSettings: {}, scenarioDocuments: {}, fixed: null, checks: null, cppCode: [] });
        const odd = parseProjectFile(file({ view: "sideways", scenario: "<script>", board: "toaster", socialRobotXml: "<broken", name: 12 }));
        expect(odd).toMatchObject({ name: "", content: { view: "blocks", scenario: "board", board: "dwenguino", socialRobotXml: "" } });
    });

    it("keeps only code files that are code files, with safe names", () => {
        const { content } = parseProjectFile(file({ cppCode: [{ filename: "<b>x</b>.cpp", cppCode: "int a;" }, { filename: "no code" }, "text", null, { cppCode: "int b;" }] }));
        expect(content.cppCode).toEqual([{ filename: "bxb.cpp", cppCode: "int a;" }, { filename: "program.cpp", cppCode: "int b;" }]);
    });

    it("keeps only plain scenario settings under plain names", () => {
        const scenarioSettings = JSON.parse(`{
            "spyrograph": { "color": "#00ff00", "nested": { "a": 1 }, "$where": "x", "long": "${"x".repeat(201)}" },
            "conveyor": { "sensorPins": [1, 2, "3", true], "mixed": [1, [2]], "big": ${JSON.stringify(Array(51).fill(1))} },
            "a.b": { "color": "red" },
            "__proto__": { "polluted": true },
            "list": [1, 2]
        }`);
        const { content } = parseProjectFile(file({ scenarioSettings }));
        expect(content.scenarioSettings).toEqual({ spyrograph: { color: "#00ff00" }, conveyor: { sensorPins: [1, 2, "3", true] } });
        expect({}.polluted).toBeUndefined();
    });

    it("tells XML with a given root from other text", () => {
        expect(isXmlWithRoot(blocks, "xml")).toBe(true);
        expect(isXmlWithRoot("void setup(){}", "xml")).toBe(false);
        expect(isXmlWithRoot("<svg></svg>", "xml")).toBe(false);
    });
});
