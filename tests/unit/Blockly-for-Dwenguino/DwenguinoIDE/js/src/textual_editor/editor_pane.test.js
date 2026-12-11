/**
 * @jest-environment jsdom
 */
// The code view's tabs (A9.1, A9.2, A9.3): one Monaco editor, a text model per tab, Monaco loaded only
// when the code view is shown, and file names that are text, never HTML.
import { describe, expect, it, jest, beforeAll, beforeEach } from "@jest/globals";
import $ from "jquery";

// A fake Monaco: models hold text; the one editor shows one model and has a "view state" (here: a line).
const fake = { editorsCreated: 0, models: [], editor: null };
function createModel(value) {
    const listeners = [];
    const model = {
        value, disposed: false,
        getValue: () => model.value,
        setValue: (v) => { model.value = v; listeners.forEach((l) => l()); },
        onDidChangeContent: (l) => { listeners.push(l); return { dispose: () => listeners.splice(listeners.indexOf(l), 1) }; },
        dispose: () => { model.disposed = true; },
    };
    fake.models.push(model);
    return model;
}
function createEditor() {
    fake.editorsCreated++;
    fake.editor = {
        model: null, line: 1,
        setModel(model) { this.model = model; this.line = 1; },
        getModel() { return this.model; },
        saveViewState() { return { line: this.line }; },
        restoreViewState(state) { this.line = state.line; },
    };
    return fake.editor;
}
const SRC = "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor";
jest.unstable_mockModule(`${SRC}/monaco_setup`, () => ({ monaco: { editor: { create: createEditor, createModel } } }));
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

let pane;
beforeEach(() => {
    document.body.innerHTML = '<div id="pane"></div>';
    fake.models.length = 0;
    pane = new EditorPane("pane");
});
const titles = () => [...document.querySelectorAll(".tablinks > span:nth-child(2)")].map((e) => e.textContent);
const shownCode = () => fake.editor.getModel()?.getValue();

