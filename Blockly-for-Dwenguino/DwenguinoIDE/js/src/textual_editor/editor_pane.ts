import BindMethods from "../utils/bindmethods.js"
import type * as Monaco from "monaco-editor/editor";
import { TabInfo } from "./tab_info"
import { loadMonaco, MonacoApi } from "./monaco_loader";
import { dwengoTheme, THEME_NAME } from "./monaco_theme";
import type { CodeViewElement, EditorSettings } from "./code_view_element";
import { compileMarkers, markerRange } from "./compile_markers";
import { defaultFileName, type FileLanguage } from "./file_language";

/** Monaco's owner of the compile markers, so that they are replaced without touching other markers. */
const COMPILE_MARKER_OWNER = "dwengo-compile";

/**
 * The files of the code view and its one Monaco editor (A9.3). Each tab has its own text model; selecting a
 * tab puts its model in the editor and restores its cursor and scroll position. The tabs themselves are
 * drawn by <dwengo-code-view> (A9.4): this class tells it which files are open and acts on its events.
 */
class EditorPane{
    _view:CodeViewElement;
    _editorHost:HTMLElement;
    $_tabsInfo:TabInfo[] = [];
    $_selectedTab:TabInfo|null = null;
    $_hasBecomeUnsavedEventListeners:Function[] = [];
    _monaco:MonacoApi|null = null; // set by show(); until then tabs keep their code without a model
    _editor:Monaco.editor.IStandaloneCodeEditor|null = null;
    /** The tab whose code was sent to the compiler last, while it is open (A9.6). */
    _compiledTab:TabInfo|null = null;

    /**
     * view: the <dwengo-code-view> element; editorContainer: its "editor" slot, in which the editor is made.
     */
    _fixed = false;
    /** The language of the selected board's programs: a new file gets its extension (A18.6). */
    _language:FileLanguage = "cpp";
    constructor(view:CodeViewElement, editorContainer:HTMLElement){
        BindMethods(this);
        this._view = view;
        // The editor fills this box whatever its size: the box gets its size from the layout, never
        // from the editor inside it, so the editor can follow the pane when it grows or shrinks.
        this._editorHost = document.createElement("div");
        // "monaco-component": Monaco defines its theme colours (--vscode-*) on that class. Its context menu
        // lives in a shadow root hosted in this box, outside .monaco-editor, and inherits them only from here.
        this._editorHost.className = "textual-editor-host monaco-component";
        this._editorHost.style.visibility = "hidden";
        editorContainer.append(this._editorHost);

        const onFile = (handler:(tab:TabInfo, detail:any) => void) => (event:Event) => {
            const detail = (event as CustomEvent).detail;
            const tab = this.$_tabsInfo.find((t) => t.getTabId() === detail?.id);
            if (tab){
                handler(tab, detail);
            }
        };
        view.addEventListener("file-select", onFile((tab) => this.selectTab(tab)));
        view.addEventListener("file-close", onFile((tab) => this.closeTab(tab)));
        view.addEventListener("file-rename", onFile((tab, detail) => this.renameTab(tab, detail.title)));
        view.addEventListener("file-new", () => this.openTab("", this.uniqueTitle(defaultFileName(this._language))));
        view.addEventListener("editor-settings-changed", (event) => this.applySettings((event as CustomEvent<EditorSettings>).detail));
        this.updateView();
    }

    /** Tells the code view which files are open, which one is selected and which are unsaved. */
    updateView(){
        this._view.files = this.$_tabsInfo.map((tab) => ({ id: tab.getTabId(), title: tab.getTitle(), unsaved: !tab.getSaved() }));
        this._view.selected = this.$_selectedTab?.getTabId() ?? null;
    }

    selectTab(tabInfo:TabInfo){
        const previous = this.$_selectedTab;
        if (previous && previous !== tabInfo && this._editor && previous.hasModel()){
            previous.setViewState(this._editor.saveViewState());
        }
        this.$_selectedTab = tabInfo;
        this.updateView();
        this.showSelectedTab();
    }

    /** Puts the selected tab's model in the editor (once Monaco is loaded); no tab: no editor. */
    showSelectedTab(){
        if (!this._editor || !this._monaco){
            return;
        }
        const tab = this.$_selectedTab;
        if (!tab){
            this._editor.setModel(null);
            this._editorHost.style.visibility = "hidden";
            return;
        }
        const model = tab.getModel(this._monaco);
        if (this._editor.getModel() !== model){
            this._editor.setModel(model);
            const viewState = tab.getViewState();
            if (viewState){
                this._editor.restoreViewState(viewState);
            }
        }
        // Not "visible": that would win over the hidden code view (#db_code_pane) in block mode.
        this._editorHost.style.visibility = "";
    }

