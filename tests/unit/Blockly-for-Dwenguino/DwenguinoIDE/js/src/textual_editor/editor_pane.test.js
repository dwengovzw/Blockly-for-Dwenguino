/**
 * @jest-environment jsdom
 */
// The code view's files (A9.1–A9.4): one Monaco editor, a text model per tab, Monaco loaded only when the
// code view is shown, file names that are text, never HTML, and the events of <dwengo-code-view>; compile
// errors as markers (A9.6).
import { describe, expect, it, jest, beforeAll, beforeEach } from "@jest/globals";

// A fake Monaco: models hold text; the one editor shows one model and has a "view state" (here: a line).
const fake = { editorsCreated: 0, models: [], editor: null, themes: {}, createOptions: null, markers: new Map() };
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
function createEditor(host, options) {
    fake.editorsCreated++;
    fake.createOptions = options;
    fake.editor = {
        model: null, line: 1, options: { ...options },
        setModel(model) { this.model = model; this.line = 1; },
        getModel() { return this.model; },
        saveViewState() { return { line: this.line }; },
        restoreViewState(state) { this.line = state.line; },
        updateOptions(options) { Object.assign(this.options, options); },
        position: null, revealed: null, focused: false,
        setPosition(position) { this.position = position; },
        revealPositionInCenterIfOutsideViewport(position) { this.revealed = position; },
        focus() { this.focused = true; },
    };
    return fake.editor;
}
const defineTheme = (name, data) => { fake.themes[name] = data; };
/** Markers per model and owner, as monaco.editor.setModelMarkers keeps them. */
const setModelMarkers = (model, owner, markers) => { fake.markers.set(model, { owner, markers }); };
const markersOf = (tab) => fake.markers.get(tab._model)?.markers ?? [];
const SRC = "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor";
jest.unstable_mockModule(`${SRC}/monaco_setup`, () => ({ monaco: { editor: { create: createEditor, createModel, defineTheme, setModelMarkers }, MarkerSeverity: { Error: 8 } } }));

let EditorPane, ErrorLog, TextualEditor, dwengoTheme;
beforeAll(async () => {
    globalThis.DwengoUI = { t: (id) => id };
    ({ default: EditorPane } = await import(`${SRC}/editor_pane`));
    ({ default: ErrorLog } = await import(`${SRC}/error_log`));
    ({ default: TextualEditor } = await import(`${SRC}/textual_editor`));
    ({ dwengoTheme } = await import(`${SRC}/monaco_theme`));
});

/** Stands in for <dwengo-code-view>: a plain element whose properties the pane sets. */
function makeView(settings = {}) {
    const view = document.createElement("div");
    Object.assign(view, settings);
    return view;
}
let view, pane;
beforeEach(() => {
    fake.models.length = 0;
    fake.markers.clear();
    fake.editor = null;
    view = makeView();
    pane = new EditorPane(view, document.createElement("div"));
});
const titles = () => view.files.map((file) => file.title);
const shownCode = () => fake.editor.getModel()?.getValue();
const send = (type, detail) => view.dispatchEvent(new CustomEvent(type, { detail }));