describe("tab titles", () => {
    it("shows a file name with markup as text and runs nothing", () => {
        window.__ran = false;
        pane.openTab("int x;", '<img src=x onerror="window.__ran=true">a.cpp');
        const tab = document.querySelector(".tablinks");
        expect(tab.querySelector("img[onerror]")).toBeNull();
        expect(tab.textContent).toContain("img srcx onerrorwindow.__rantruea.cpp");
        expect(pane.getCurrentTabName()).toBe("img srcx onerrorwindow.__rantruea.cpp");
        expect(window.__ran).toBe(false);
    });

    it("cleans a renamed tab's title the same way", () => {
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

describe("one editor, a model per tab", () => {
    it("loads Monaco only when shown, and creates a tab's model when the tab is first shown", async () => {
        pane.openTab("// one", "een.cpp");
        pane.openTab("// two", "twee.cpp");
        expect(fake.models).toHaveLength(0); // block mode: no Monaco, no models
        expect(pane.getCurrentTabData()).toEqual([{ code: "// one", title: "een.cpp" }, { code: "// two", title: "twee.cpp" }]);

        await pane.show();
        await pane.show(); // showing again creates no second editor
        expect(fake.editorsCreated).toBe(1);
        expect(fake.models.map((m) => m.value)).toEqual(["// two"]); // only the selected tab
        expect(shownCode()).toBe("// two");

        pane.selectTab(pane.$_tabsInfo[0]);
        expect(shownCode()).toBe("// one");
        expect(fake.models).toHaveLength(2);
    });

    it("keeps each tab's position when switching tabs", async () => {
        const een = pane.openTab("// one", "een.cpp");
        const twee = pane.openTab("// two", "twee.cpp");
        await pane.show();
        fake.editor.line = 7; // the student scrolled in twee.cpp
        pane.selectTab(een);
        expect(fake.editor.line).toBe(1);
        fake.editor.line = 3;
        pane.selectTab(twee);
        expect(fake.editor.line).toBe(7);
        pane.selectTab(een);
        expect(fake.editor.line).toBe(3);
    });

    it("reads the code a student typed from the tab's model", async () => {
        pane.openTab("int a;", "een.cpp");
        await pane.show();
        fake.editor.getModel().setValue("int a = 5;");
        expect(pane.getCurrentCode()).toBe("int a = 5;");
        expect(pane.getCurrentTabData()).toEqual([{ code: "int a = 5;", title: "een.cpp" }]);
    });

    it("marks a tab unsaved when its code changes, and tells the IDE", async () => {
        const unsaved = jest.fn();
        pane.addOnHasBecomeUnsavedEventListener(unsaved);
        const tab = pane.openTab("int a;", "een.cpp");
        pane.saveAllTabs();
        expect(tab.getSaved()).toBe(true);
        unsaved.mockClear();
        await pane.show();
        fake.editor.getModel().setValue("int b;");
        expect(tab.getSaved()).toBe(false);
        expect(unsaved).toHaveBeenCalled();
    });

    it("opens the same file twice as one tab, but two files with the same code as two tabs", () => {
        pane.openTab("int a;", "een.cpp");
        pane.openTab("int a;", "een.cpp");
        pane.openTab("int a;", "kopie.cpp");
        expect(titles()).toEqual(["een.cpp", "kopie.cpp"]);
    });
});

describe("closing tabs", () => {
    it("frees the closed tab's model and shows another tab", async () => {
        const een = pane.openTab("// one", "een.cpp");
        const twee = pane.openTab("// two", "twee.cpp");
        await pane.show();
        const model = fake.editor.getModel();
        expect(pane.closeTab(twee, false)).toBe(true);
        expect(model.disposed).toBe(true);
        expect(shownCode()).toBe("// one");
        expect(titles()).toEqual(["een.cpp"]);
        pane.closeTab(een, false);
        expect(fake.editor.getModel()).toBeNull();
        expect(pane.getCurrentTabData()).toEqual([]);
    });

    it("asks before closing an unsaved tab, and keeps it when the student says no", () => {
        const tab = pane.openTab("// one", "een.cpp");
        window.confirm = jest.fn(() => false);
        expect(pane.closeTab(tab)).toBe(false);
        expect(titles()).toEqual(["een.cpp"]);
        pane.closeTabs(); // the same question; the tab stays and is not forgotten
        expect(pane.getCurrentTabData()).toEqual([{ code: "// one", title: "een.cpp" }]);
        pane.closeTabs(false);
        expect(pane.getCurrentTabData()).toEqual([]);
    });
});

describe("code generated by the blocks", () => {
    it("reuses blocks.cpp while the student has not changed it", async () => {
        pane.openGeneratedCode("// version 1");
        pane.openGeneratedCode("// version 2");
        expect(titles()).toEqual(["blocks.cpp"]);
        expect(pane.getCurrentCode()).toBe("// version 2");
        await pane.show();
        pane.openGeneratedCode("// version 3");
        expect(titles()).toEqual(["blocks.cpp"]);
        expect(shownCode()).toBe("// version 3");
    });

    it("opens blocks (2).cpp once the student changed blocks.cpp, and keeps the changes", async () => {
        pane.openGeneratedCode("// version 1");
        await pane.show();
        fake.editor.getModel().setValue("// version 1, changed by hand");
        pane.openGeneratedCode("// version 2");
        pane.openGeneratedCode("// version 3"); // blocks (2).cpp is unchanged: reused
        expect(pane.getCurrentTabData()).toEqual([
            { code: "// version 1, changed by hand", title: "blocks.cpp" },
            { code: "// version 3", title: "blocks (2).cpp" },
        ]);
    });

    it("after loading a program, reuses the tab that holds what the blocks generate", () => {
        pane.openTab("// generated", "blocks.cpp"); // as loadState opens saved tabs
        pane.openTab("// my own", "mine.cpp");
        pane.markGeneratedCode("// generated");
        pane.openGeneratedCode("// generated after a change to the blocks");
        expect(titles()).toEqual(["blocks.cpp", "mine.cpp"]);
        expect(pane.getCurrentCode()).toBe("// generated after a change to the blocks");
    });
});

describe("saving and loading", () => {
    it("gives back the same tabs after a save and a load", async () => {
        pane.openTab("void setup(){}", "een.cpp");
        pane.openGeneratedCode("void loop(){}");
        await pane.show();
        // What saveStateHandler stores, and how loadState opens it again (setOpenTextualEditorTabs).
        const saved = pane.getCurrentTabData().map((t) => ({ filename: t.title, cppCode: t.code }));
        document.body.innerHTML = '<div id="pane2"></div>';
        const loaded = new EditorPane("pane2");
        saved.forEach((t) => loaded.openTab(t.cppCode, t.filename));
        expect(loaded.getCurrentTabData()).toEqual([{ code: "void setup(){}", title: "een.cpp" }, { code: "void loop(){}", title: "blocks.cpp" }]);
    });
});
