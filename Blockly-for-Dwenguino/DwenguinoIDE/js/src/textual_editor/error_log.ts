import BindMethods from "../utils/bindmethods.js"

/**
 * The Output of the code view: what the compiler said, with the errors explained above it. Its styles are
 * in DwenguinoIDE/css/ide.css (.textual-output).
 */
class ErrorLog{
    _container:HTMLElement;

    constructor(container:HTMLElement){
        BindMethods(this);
        this._container = container;
        this._container.classList.add("textual-output");
        this._container.tabIndex = 0; // scrollable with the keyboard
        this.clearContent();
    }

    /**
     * @brief Set the text of the Output
     * @param {string} logText Text to be written inside the Output
     * @param explanation The errors in logText explained (see compile_errors), shown above it
     */
    setContent(logText:string, explanation:HTMLElement|null = null){
        this._container.replaceChildren();
        // Explained errors first; the compiler output stays below them.
        if (explanation){
            this._container.append(explanation);
        }
        const output = document.createElement("div");
        output.className = "textual-output__log";
        logText.split(/\r?\n/).forEach(lineText => {
            const line = document.createElement("div");
            const kind = this.getKindOfLine(lineText);
            if (kind){
                line.className = `textual-output__${kind}`;
            }
            line.textContent = lineText;
            output.append(line);
        });
        this._container.append(output);
    }

    getKindOfLine(lineText:string):"error"|"warning"|null{
        const text = lineText.toLowerCase();
        if (text.includes("error")){
            return "error";
        }
        return text.includes("warning") ? "warning" : null;
    }

    /**
     * @brief Clears the content of the Output
     */
    clearContent(){
        const empty = document.createElement("p");
        empty.className = "textual-output__empty";
        empty.textContent = DwengoUI.t("outputEmpty");
        this._container.replaceChildren(empty);
    }
}

export default ErrorLog;