    /** Monaco's options for the view's size: a narrow view gets a larger font and no minimap. */
    editorOptions(settings:Partial<EditorSettings>):Monaco.editor.IEditorOptions{
        return {
            fontSize: settings.fontSize ?? 14,
            minimap: { enabled: !settings.compact },
            readOnly: this._fixed,
        };
    }

    /** The code is fixed, or free again (a starter project, A15.6): it is read, not typed in, and its files stay. */
    setFixed(fixed:boolean){
        this._fixed = fixed;
        this._view.fixed = fixed;
        this._editor?.updateOptions({ readOnly: fixed });
    }

    applySettings(settings:EditorSettings){
        this._editor?.updateOptions(this.editorOptions(settings));
    }

    /**
     * The code view is shown: load Monaco (the first time), create the editor and show the selected tab.
     * Before this, tabs (e.g. from a saved program opened in block mode) only hold their code.
     */
    async show(){
        this._monaco = await loadMonaco();
        if (!this._editor){
            this._monaco.editor.defineTheme(THEME_NAME, dwengoTheme());
            this._editor = this._monaco.editor.create(this._editorHost, {
                model: null,
                roundedSelection: false,
                scrollBeyondLastLine: false,
                theme: THEME_NAME,
                automaticLayout: true,       // follows its box when the window or the panes change size
                fixedOverflowWidgets: true,  // suggestions and hovers are not cut off by the pane's edges
                ariaLabel: DwengoUI.t("codeEditorLabel"),
                ...this.editorOptions({ fontSize: this._view.fontSize, compact: this._view.compact }),
            });
        }
        this.showSelectedTab();
    }

    /** Opens a file in a new tab; the same file (title and code) already open is selected instead. */
    openTab(code:string = "", title:string|null=null){
        const tabInfo = new TabInfo(code, title);
        const existing = this.$_tabsInfo.find((tab) => tab.getTitle() === tabInfo.getTitle() && tab.getCode() === code);
        if (existing){
            this.selectTab(existing);
            return existing;
        }
        return this.addTab(tabInfo);
    }

    addTab(tabInfo:TabInfo){
        tabInfo.addOnSavedStateChangedListener((saved:boolean) => {
            this.updateView();
            this.handleTabSavedStateChanged(saved);
        });
        this.$_tabsInfo.push(tabInfo);
        this.selectTab(tabInfo);
        this.handleTabSavedStateChanged(false);
        return tabInfo;
    }

    /**
     * Shows the code the blocks generate. The tab that holds earlier generated code is reused as long as the
     * student has not changed it; otherwise the code opens in a new tab ("blocks (2).cpp", ...), so their
     * changes are kept.
     */
    openGeneratedCode(code:string, title:string = "blocks.cpp"){
        const unchanged = this.$_tabsInfo.find((tab) => tab.generatedCode !== null && tab.getCode() === tab.generatedCode);
        const reuse = unchanged ?? this.$_tabsInfo.find((tab) => tab.getCode() === code);
        if (reuse){
            if (reuse.getCode() !== code){
                reuse.setCode(code);
            }
            reuse.generatedCode = code;
            this.selectTab(reuse);
            return reuse;
        }
        const tabInfo = new TabInfo(code, this.uniqueTitle(title));
        tabInfo.generatedCode = code;
        return this.addTab(tabInfo);
    }

    /**
     * After a program is loaded: the tabs whose code is what its blocks generate count as generated code
     * (the saved program does not record that), so switching to code reuses them.
     */
    markGeneratedCode(code:string){
        this.$_tabsInfo.forEach((tab) => {
            if (tab.getCode() === code){
                tab.generatedCode = code;
            }
        });
    }

    /** "blocks.cpp", or "blocks (2).cpp", "blocks (3).cpp", ... if that name is taken. */
    uniqueTitle(title:string){
        const taken = new Set(this.$_tabsInfo.map((tab) => tab.getTitle()));
        if (!taken.has(title)){
            return title;
        }
        const dot = title.lastIndexOf(".");
        const [name, extension] = dot > 0 ? [title.slice(0, dot), title.slice(dot)] : [title, ""];
        let n = 2;
        while (taken.has(`${name} (${n})${extension}`)){
            n++;
        }
        return `${name} (${n})${extension}`;
    }

    renameTab(tabInfo:TabInfo, title:string){
        tabInfo.setTitle(title); // cleaned there: a file name is text, never HTML
        this.updateView();
        this.handleTabSavedStateChanged(false);
    }

    handleTabSavedStateChanged(saved:boolean){
        if (!saved){
            this.$_hasBecomeUnsavedEventListeners.forEach((func) => func());
        }
    }

