import BindMethods from "../utils/bindmethods.js"
import type * as Monaco from "monaco-editor/editor";
import LayoutConfig from "./layout_config";
import { TabInfo }   from "./tab_info"
import { loadMonaco, MonacoApi } from "./monaco_loader";
import DwenguinoBlockly from "../dwenguino_blockly.js";

/**
 * The files of the code view: a row of tabs above one Monaco editor (A9.3). Each tab has its own text
 * model; selecting a tab puts its model in the editor and restores its cursor and scroll position.
 */
class EditorPane{
    _containerId:string = "";
    _headerId:string = "editor_pane_header";
    _editorId:string = "editor_pane_editor";
    _tabSavedIndicatorId:string = "textual_editor_tab_saved_indicator";
    _tabHeaderContainer:JQuery<HTMLElement>;
    _tabHeaderContainerId:string = "editor_pane_tab_header_container";
    $_container:JQuery<HTMLElement>;
    $_editorPaneEditorContainer:JQuery<HTMLElement>;
    $_editorHost:JQuery<HTMLElement>;
    $_headerContainer:JQuery<HTMLElement>;
    $_tabsInfo:TabInfo[] = [];
    $_selectedTab:TabInfo|null = null;
    $_hasBecomeUnsavedEventListeners:Function[] = [];
    _monaco:MonacoApi|null = null; // set by show(); until then tabs keep their code without a model
    _editor:Monaco.editor.IStandaloneCodeEditor|null = null;

    constructor(containerId:string){
        BindMethods(this);
        this._containerId = containerId;

        this.$_container = $("#" + this._containerId);
        this.$_container.empty()
        this.$_headerContainer = $("<div>").attr("id", this._headerId).css({display: "flex"});

        this._tabHeaderContainer = $("<div>").attr("id", this._tabHeaderContainerId).attr("class", "tab");
        this._tabHeaderContainer.css(
            {
                width: "100%",
                height: "100%",
                "overflow-x": "scroll", 
                display: "flex", 
                "flex-direction": "row", 
                "-ms-overflow-style": "none", 
                "scrollbar-width": "none"
            });

        this.$_headerContainer.append(this._tabHeaderContainer);

        // The editor fills this box whatever its size: the box gets its size from the layout, never
        // from the editor inside it, so the editor can follow the pane when it grows or shrinks.
        this.$_editorPaneEditorContainer = $("<div>").attr("id", this._editorId);
        this.$_editorHost = $("<div>").attr("class", "textual-editor-host");
        this.$_editorPaneEditorContainer.append(this.$_editorHost);

        this.$_container.append(this.$_headerContainer);
        this.$_container.append(this.$_editorPaneEditorContainer);

        this.initStyle();
    }
    /**
     * @brief Set the style of the editor pane
     */
    initStyle(){
        this.$_container.css({"display": "flex", "flex-direction": "column", "background-color": LayoutConfig.backgroundColor, "color": LayoutConfig.foregroundColor, "padding-right": "1px", "min-width": "0"});
        this.$_headerContainer.css({"height": LayoutConfig.paneHeaderHeight, "flex": "none", "padding-left": "10px", "padding-top": "5px", "font-weight": "bold", "border-bottom": `solid ${LayoutConfig.borderColor} 1px`, "border-top": `solid ${LayoutConfig.borderColor} 1px`});
        this.$_editorPaneEditorContainer.css({"flex": "1 1 0", "min-height": "0", "position": "relative"});
        this.$_editorHost.css({"position": "absolute", "inset": "10px 0 0 0", "visibility": "hidden"});
    }

    selectTab(tabInfo:TabInfo){
        const previous = this.$_selectedTab;
        if (previous && previous !== tabInfo && this._editor && previous.hasModel()){
            previous.setViewState(this._editor.saveViewState());
        }
        this.$_selectedTab = tabInfo;
        $(".tablinks").css({"background-color": "rgba(255, 255, 255, 0.1)"});
        $(`#${tabInfo.getTabId()}`).css({"background-color": "rgba(255, 255, 255, 0.2)"});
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
            this.$_editorHost.css({"visibility": "hidden"});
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
        this.$_editorHost.css({"visibility": "visible"});
    }

