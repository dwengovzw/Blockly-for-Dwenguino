/**
 * @jest-environment jsdom
 */
// A9.1: a tab's title is a file name from outside (another site, a saved program, an uploaded file):
// the tab shows it as text, never as HTML.
import { describe, expect, it, jest, beforeAll } from "@jest/globals";
import $ from "jquery";

// Monaco is loaded lazily from monaco_setup (A9.2): a fake records which containers got an editor.
const created = [];
const SRC = "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor";
jest.unstable_mockModule(`${SRC}/monaco_setup`, () => ({
    monaco: { editor: { create: (container, options) => {
        created.push(container.id);
        let value = options.value;
        return { getModel: () => ({ onDidChangeContent() {}, setValue: (v) => { value = v; } }), getValue: () => value };
    } } },
}));
// The IDE's god-object is not needed here.
jest.unstable_mockModule("../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/dwenguino_blockly.js", () => ({
    default: { basepath: "/" },
}));

let EditorPane;
beforeAll(async () => {
    globalThis.$ = $;
    globalThis.DwengoUI = { t: (id) => id };
    ({ default: EditorPane } = await import(`${SRC}/editor_pane`));
});

describe("tab titles", () => {
    it("shows a file name with markup as text and runs nothing", () => {
        document.body.innerHTML = '<div id="pane"></div>';
        window.__ran = false;
        const pane = new EditorPane("pane");
        pane.openTab("int x;", '<img src=x onerror="window.__ran=true">a.cpp');
        const tab = document.querySelector(".tablinks");
        expect(tab.querySelector("img[onerror]")).toBeNull();
        expect(tab.textContent).toContain("img srcx onerrorwindow.__rantruea.cpp");
        expect(pane.getCurrentTabName()).toBe("img srcx onerrorwindow.__rantruea.cpp");
        expect(window.__ran).toBe(false);
    });

    it("cleans a renamed tab's title the same way", () => {
        document.body.innerHTML = '<div id="pane"></div>';
        const pane = new EditorPane("pane");
        pane.openTab("int y;", "blocks.cpp");
        const title = document.querySelector(".tablinks > span:nth-child(2)");
        title.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
        const field = document.querySelector(".tablinks textarea");
        field.value = "<b>new</b>.cpp";
        field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
        expect(title.innerHTML).toBe("bnewb.cpp");
        expect(pane.getCurrentTabName()).toBe("bnewb.cpp");
    });
});

describe("Monaco is loaded only when the code view is shown (A9.2)", () => {
    it("keeps the code of tabs that were never shown, and gives a tab its editor when it is selected", async () => {
        document.body.innerHTML = '<div id="pane"></div>';
        created.length = 0;
        const pane = new EditorPane("pane");
        pane.openTab("// one", "een.cpp");
        pane.openTab("// two", "twee.cpp");
        expect(created).toEqual([]); // block mode: no editor, no Monaco
        expect(pane.getCurrentTabData()).toEqual([{ code: "// one", title: "een.cpp" }, { code: "// two", title: "twee.cpp" }]);

        await pane.show();
        const [een, twee] = pane.$_tabsInfo;
        expect(created).toEqual([twee.getEditorContainerId()]); // only the selected tab

        pane.selectTab(een);
        pane.selectTab(twee); // already has its editor
        expect(created).toEqual([twee.getEditorContainerId(), een.getEditorContainerId()]);

        pane.openTab("// three", "drie.cpp"); // once Monaco is there, a new tab gets its editor at once
        expect(created).toHaveLength(3);
        expect(pane.getCurrentCode()).toBe("// three");
    });
});