    addOnHasBecomeUnsavedEventListener(func:Function){
        this.$_hasBecomeUnsavedEventListeners.push(func);
    }

    removeOnHasBecomeUnsavedEventListener(func:Function){
        this.$_hasBecomeUnsavedEventListeners = this.$_hasBecomeUnsavedEventListeners.filter((f) => f != func);
    }

    /** Closes every tab, without asking (e.g. before a saved program's tabs are opened). */
    closeTabs(){
        [...this.$_tabsInfo].forEach((tabInfo:TabInfo) => this.closeTab(tabInfo));
    }

    /**
     * Closes a tab. The code view asks the student first when the tab is unsaved (A8.3 dialog).
     */
    closeTab(tabInfo:TabInfo){
        this.$_tabsInfo = this.$_tabsInfo.filter((tab) => tab !== tabInfo);
        if (this._compiledTab === tabInfo){
            this._compiledTab = null;
        }
        if (this.$_selectedTab === tabInfo){
            // Show another tab first, then free the closed tab's model.
            this.$_selectedTab = null;
            if (this.$_tabsInfo.length > 0){
                this.selectTab(this.$_tabsInfo[0]);
            } else {
                this.showSelectedTab();
            }
        }
        this.updateView();
        tabInfo.dispose();
    }

    /**
     * A compile starts with this code: clear the markers of the last compile, and remember the tab, if
     * the code is the selected tab's (the IDE can also compile other code).
     */
    startCompile(code:string){
        this.$_tabsInfo.forEach((tab) => {
            if (tab.hasModel() && this._monaco){
                this._monaco.editor.setModelMarkers(tab.getModel(this._monaco), COMPILE_MARKER_OWNER, []);
            }
        });
        const tab = this.$_selectedTab;
        this._compiledTab = tab && tab.getCode() === code ? tab : null;
    }

    /**
     * The compiler's errors as squiggles on the compiled tab, with the explanation on hover. The lines are
     * those of the code that was compiled; Monaco moves the markers along when the student edits.
     */
    showCompileErrors(trace:string, translate:(key:string) => string){
        const tab = this._compiledTab;
        if (!tab || !this._monaco){
            return;
        }
        const model = tab.getModel(this._monaco);
        const severity = this._monaco.MarkerSeverity.Error;
        const markers = compileMarkers(trace, model.getValue(), translate).map((marker) => ({ ...marker, severity }));
        this._monaco.editor.setModelMarkers(model, COMPILE_MARKER_OWNER, markers);
    }

    /** The selected board's programs are in this language: what a new file is named. */
    setProgramLanguage(language:FileLanguage){
        this._language = language;
    }

    /**
     * A program stopped on the board with an error on this line (A18.6): a squiggle on the line of the tab
     * that was sent (see startCompile), with the error on hover. The next program that is sent clears it.
     */
    showProgramError(line:number, message:string){
        const tab = this._compiledTab;
        if (!tab || !this._monaco){
            return;
        }
        const model = tab.getModel(this._monaco);
        if (line < 1 || line > model.getLineCount()){
            return;
        }
        this._monaco.editor.setModelMarkers(model, COMPILE_MARKER_OWNER, [{
            startLineNumber: line, endLineNumber: line, ...markerRange(model.getLineContent(line), null),
            message, severity: this._monaco.MarkerSeverity.Error,
        }]);
    }

    /** Puts the cursor on a line of the compiled tab (selecting it first) and gives the editor the focus. */
    goToLine(line:number, column:number|null = null){
        const tab = this._compiledTab ?? this.$_selectedTab;
        if (!tab || !this.$_tabsInfo.includes(tab)){
            return;
        }
        if (tab !== this.$_selectedTab){
            this.selectTab(tab);
        }
        if (!this._editor){
            return;
        }
        const position = { lineNumber: line, column: column ?? 1 };
        this._editor.setPosition(position);
        this._editor.revealPositionInCenterIfOutsideViewport(position);
        this._editor.focus();
    }

    getCurrentCode(){
        return this.$_selectedTab ? this.$_selectedTab.getCode() : "";
    }

    /** The selected file's name, also used for downloads. */
    getCurrentTabName(){
        return this.$_selectedTab ? this.$_selectedTab.getTitle() : defaultFileName(this._language);
    }

    saveCurrentTab(){
        if (this.$_selectedTab){
            this.$_selectedTab.setSaved(true);
        };
    }

    saveAllTabs(){
        this.$_tabsInfo.forEach((tabInfo:TabInfo) => tabInfo.setSaved(true));
    }

    getCurrentTabData() {
        return this.$_tabsInfo.map((tabInfo) => {
            return {
                code: tabInfo.getCode(),
                title: tabInfo.getTitle()
            }
        })
    }
}

export default EditorPane;