describe("what the code view shows", () => {
    it("lists the open files, the selected one and the unsaved ones", () => {
        const een = pane.openTab("// one", "een.cpp");
        pane.openTab("// two", "twee.cpp");
        pane.saveAllTabs();
        pane.selectTab(een);
        expect(view.files).toEqual([
            { id: een.getTabId(), title: "een.cpp", unsaved: false },
            { id: expect.any(String), title: "twee.cpp", unsaved: false },
        ]);
        expect(view.selected).toBe(een.getTabId());
        een.setCode("// changed");
        expect(view.files[0].unsaved).toBe(true);
    });

    it("cleans a file name with markup: the view gets text, never HTML", () => {
        window.__ran = false;
        pane.openTab("int x;", '<img src=x onerror="window.__ran=true">a.cpp');
        expect(titles()).toEqual(["img srcx onerrorwindow.__rantruea.cpp"]);
        expect(pane.getCurrentTabName()).toBe("img srcx onerrorwindow.__rantruea.cpp");
        expect(window.__ran).toBe(false);
    });

    it("renames a file when the view asks, with the same cleaning, and counts that as a change", () => {
        const unsaved = jest.fn();
        pane.addOnHasBecomeUnsavedEventListener(unsaved);
        const tab = pane.openTab("int y;", "blocks.cpp");
        unsaved.mockClear();
        send("file-rename", { id: tab.getTabId(), title: "<b>new</b>.cpp" });
        expect(titles()).toEqual(["bnewb.cpp"]);
        expect(pane.getCurrentTabName()).toBe("bnewb.cpp");
        expect(unsaved).toHaveBeenCalled();
    });

    it("selects and closes the files the view asks for, and ignores unknown ids", async () => {
        const een = pane.openTab("// one", "een.cpp");
        const twee = pane.openTab("// two", "twee.cpp");
        await pane.show();
        send("file-select", { id: een.getTabId() });
        expect(shownCode()).toBe("// one");
        send("file-close", { id: "nonsense" });
        send("file-close", { id: een.getTabId() });
        expect(titles()).toEqual(["twee.cpp"]);
        expect(view.selected).toBe(twee.getTabId());
        expect(shownCode()).toBe("// two");
    });

    it("opens a new, empty file with a name that is not taken", () => {
        send("file-new");
        send("file-new");
        expect(titles()).toEqual(["program.cpp", "program (2).cpp"]);
        expect(pane.getCurrentCode()).toBe("");
    });

    it("downloads as program.cpp when no file is open", () => {
        expect(pane.getCurrentTabName()).toBe("program.cpp");
        expect(view.files).toEqual([]);
        expect(view.selected).toBeNull();
    });
});

describe("showing the editor", () => {
    it("never sets visibility: visible on the editor, so it hides with the code view", async () => {
        const container = document.createElement("div");
        pane = new EditorPane(view, container);
        const host = container.querySelector(".textual-editor-host");
        expect(host.style.visibility).toBe("hidden"); // no file yet
        const tab = pane.openTab("int a;", "a.cpp");
        await pane.show();
        expect(host.style.visibility).toBe(""); // inherits from the code view
        pane.closeTab(tab);
        expect(host.style.visibility).toBe("hidden");
    });
});

describe("the editor's settings", () => {
    it("creates the editor with the view's font size and minimap, in the Dwengo theme", async () => {
        view = makeView({ fontSize: 16, compact: true });
        pane = new EditorPane(view, document.createElement("div"));
        await pane.show();
        expect(fake.createOptions).toMatchObject({ fontSize: 16, minimap: { enabled: false }, theme: "dwengo-dark", automaticLayout: true, ariaLabel: "codeEditorLabel" });
        expect(fake.themes["dwengo-dark"]).toBeDefined();
    });

    it("follows the view when its size or the student's font size changes", async () => {
        await pane.show();
        send("editor-settings-changed", { fontSize: 20, compact: false });
        expect(fake.editor.options).toMatchObject({ fontSize: 20, minimap: { enabled: true } });
        send("editor-settings-changed", { fontSize: 16, compact: true });
        expect(fake.editor.options).toMatchObject({ fontSize: 16, minimap: { enabled: false } });
    });

    it("takes the theme's colours from the design tokens, and Monaco's defaults for what is not #rrggbb", () => {
        const tokens = { "--dwengo-code-bg": "#101010", "--dwengo-code-text": "#eeeeee", "--dwengo-green": "rgb(1 2 3)", "--dwengo-text-disabled": "#999999" };
        const theme = dwengoTheme((name) => tokens[name] ?? "");
        expect(theme.base).toBe("vs-dark");
        expect(theme.colors["editor.background"]).toBe("#101010");
        expect(theme.colors["editor.foreground"]).toBe("#eeeeee");
        expect(theme.colors["editorCursor.foreground"]).toBe("#87c544");
        expect(theme.rules).toContainEqual({ token: "comment", foreground: "999999", fontStyle: "italic" });
    });
});

