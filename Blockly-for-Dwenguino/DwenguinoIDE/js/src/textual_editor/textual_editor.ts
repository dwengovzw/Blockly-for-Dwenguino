import BindMethods from "../utils/bindmethods.js";
import ErrorLog from "./error_log";
import EditorPane from "./editor_pane";
import DwenguinoCodeSamples from "./dwenguino_code_samples";
import type { CodeViewElement } from "./code_view_element";
import { renderCompileErrors } from "../compile_errors/render_compile_errors";

/**
 * The code view (A9.4). Its layout, toolbar and tabs are <dwengo-code-view> from the dashboards bundle;
 * this class puts the editor, the Output and the serial monitor in it and does what its buttons ask.
 */
class TextualEditor {
    _view:CodeViewElement;
    _errorLog:ErrorLog;
    _editorPane:EditorPane;

    /**
     * containerId: id of the <dwengo-code-view> element (index.ejs).
     */
    constructor(containerId:string){
        BindMethods(this);
        this._view = document.getElementById(containerId) as CodeViewElement;

        const editorContainer = document.createElement("div");
        editorContainer.id = "editor_pane_editor";
        editorContainer.slot = "editor";

        const logContainer = document.createElement("div");
        logContainer.id = "textual_editor_log_container";
        logContainer.slot = "output";

        // Dwenguino -> {"usbVendorId":54240}
        const serialMonitor = document.createElement("serial-monitor");
        serialMonitor.setAttribute("serial-port-filters", "[]");
        serialMonitor.slot = "serial";

        this._view.append(editorContainer, logContainer, serialMonitor);

        this._errorLog = new ErrorLog(logContainer);
        this._editorPane = new EditorPane(this._view, editorContainer);

        const samples:Record<string, string> = DwenguinoCodeSamples;
        this._view.examples = Object.keys(samples);
        this._view.addEventListener("example-open", (event) => {
            const name = (event as CustomEvent<{ name: string }>).detail.name;
            if (Object.hasOwn(samples, name)){
                this._editorPane.openTab(samples[name], `${name}.cpp`);
            }
        });
        this._view.addEventListener("copy-code", () => this.copyCodeToClipboard());
    }

    /** Called when the code view becomes visible: loads Monaco the first time. */
    show(){
        return this._editorPane.show();
    }

    closeTabs(){
        this._editorPane.closeTabs();
    }

    /** Brings the Output into view, e.g. to show compile errors. */
    showOutput(){
        this._view.revealPanel?.("output");
    }

    /** A compile of this code starts: the markers of the last compile go (A9.6). */
    startCompile(code:string){
        this._editorPane.startCompile(code);
    }

    /**
     * The compiler found errors: explain them in the Output, where the line of each error in the program is
     * a button to it, and mark them in the editor. `translate` gives the texts under compileErrors.
     */
    showCompileErrors(trace:string, translate:(key:string) => string){
        this._errorLog.setContent(trace, renderCompileErrors(trace, translate, (line, column) => this.goToLine(line, column)));
        this._editorPane.showCompileErrors(trace, translate);
        this.showOutput();
    }

    /** Shows the editor with the cursor on this line of the compiled file. */
    goToLine(line:number, column:number|null = null){
        this._view.revealEditor?.();
        this._editorPane.goToLine(line, column);
    }

    copyCodeToClipboard(){
        let code = this.getEditorPane().getCurrentCode();
        if (!navigator.clipboard){ // only on http: the page is served over https
            console.error("Unable to copy the code: the clipboard is not available");
            return;
        }
        navigator.clipboard.writeText(code).then(() => {
            this._view.showStatus?.(DwengoUI.t("arduinoCodeCopied"));
        }, (err) => {
            console.error("Unable to copy the code: ", err);
        });
    }

    getErrorLog(){
        return this._errorLog;
    }

    getEditorPane(){
        return this._editorPane;
    }
}

export default TextualEditor;
