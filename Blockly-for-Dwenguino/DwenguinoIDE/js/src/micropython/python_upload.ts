/**
 * Joins the upload to a board with MicroPython to the page (A18.4): the session
 * (upload_session.ts) over the browser's serial port (web_serial.ts), shown in the console
 * (<dwengo-python-console>, dashboards/js/src/components/ide/python_console.ts).
 * dwenguino_blockly.js makes one and calls `upload` from the run button.
 */
import { UploadSession } from "./upload_session";
import { openBoardPort, type UsbId } from "./web_serial";

/** The parts of <dwengo-python-console> used here. */
interface ConsoleElement extends HTMLElement {
    open: boolean;
    state: string;
    failure: string | null;
    error: unknown;
    note: unknown;
    progress: number;
    lines: boolean;
    write(text: string): void;
    clear(): void;
}

/** What window.DwengoUI.firmware gives (dashboards/js/src/components/ide/firmware_model.ts). */
interface FirmwareTools {
    canUseSerial(): boolean;
    compareVersions(a: string, b: string): number;
    firmwareUrl(basepath: string, folder: string, file: string): string;
    readFirmware(json: unknown): { version: string } | null;
}

export interface PythonUploadOptions {
    console: ConsoleElement;
    /** The selected board's USB ids and firmware folder (shared/types/boards.ts). */
    board: () => { usb?: readonly UsbId[]; firmware?: string };
    basepath: string;
    firmware: FirmwareTools;
    /** Opens "Python on the board". */
    showHelp: () => void;
    /** Shows this line of the program in the code view. */
    showLine: (line: number) => void;
    /** The program that was sent from the code view stopped with an error on this line. */
    showError: (line: number, message: string) => void;
}

export interface PythonUpload {
    /** Sends the program to the board and starts it. `lines`: its lines can be shown in the code view. */
    upload(code: string, lines: boolean): void;
    /** Lets go of the board and hides the console (another board is chosen). */
    leave(): void;
}

export function createPythonUpload(options: PythonUploadOptions): PythonUpload {
    const view = options.console;
    const editorFirmware = async (): Promise<string> => {
        const folder = options.board().firmware;
        if (!folder) {
            return "";
        }
        try {
            const response = await fetch(options.firmware.firmwareUrl(options.basepath, folder, "firmware.json"), { cache: "no-cache" });
            return (response.ok && options.firmware.readFirmware(await response.json())?.version) || "";
        } catch {
            return "";
        }
    };
    const session = new UploadSession({
        open: () => openBoardPort(navigator.serial, options.board().usb ?? []),
        editorFirmware,
        compareVersions: options.firmware.compareVersions,
    });
    const show = () => {
        view.state = session.state;
        view.failure = session.failure;
        view.error = session.error;
        view.progress = session.progress;
        if (session.state === "failed") {
            view.note = null; // the next upload connects again and looks at the firmware again
        }
        const error = session.error;
        if (session.state === "error" && view.lines && error && error.line !== null) {
            options.showError(error.line, error.message ? `${error.type}: ${error.message}` : error.type);
        }
    };
    session.onChange = show;
    session.onOutput = (text) => view.write(text);
    session.onNote = (note) => { view.note = note; };

    view.addEventListener("console-stop", () => void session.stop());
    view.addEventListener("console-input", (event) => void session.send((event as CustomEvent<{ text: string }>).detail.text));
    view.addEventListener("console-line", (event) => options.showLine((event as CustomEvent<{ line: number }>).detail.line));
    view.addEventListener("console-help", () => options.showHelp());
    view.addEventListener("console-close", () => { view.open = false; });

    return {
        upload(code, lines) {
            view.open = true;
            if (!options.firmware.canUseSerial()) {
                view.state = "no-serial";
                return;
            }
            if (session.busy) {
                return;
            }
            view.clear();
            view.lines = lines;
            void session.upload(code).then(() => {
                // What the board itself said about a program it could not keep.
                if (session.state === "failed" && session.detail) {
                    view.write(session.detail);
                }
            });
        },
        leave() {
            view.open = false;
            void session.disconnect();
        },
    };
}
