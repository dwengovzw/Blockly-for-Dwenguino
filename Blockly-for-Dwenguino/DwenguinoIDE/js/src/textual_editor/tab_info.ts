import BindMethods from "../utils/bindmethods.js"
import type * as Monaco from "monaco-editor/editor";
import type { MonacoApi } from "./monaco_loader";
import { safeFileName } from "../../../../../shared/constants/file_names.js";

export { TabInfo }

type OnSaveStateChangedListener = (saveState: boolean) => void;

class TabInfo{
    _tabId:string;
    _tabTitle:string = ""
    _editorContainerId:string = ""
    _code:string = ""
    _editor:Monaco.editor.IStandaloneCodeEditor|null = null;
    _saved:boolean = false;
    _onSaveStateChangedListeners:OnSaveStateChangedListener[] = [];

    static $_FALLBACKUUID = 0;

    constructor(code = "", title:string|null=null){
        BindMethods(this);
        // Fallback in non secure context. In non secure contexts the randomUUID function does not exist.
        if (crypto.randomUUID){
            this._tabId = crypto.randomUUID();
        }else{
            this._tabId = TabInfo.getFallbackId().toString();
        }
        
        this._tabTitle = title ? safeFileName(title) : DwengoUI.t("defaultTabTitle");
        this._editorContainerId = `editor_${this._tabId}`;
        this._code = code;
    }

    // Fallback in non secure context. 
    static getFallbackId(){
        let currentId = TabInfo.$_FALLBACKUUID;
        TabInfo.$_FALLBACKUUID += 1;
        return currentId;
    }

    addOnSavedStateChangedListener(func: OnSaveStateChangedListener){
        this._onSaveStateChangedListeners.push(func);
    }

    /** Has the tab got its Monaco editor yet? Tabs get one when they are first shown (A9.2). */
    isRendered():boolean{
        return this._editor !== null;
    }

    renderEditor(monaco:MonacoApi){
        if (this._editor){
            return;
        }
        let container:HTMLElement = document.getElementById(this._editorContainerId) as HTMLElement
        this._editor = monaco.editor.create(container, {  // Add editor to element
            value: this._code,
            language: 'cpp',
            roundedSelection: false,
            scrollBeyondLastLine: false,
            readOnly: false,
            theme: 'vs-dark',
            //automaticLayout: true,
        });
        this._editor.getModel()?.onDidChangeContent(() => {
            this.setSaved(false);
        });
    }

    getEditor():Monaco.editor.IStandaloneCodeEditor|null{
        return this._editor;
    }

    getTabId():string{
        return this._tabId;
    }

    setTabId(id:string){
        this._tabId = id;
    }

    getTitle():string{
        return this._tabTitle;
    }

    setTitle(title:string){
        this._tabTitle = safeFileName(title);
    }

    getEditorContainerId():string{
        return this._editorContainerId;
    }

    setEditorContainerId(editorContainerId:string){
        this._editorContainerId = editorContainerId;
    }

    getCode(){
        if (this._editor){
            this._code = this._editor.getValue();
        }
        return this._code; // a tab that was never shown has no editor yet
    }

    setCode(code:string){
        let cleanedCode = code.replace(/(\r\n|\r|\n){2}/g, '$1').replace(/(\r\n|\r|\n){3,}/g, '$1\n').trim();
        this._code = cleanedCode;
        this._editor?.getModel()?.setValue(cleanedCode);
        this.setSaved(false);
    }

    setSaved(saved:boolean){
        if (this._saved != saved){
            this._onSaveStateChangedListeners.forEach((listener) => listener(saved)); // Notify listerners of save state change.
        }
        this._saved = saved;
    }

    getSaved(){
        return this._saved;
    }
}
