/**
 * @jest-environment jsdom
 */
// The breadboard in the simulator (A12.7): the editor above the board, and the circuit as the
// scenario's document. The editor itself is a Lit part of the dashboards bundle; here it is a
// plain element.
import { beforeEach, describe, expect, test } from "@jest/globals";
import manifest from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/breadboard/manifest.ts";
import { DOCUMENT_VERSION, EMPTY_CIRCUIT, addFootprintPart, addPart, addWire, fromDocument, toDocument }
    from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/breadboard/circuit.ts";
import { parseProjectFile, toProjectFile } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/project/project_file.ts";
import BoardState from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/board_state.ts";
import { ScenarioStore } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/scenario_store.ts";
import { isScenarioDocument } from "../../../../../../../../shared/types/scenario_document.ts";

async function make() {
    const module = (await manifest.load()).default;
    return module.create(null, manifest.name);
}
const circuit = () => addWire(addPart(EMPTY_CIRCUIT, "led", ["d9", "d10"], { color: "green" }).circuit, "xr5", "a5", "red").circuit;
const editor = () => document.getElementById("sim_breadboard");

beforeEach(() => {
    globalThis.DwengoUI = { t: (id) => id };
    globalThis.settings = { basepath: "/" };
    document.body.innerHTML = '<div id="panes"><p>what another scenario left</p></div>';
});

describe("the breadboard scenario", () => {
    test("its manifest: offered, for boards with the expansion connector, with a document of the circuit's version", () => {
        expect(manifest).toMatchObject({ name: "breadboard", needs: ["expansion"], toolbox: "board.xml", functions: [] });
        expect(manifest.hidden).toBeUndefined();
        expect(manifest.documentVersion).toBe(DOCUMENT_VERSION);
    });

    test("shows the editor above and the board under it, and nothing of the scenario before", async () => {
        const scenario = await make();
        scenario.init(new BoardState("dwenguino"), "panes");
        expect(document.querySelector("#panes p")).toBeNull();
        expect(document.querySelector("#sim_field_pane.sim_breadboard_field > dwengo-breadboard-editor#sim_breadboard")).not.toBeNull();
        expect(document.querySelector("#sim_field_pane + #sim_board_pane #sim_board")).not.toBeNull();
        expect(editor().circuit).toBe(EMPTY_CIRCUIT);
        expect(scenario.getDocument()).toBeNull(); // an empty breadboard is no document
    });

    test("a change in the editor is the scenario's circuit, and tells the project that it changed", async () => {
        const scenario = await make();
        let changes = 0;
        scenario.addStateHasChangedListener(() => changes++);
        scenario.init(new BoardState("dwenguino"), "panes");
        const built = circuit();
        editor().dispatchEvent(new CustomEvent("circuit-change", { detail: { circuit: built } }));
        expect(changes).toBe(1);
        expect(scenario.getCircuit()).toBe(built);
        const data = scenario.getDocument();
        expect(isScenarioDocument({ version: manifest.documentVersion, data })).toBe(true);
        expect(data).toEqual(toDocument(built));
    });

    test("a project's document is shown, also when it comes while the editor is open; that is no change", async () => {
        const scenario = await make();
        let changes = 0;
        scenario.addStateHasChangedListener(() => changes++);
        scenario.applyDocument(toDocument(circuit()), 1);
        scenario.init(new BoardState("dwenguino"), "panes");
        expect(editor().circuit).toEqual(circuit());
        scenario.applyDocument({ parts: [], wires: [{ id: "w4", from: "a1", to: "a2", color: "blue" }, { id: "w5", from: "a1", to: "zz" }] }, 1);
        expect(editor().circuit.wires).toEqual([{ id: "w4", from: "a1", to: "a2", color: "blue" }]);
        expect(changes).toBe(0);
    });

    test("the circuit stays when the user leaves the scenario and comes back; the old editor is no longer listened to", async () => {
        const scenario = await make();
        scenario.init(new BoardState("dwenguino"), "panes");
        const first = editor();
        const built = circuit();
        first.dispatchEvent(new CustomEvent("circuit-change", { detail: { circuit: built } }));
        scenario.destroy();
        expect(document.getElementById("sim_field_pane")).toBeNull();
        expect(document.getElementById("sim_board_pane")).toBeNull();
        first.dispatchEvent(new CustomEvent("circuit-change", { detail: { circuit: EMPTY_CIRCUIT } }));
        expect(scenario.getCircuit()).toBe(built);
        scenario.init(new BoardState("dwenguino_v3"), "panes");
        expect(editor()).not.toBe(first);
        expect(editor().circuit).toBe(built);
    });

    test("through the store the circuit goes into the project and comes back out of it", async () => {
        const store = new ScenarioStore(null, [manifest]);
        const data = toDocument(circuit());
        store.applyDocuments({ breadboard: { version: 1, data } });
        const { scenario } = await store.load("breadboard");
        expect(scenario.getCircuit()).toEqual(circuit());
        expect(store.getDocuments()).toEqual({ breadboard: { version: 1, data } });
        // A document of a newer version is kept as it is: this page could only lose what is in it.
        const newer = { breadboard: { version: 2, data: { parts: [], wires: [], traces: [1] } } };
        store.applyDocuments(newer);
        expect(store.getDocuments()).toEqual(newer);
    });

    test("a circuit with every part goes into the project file and comes out of it the same", async () => {
        let built = circuit();
        built = addPart(built, "resistor", ["a2", "a6"], { ohm: 10000 }).circuit;
        built = addFootprintPart(built, "button", "e12", 0).circuit;
        built = addFootprintPart(built, "potentiometer", "h1", 0).circuit;
        expect(built.parts.map((part) => part.type)).toEqual(["led", "resistor", "button", "potentiometer"]);
        const store = new ScenarioStore(null, [manifest]);
        const { scenario } = await store.load("breadboard");
        scenario.applyDocument(toDocument(built), DOCUMENT_VERSION);
        const text = toProjectFile({ blocklyXml: "", view: "blocks", scenario: "breadboard", board: "dwenguino", socialRobotXml: "",
            scenarioSettings: {}, scenarioDocuments: store.getDocuments(), cppCode: [] }, "Lamp");
        const opened = parseProjectFile(text).content;
        expect(opened.scenario).toBe("breadboard");
        expect(fromDocument(opened.scenarioDocuments.breadboard.data, opened.scenarioDocuments.breadboard.version)).toEqual(built);
    });
});
