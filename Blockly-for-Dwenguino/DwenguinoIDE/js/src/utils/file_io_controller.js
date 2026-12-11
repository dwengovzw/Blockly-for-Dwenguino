class FileIOController {
    constructor() {

    }
    /**
     * Downloads a file with the name "filename" and contents "text" to the user his/her computer.
     * @param {string} filename - the name under which the file should be saved 
     * @param {string} text - the contents of the file 
     */
    static download(filename, text) {
        let element = document.createElement('a');
        element.setAttribute('href', 'data:text/plain;charset=utf-8,' + encodeURIComponent(text));
        element.setAttribute('download', filename);

        element.style.display = 'none';
        document.body.appendChild(element);

        element.click();

        document.body.removeChild(element);
    }

    /**
     * Displays a dialog to open a text file: chosen with a button or dropped on the dialog.
     * @returns a promise for {filename, content}; rejected when the dialog is closed without a file
     */
    static uploadTextFile() {
        const t = (key) => DwenguinoBlocklyLanguageSettings.translateFrom('dropzone', [key]);
        if (!(window.File && window.FileReader)) {
            return Promise.reject("File IO libraries not supported");
        }
        let chosen = null;

        const body = document.createElement("div");
        body.className = "file-drop";
        const input = document.createElement("input");
        input.type = "file";
        input.id = "fileInput";
        input.accept = ".xml,.cpp,.ino,.h,.txt,text/*";
        input.className = "file-drop__input";
        const zone = document.createElement("label");
        zone.htmlFor = input.id;
        zone.className = "file-drop__zone";
        zone.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">upload_file</span>';
        const choose = document.createElement("span");
        choose.className = "file-drop__choose";
        choose.textContent = t("dictChooseFile");
        const hint = document.createElement("span");
        hint.textContent = t("dictDefaultMessage");
        zone.append(choose, hint);
        const status = document.createElement("p");
        status.className = "file-drop__status";
        status.setAttribute("role", "status");
        body.append(input, zone, status);

        const dialog = window.DwengoUI.showDialog({
            id: "dropzoneModal",
            title: t("dictSelectFile"),
            body,
            width: "28rem",
            buttons: [{ label: "OK", value: "ok", theme: "primary" }],
        });

        const processFile = (file) => {
            if (!file) {
                return;
            }
            if (file.type.match(/text.*/) || /\.(cpp|ino|h|xml|txt)$/i.test(file.name)) {
                const reader = new FileReader();
                reader.onload = () => {
                    chosen = { filename: file.name, content: reader.result };
                    status.textContent = file.name;
                    status.classList.remove("file-drop__status--error");
                };
                reader.readAsText(file);
            } else {
                chosen = null;
                status.textContent = t("dictFileNotSupported");
                status.classList.add("file-drop__status--error");
            }
        };
        input.addEventListener("change", () => processFile(input.files[0]));
        const hover = (e) => {
            e.preventDefault();
            e.stopPropagation();
            zone.classList.toggle("file-drop__zone--hover", e.type === "dragover");
        };
        zone.addEventListener("dragover", hover);
        zone.addEventListener("dragleave", hover);
        zone.addEventListener("drop", (e) => {
            hover(e);
            processFile(e.dataTransfer.files[0]);
        });

        return dialog.closed.then((value) => {
            if (value === "ok" && chosen) {
                return chosen;
            }
            throw "Dialog closed without result";
        });
    }
}

export default FileIOController;