    /**
     * The code view is shown: load Monaco (the first time), create the editor and show the selected tab.
     * Before this, tabs (e.g. from a saved program opened in block mode) only hold their code.
     */
    async show(){
        this._monaco = await loadMonaco();
        if (!this._editor){
            this._editor = this._monaco.editor.create(this.$_editorHost[0], {
                model: null,
                roundedSelection: false,
                scrollBeyondLastLine: false,
                theme: 'vs-dark',
                automaticLayout: true,       // follows its box when the window or the panes change size
                fixedOverflowWidgets: true,  // suggestions and hovers are not cut off by the pane's edges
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
        tabInfo.addOnSavedStateChangedListener(this.handleTabSavedStateChanged);
        this.$_tabsInfo.push(tabInfo);
        this.addTabHeader(tabInfo);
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

    /** Closes every tab; with notify, the student is asked about each unsaved one and can keep it. */
    closeTabs(notify=true){
        [...this.$_tabsInfo].forEach((tabInfo:TabInfo) => this.closeTab(tabInfo, notify));
    }

    /** Returns whether the tab was closed (the student can cancel closing an unsaved tab). */
    closeTab(tabInfo:TabInfo, notify=true){
        if (!tabInfo.getSaved() && notify){
            if (!confirm(DwengoUI.t("confirm_close"))){
                return false;
            }
        }
        $(`#${tabInfo.getTabId()}`).remove();
        this.$_tabsInfo = this.$_tabsInfo.filter((tab) => tab !== tabInfo);
        if (this.$_selectedTab === tabInfo){
            // Show another tab first, then free the closed tab's model.
            this.$_selectedTab = null;
            if (this.$_tabsInfo.length > 0){
                this.selectTab(this.$_tabsInfo[0]);
            } else {
                this.showSelectedTab();
            }
        }
        tabInfo.dispose();
        return true;
    }

    addTabHeader(tabInfo:TabInfo){
        let tabHtml = $("<span>").attr("id", tabInfo.getTabId()).attr("class", "tablinks")
        let tabSavedIndicator = $("<span>").attr("class", this._tabSavedIndicatorId).prop("display", false).text("*");
        let tabText = $("<span>").text(tabInfo.getTitle()); // a file name from outside: text, never HTML
        let tabTextEditField = $("<textarea>").attr("rows", 1).attr("cols", 20);
        let tabCloseButton = $("<img>");

        tabHtml.css({display: "flex", padding: "0 5px", margin: "0 5px", "flex-direction": "row", "justify-content": "space-between", "border-radius": "5px 5px 0 0", "background-color": "rgba(255, 255, 255, 0.2)", "align-items": "center"})
        tabTextEditField.css({display: "none", "background-color": "transparent", color: "inherit", "overflow": "hidden", border: "none", outline: "none", resize: "none", "box-shadow": "none"});
        tabCloseButton.attr("src", `${DwenguinoBlockly.basepath}DwenguinoIDE/img/icons/xmark-solid.svg`).css({width: "18px", height: "18px", "margin-left": "5px"})

        // Listen for saved state changes and hide star accordingly
        tabInfo.addOnSavedStateChangedListener((savedState:boolean) => { 
            tabSavedIndicator.prop("hidden", savedState);
        })

        tabText.on("click", (e) => {
            this.selectTab(tabInfo);
        })

        tabCloseButton.on("click", (e) => {
            this.closeTab(tabInfo);
        })

        tabText.on("dblclick", (e) => {
            let oldText = tabText.text();
            tabTextEditField.val(oldText);
            tabText.css({display: "none"});
            tabTextEditField.css({display: "inline"});
            tabTextEditField.select();
        })

        let handleFinishEditing = (e:any) => {
            let newText = tabTextEditField.val();
            if (newText !== undefined){
                tabInfo.setTitle(newText as string);
                tabText.text(tabInfo.getTitle());
                tabText.css({display: "inline"});
                tabTextEditField.css({display: "none"});
                this.handleTabSavedStateChanged(false);
            }
            
        }

        tabTextEditField.on("focusout", (e) => {
            handleFinishEditing(e);
        })

        tabTextEditField.on("keydown", (e) => {
            if (e.key == "Enter"){
                e.preventDefault();
                handleFinishEditing(e)
            } else if (e.key == "Escape"){ // hide textarea but do not update text
                e.preventDefault();
                let oldText = tabText.text();
                tabTextEditField.val(oldText); // Set the text that was in the tab back into the textfield
                tabText.css({display: "inline"});
                tabTextEditField.css({display: "none"});
            }
        })

        tabHtml.append(tabSavedIndicator);
        tabHtml.append(tabText);
        tabHtml.append(tabTextEditField);
        tabHtml.append(tabCloseButton);
        this._tabHeaderContainer.append(tabHtml);
    }

    getCurrentCode(){
        return this.$_selectedTab ? this.$_selectedTab.getCode() : "";
    }

    getCurrentTabName(){
        return this.$_selectedTab ? this.$_selectedTab.getTitle() : "No file selected";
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