describe("one editor, a model per tab", () => {
    it("loads Monaco only when shown, and creates a tab's model when the tab is first shown", async () => {
        pane.openTab("// one", "een.cpp");
        pane.openTab("// two", "twee.cpp");
        expect(fake.models).toHaveLength(0); // block mode: no Monaco, no models
        expect(pane.getCurrentTabData()).toEqual([{ code: "// one", title: "een.cpp" }, { code: "// two", title: "twee.cpp" }]);

        const before = fake.editorsCreated;
        await pane.show();
        await pane.show(); // showing again creates no second editor
        expect(fake.editorsCreated - before).toBe(1);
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
        expect(view.files[0].unsaved).toBe(true);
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
        pane.closeTab(twee);
        expect(model.disposed).toBe(true);
        expect(shownCode()).toBe("// one");
        expect(titles()).toEqual(["een.cpp"]);
        pane.closeTab(een);
        expect(fake.editor.getModel()).toBeNull();
        expect(pane.getCurrentTabData()).toEqual([]);
        expect(view.selected).toBeNull();
    });

    it("closes all tabs without asking (before a saved program's tabs are opened)", () => {
        pane.openTab("// one", "een.cpp");
        pane.openTab("// two", "twee.cpp");
        pane.closeTabs();
        expect(pane.getCurrentTabData()).toEqual([]);
        expect(view.files).toEqual([]);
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
        const loaded = new EditorPane(makeView(), document.createElement("div"));
        saved.forEach((t) => loaded.openTab(t.cppCode, t.filename));
        expect(loaded.getCurrentTabData()).toEqual([{ code: "void setup(){}", title: "een.cpp" }, { code: "void loop(){}", title: "blocks.cpp" }]);
    });
});

describe("the Output", () => {
    it("shows the compiler's lines as text, errors and warnings marked, the explanation above them", () => {
        const container = document.createElement("div");
        const log = new ErrorLog(container);
        expect(container.textContent).toBe("outputEmpty");
        const explanation = document.createElement("p");
        explanation.textContent = "explained";
        log.setContent("compiling\nprogram.cpp:3: error: <b>x</b> was not declared\nwarning: unused", explanation);
        expect(container.firstChild).toBe(explanation);
        const lines = [...container.querySelectorAll(".textual-output__log > div")];
        expect(lines.map((l) => [l.className, l.textContent])).toEqual([
            ["", "compiling"],
            ["textual-output__error", "program.cpp:3: error: <b>x</b> was not declared"],
            ["textual-output__warning", "warning: unused"],
        ]);
        expect(container.querySelector("b")).toBeNull();
        log.clearContent();
        expect(container.textContent).toBe("outputEmpty");
    });
});

describe("the code view's toolbar", () => {
    let editor;
    beforeEach(() => {
        document.body.innerHTML = '<div id="code_view"></div>';
        editor = new TextualEditor("code_view");
        view = document.getElementById("code_view");
    });

    it("puts the editor, the Output and the serial monitor in the view's slots", () => {
        expect([...view.children].map((el) => [el.localName, el.slot])).toEqual([["div", "editor"], ["div", "output"], ["serial-monitor", "serial"]]);
        expect(view.examples).toContain("Blink");
    });

    it("opens an example in a tab of its own", () => {
        send("example-open", { name: "Blink" });
        send("example-open", { name: "constructor" }); // not an example
        expect(view.files.map((f) => f.title)).toEqual(["Blink.cpp"]);
        expect(editor.getEditorPane().getCurrentCode()).toContain("setup");
    });

    it("copies the selected file's code and says so", async () => {
        view.showStatus = jest.fn();
        const writeText = jest.fn(() => Promise.resolve());
        Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
        editor.getEditorPane().openTab("int copied;", "a.cpp");
        send("copy-code");
        await Promise.resolve();
        await Promise.resolve();
        expect(writeText).toHaveBeenCalledWith("int copied;");
        expect(view.showStatus).toHaveBeenCalledWith("arduinoCodeCopied");
    });
});

