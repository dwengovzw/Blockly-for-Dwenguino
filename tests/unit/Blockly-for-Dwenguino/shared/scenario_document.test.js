// The document of a scenario (A12.4): what can be saved. The server uses the same check.
import { describe, expect, test } from "@jest/globals";
import { SCENARIO_DOCUMENT_LIMITS, isScenarioDocument, isScenarioDocuments, validScenarioDocuments } from "../../../../shared/types/scenario_document.ts";

const circuit = () => ({ version: 2, data: { parts: [{ id: "r1", type: "resistor", ohm: 220, at: [3, 4] }], wires: [], note: null, on: true } });
const deep = (levels) => (levels === 0 ? 1 : [deep(levels - 1)]);

describe("a scenario document", () => {
    test("is a version and plain JSON data", () => {
        expect(isScenarioDocument(circuit())).toBe(true);
        expect(isScenarioDocument({ version: 1, data: null })).toBe(true);
        expect(isScenarioDocument({ version: 1, data: "text" })).toBe(true);
        expect(isScenarioDocument({ version: 1, data: [] })).toBe(true);
    });

    test.each([
        ["nothing", null],
        ["a list", [1, 2]],
        ["no version", { data: {} }],
        ["no data", { version: 1 }],
        ["version 0", { version: 0, data: {} }],
        ["half a version", { version: 1.5, data: {} }],
        ["a version as text", { version: "1", data: {} }],
        ["a version beyond the limit", { version: SCENARIO_DOCUMENT_LIMITS.version + 1, data: {} }],
        ["something extra", { version: 1, data: {}, extra: 1 }],
        ["a number that is none", { version: 1, data: { x: Infinity } }],
        ["undefined inside", { version: 1, data: { x: undefined } }],
        ["a function inside", { version: 1, data: { x: () => 1 } }],
        ["a date inside", { version: 1, data: { x: new Date(0) } }],
        ["a name with a dollar", { version: 1, data: { $where: 1 } }],
        ["a name with a dot", { version: 1, data: { "a.b": 1 } }],
        ["an empty name", { version: 1, data: { "": 1 } }],
        ["__proto__ as a name", { version: 1, data: JSON.parse('{"__proto__": {"a": 1}}') }],
        ["constructor as a name", { version: 1, data: { list: [{ constructor: 1 }] } }],
        ["data deeper than the limit", { version: 1, data: deep(SCENARIO_DOCUMENT_LIMITS.depth + 1) }],
        ["data longer than the limit", { version: 1, data: "x".repeat(SCENARIO_DOCUMENT_LIMITS.characters) }],
    ])("is not %s", (_what, value) => {
        expect(isScenarioDocument(value)).toBe(false);
    });

    test("can be as deep and as long as the limits", () => {
        expect(isScenarioDocument({ version: 1, data: deep(SCENARIO_DOCUMENT_LIMITS.depth) })).toBe(true);
        expect(isScenarioDocument({ version: 1, data: "x".repeat(SCENARIO_DOCUMENT_LIMITS.characters - 2) })).toBe(true);
    });
});

describe("the documents of a project", () => {
    test("are documents under the names of scenarios", () => {
        expect(isScenarioDocuments({})).toBe(true);
        expect(isScenarioDocuments({ breadboard: circuit(), socialrobot: { version: 1, data: [] } })).toBe(true);
        expect(isScenarioDocuments({ "bread.board": circuit() })).toBe(false);
        expect(isScenarioDocuments({ breadboard: "circuit" })).toBe(false);
        expect(isScenarioDocuments([circuit()])).toBe(false);
        expect(isScenarioDocuments(null)).toBe(false);
        const many = Object.fromEntries(Array.from({ length: SCENARIO_DOCUMENT_LIMITS.scenarios + 1 }, (_, i) => ["s" + i, circuit()]));
        expect(isScenarioDocuments(many)).toBe(false);
    });

    test("of a file: the ones that can be saved are kept, the rest is left out", () => {
        const kept = validScenarioDocuments({
            breadboard: circuit(),
            broken: { version: 1, data: { $where: 1 } },
            "a.b": circuit(),
            text: "circuit",
        });
        expect(kept).toEqual({ breadboard: circuit() });
        expect(validScenarioDocuments(undefined)).toEqual({});
        expect(validScenarioDocuments("x")).toEqual({});
        expect(validScenarioDocuments([circuit()])).toEqual({});
    });
});
