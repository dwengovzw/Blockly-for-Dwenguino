/**
 * The Lit + Vaadin parts that the IDE (DwenguinoIDE, a separate bundle without Lit) uses.
 * The dashboards bundle is loaded on the IDE page before the IDE bundle, so these are ready
 * when the IDE starts: custom elements, and window.DwengoUI for plain functions.
 */
import "@vaadin/button";
import "@vaadin/select";
import "@vaadin/text-field";
import "@vaadin/tooltip";
import "./ide_layout";
import { showDialog } from "../util/dialog";

export interface DwengoUI {
    showDialog: typeof showDialog;
}

declare global {
    interface Window {
        DwengoUI: DwengoUI;
    }
}

window.DwengoUI = { showDialog };