describe("compile errors in the editor", () => {
    const PROGRAM = "void setup() {\n  int x = 3\n  delay(x);\n}\n\nvoid loop() {\n  undefinedThing();\n}\n";
    const TRACE = "sketch.cpp:3:3: error: expected ',' or ';' before 'delay'\nsketch.cpp:7:3: error: 'undefinedThing' was not declared in this scope";
    const translate = (key) => `[${key}]`;

    it("marks the errors on the compiled tab, as errors, with the explanation", async () => {
        const tab = pane.openTab(PROGRAM, "a.cpp");
        await pane.show();
        pane.startCompile(PROGRAM);
        pane.showCompileErrors(TRACE, translate);
        expect(fake.markers.get(tab._model).owner).toBe("dwengo-compile");
        expect(markersOf(tab).map((m) => [m.startLineNumber, m.startColumn, m.endColumn, m.severity])).toEqual([[3, 3, 8, 8], [7, 3, 17, 8]]);
        expect(markersOf(tab)[1].message).toBe("[notDeclared]\n'undefinedThing' was not declared in this scope");
    });

    it("keeps the markers on the compiled tab when another tab is selected meanwhile", async () => {
        const compiled = pane.openTab(PROGRAM, "a.cpp");
        await pane.show();
        pane.startCompile(PROGRAM);
        const other = pane.openTab("// other", "b.cpp");
        pane.showCompileErrors(TRACE, translate);
        expect(markersOf(compiled)).toHaveLength(2);
        expect(markersOf(other)).toEqual([]);
    });

    it("clears every tab's markers when the next compile starts", async () => {
        const tab = pane.openTab(PROGRAM, "a.cpp");
        await pane.show();
        pane.startCompile(PROGRAM);
        pane.showCompileErrors(TRACE, translate);
        pane.startCompile(PROGRAM);
        expect(markersOf(tab)).toEqual([]);
    });

    it("marks nothing when the compiled code is not the selected tab's (the IDE's empty program)", async () => {
        const tab = pane.openTab(PROGRAM, "a.cpp");
        await pane.show();
        pane.startCompile("void setup(){}\nvoid loop(){}\n");
        pane.showCompileErrors(TRACE, translate);
        expect(markersOf(tab)).toEqual([]);
    });

    it("goes to a line of the compiled tab, selecting it first, and gives the editor the focus", async () => {
        const compiled = pane.openTab(PROGRAM, "a.cpp");
        await pane.show();
        pane.startCompile(PROGRAM);
        pane.openTab("// other", "b.cpp");
        pane.goToLine(7, 3);
        expect(view.selected).toBe(compiled.getTabId());
        expect(shownCode()).toBe(PROGRAM);
        expect(fake.editor.position).toEqual({ lineNumber: 7, column: 3 });
        expect(fake.editor.revealed).toEqual({ lineNumber: 7, column: 3 });
        expect(fake.editor.focused).toBe(true);
    });

    it("forgets the compiled tab when it is closed", async () => {
        const compiled = pane.openTab(PROGRAM, "a.cpp");
        const other = pane.openTab("// other", "b.cpp");
        await pane.show();
        pane.selectTab(compiled);
        pane.startCompile(PROGRAM);
        pane.closeTab(compiled);
        pane.showCompileErrors(TRACE, translate);
        expect(markersOf(other)).toEqual([]);
        pane.goToLine(1); // the selected tab instead
        expect(view.selected).toBe(other.getTabId());
        expect(fake.editor.position).toEqual({ lineNumber: 1, column: 1 });
    });

    it("explains the errors in the Output, where a line is a button to it, also on a narrow view", async () => {
        document.body.innerHTML = '<div id="code_view"></div>';
        const editor = new TextualEditor("code_view");
        view = document.getElementById("code_view");
        view.revealPanel = jest.fn();
        view.revealEditor = jest.fn();
        const tab = editor.getEditorPane().openTab(PROGRAM, "a.cpp");
        await editor.show();
        editor.startCompile(PROGRAM);
        editor.showCompileErrors(TRACE, (key) => (key === "line" ? "Line %1" : `[${key}]`));
        expect(view.revealPanel).toHaveBeenCalledWith("output");
        expect(markersOf(tab)).toHaveLength(2);
        const buttons = [...view.querySelectorAll("#textual_editor_log_container button.compile-errors__goto")];
        expect(buttons.map((b) => b.textContent)).toEqual(["Line 3", "Line 7"]);
        buttons[1].click();
        expect(view.revealEditor).toHaveBeenCalled();
        expect(fake.editor.position).toEqual({ lineNumber: 7, column: 3 });
    });
});
