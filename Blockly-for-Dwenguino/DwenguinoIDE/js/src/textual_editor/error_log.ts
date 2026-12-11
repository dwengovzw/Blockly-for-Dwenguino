import BindMethods from "../utils/bindmethods.js"
import LayoutConfig from "./layout_config";

class ErrorLog{
    containerId:string = "";
    $_container:JQuery<HTMLElement>;
    $_headerContainer:JQuery<HTMLElement>;
    $_logOutputContainer:JQuery<HTMLElement>;
    
    constructor(containerId:string){
        BindMethods(this);
        this.containerId = containerId;
        this.$_container = $("#" + this.containerId);

        this.$_headerContainer = $("<div>");
        this.$_headerContainer.html("Output");

        this.$_logOutputContainer = $("<div>");
        
        this.$_container.append(this.$_headerContainer);
        this.$_container.append(this.$_logOutputContainer);
        
        this.initStyle();
    }

    /**
     * @brief Set the style of the error pane
     */
    initStyle(){
        this.$_container.css({"background-color": LayoutConfig.backgroundColor, "color": LayoutConfig.foregroundColor});
        this.$_container.css({"position": "relative", "border-left": `solid 1px ${LayoutConfig.foregroundColor}`});
        this.$_logOutputContainer.attr("class", "no_scrollbars");
        this.$_logOutputContainer.css({"position": "absolute", "bottom": "0", "top": LayoutConfig.paneHeaderHeight, "left": "0px", "right": "0px", "padding": "5px 20px", "overflow": "scroll", "scrollbar-color": LayoutConfig.foregroundColor, "scrollbar-width": "thin"});
        this.$_headerContainer.css({"height": LayoutConfig.paneHeaderHeight, "padding-left": "10px", "padding-top": "5px", "font-weight": "bold", "border-bottom": `solid ${LayoutConfig.borderColor} 1px`, "border-top": `solid ${LayoutConfig.borderColor} 1px`});
    }

    /**
     * @brief Set the text of the editor view
     * @param {string} logText Text to be written inside the error log view
     * @param explanation The errors in logText explained (see compile_errors), shown above it
     */
    setContent(logText:string, explanation:HTMLElement|null = null){
        this.$_logOutputContainer.empty();
        // Explained errors first; the compiler output stays below them.
        if (explanation){
            this.$_logOutputContainer.append(explanation);
        }
        logText.split(/\r?\n/).forEach(lineText => {
            let lineElem = $("<div>");
            lineElem.css({"color": this.getColorForLine(lineText)})
            lineElem.text(lineText);
            this.$_logOutputContainer.append(lineElem);
        })
        //this.$_logOutputContainer.html(logText.replace(/\n/g, "<br />"));
    }

    getColorForLine(lineText:string){
        let colorMap:any = {
            "error": "red",
            "waring": "yellow"
        }
        for (const key of Object.keys(colorMap)){
            if (lineText.toLowerCase().includes(key)){
                return colorMap[key];
            }
        }
        return "#8bab42"
    }

    /**
     * @brief Clears the content of the error log
     */
    clearContent(){
        this.$_logOutputContainer.text("");
    }
}

export default ErrorLog;