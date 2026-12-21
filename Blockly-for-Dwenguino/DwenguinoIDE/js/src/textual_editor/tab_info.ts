import type * as Monaco from "monaco-editor/editor";
import type { MonacoApi } from "./monaco_loader";
import { safeFileName } from "../../../../../shared/constants/file_names.js";
import { languageOfFile } from "./file_language";

export { TabInfo }

type OnSaveStateChangedListener = (saveState: boolean) => void;

let nextTabNumber = 0;

/**
 * One file of the code view. The code view has one Monaco editor (A9.3); each tab has its own text model,
 * created the first time the tab is shown, and remembers its cursor and scroll position. Until it has a
 * model, the tab only keeps its code.
 */
class TabInfo{
    _tabId:string;
    _tabTitle:string;
    _code:string;
    _model:Monaco.editor.ITextModel|null = null;
    _monaco:MonacoApi|null = null;
    _modelListener:Monaco.IDisposable|null = null;
    _viewState:Monaco.editor.ICodeEditorViewState|null = null;
    _saved:boolean = false;
    _onSaveStateChangedListeners:OnSaveStateChangedListener[] = [];
    /** The code the blocks generated for this tab, while it came from the blocks (see EditorPane.openGeneratedCode). */
    generatedCode:string|null = null;

    constructor(code = "", title:string|null=null){
        this._tabId = `textual_editor_tab_${nextTabNumber++}`;
        this._tabTitle = title ? safeFileName(title) : DwengoUI.t("defaultTabTitle");
        this._code = code;
    }

    addOnSavedStateChangedListener(func: OnSaveStateChangedListener){
        this._onSaveStateChangedListeners.push(func);
    }

    /** The tab's text model, created the first time the tab is shown. */
    getModel(monaco:MonacoApi):Monaco.editor.ITextModel{
        if (!this._model){
            this._monaco = monaco;
            this._model = monaco.editor.createModel(this._code, languageOfFile(this._tabTitle));
            this._modelListener = this._model.onDidChangeContent(() => this.setSaved(false));
        }
        return this._model;
    }

    hasModel():boolean{
        return this._model !== null;
    }

    getViewState():Monaco.editor.ICodeEditorViewState|null{
        return this._viewState;
    }

    setViewState(viewState:Monaco.editor.ICodeEditorViewState|null){
        this._viewState = viewState;
    }

    /** Frees the model when the tab is closed. */
    dispose(){
        this._modelListener?.dispose();
        this._model?.dispose();
        this._modelListener = null;
        this._model = null;
    }

    getTabId():string{
        return this._tabId;
    }

    getTitle():string{
        return this._tabTitle;
    }

    /** A file's language follows its name: "program.py" is Python, anything else C++ (A18.6). */
    setTitle(title:string){
        this._tabTitle = safeFileName(title);
        if (this._model && this._monaco){
            this._monaco.editor.setModelLanguage(this._model, languageOfFile(this._tabTitle));
        }
    }

    getCode():string{
        return this._model ? this._model.getValue() : this._code;
    }

    /** Replaces the code (the model's too, if the tab has one), e.g. with newly generated code. */
    setCode(code:string){
        this._code = code;
        if (this._model){
            this._model.setValue(code);
        } else {
            this.setSaved(false);
        }
    }

    setSaved(saved:boolean){
        const changed = this._saved !== saved;
        this._saved = saved; // first, so listeners read the new state
        if (changed){
            this._onSaveStateChangedListeners.forEach((listener) => listener(saved));
        }
    }

    getSaved(){
        return this._saved;
    }
}
