/**
 * @jest-environment jsdom
 */
// A9.1: a tab's title is a file name from outside (another site, a saved program, an uploaded file):
// the tab shows it as text, never as HTML.
import { describe, expect, it, jest, beforeAll } from "@jest/globals";
import $ from "jquery";

// Monaco and the IDE's god-object are not needed to show a tab header.
jest.unstable_mockModule("monaco-editor", () => ({
    editor: { create: () => ({ getModel: () => ({ onDidChangeContent() {} }), getValue: () => "" }) },
    languages: { registerCompletionItemProvider() {}, CompletionItemKind: {}, CompletionItemInsertTextRule: {} },
}));
jest.unstable_mockModule("../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/dwenguino_blockly.js", () => ({
    default: { basepath: "/" },
}));

let EditorPane;
beforeAll(async () => {
    globalThis.$ = $;
    globalThis.DwengoUI = { t: (id) => id };
    ({ default: EditorPane } = await import("../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/editor_pane"));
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
