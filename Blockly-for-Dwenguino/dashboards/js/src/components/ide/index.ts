/**
 * The Lit + Vaadin parts that the IDE (DwenguinoIDE, a separate bundle without Lit) uses.
 * The dashboards bundle is loaded on the IDE page before the IDE bundle, so these are ready
 * when the IDE starts: custom elements, and window.DwengoUI for plain functions. Importing this
 * also sets the page's locale from ?lang= (see localization/ide_page.ts).
 */
import "@vaadin/button";
import "@vaadin/select";
import "@vaadin/text-field";
import "@vaadin/tooltip";
import "./ide_layout";
import "./code_view";
import "./project_bar";
import "./sim_controls";
import "./breadboard_editor";
import { showDialog } from "../util/dialog";
import { askProjectName, chooseProject, resolveSaveConflict, warnOpenElsewhere } from "./project_dialogs";
import { savePicture } from "./picture_dialog";
import { shareProject } from "./share_dialog";
import { showAssignment } from "./assignment_dialog";
import { giveFeedback } from "./feedback_dialog";
import { showVersions } from "./versions_dialog";
import { showChecks } from "./checks_dialog";
import { ideLanguage, DwengoLanguage } from "../../localization/ide_page";

/** window.DwengoUI: dialogs, and the page's language and texts (DwengoUI.t(id)). */
export interface DwengoUI extends DwengoLanguage {
    showDialog: typeof showDialog;
    askProjectName: typeof askProjectName;
    chooseProject: typeof chooseProject;
    resolveSaveConflict: typeof resolveSaveConflict;
    warnOpenElsewhere: typeof warnOpenElsewhere;
    savePicture: typeof savePicture;
    shareProject: typeof shareProject;
    showAssignment: typeof showAssignment;
    giveFeedback: typeof giveFeedback;
    showVersions: typeof showVersions;
    showChecks: typeof showChecks;
}

declare global {
    interface Window {
        DwengoUI: DwengoUI;
    }
}

window.DwengoUI = { showDialog, askProjectName, chooseProject, resolveSaveConflict, warnOpenElsewhere, savePicture, shareProject, showAssignment, giveFeedback, showVersions, showChecks, ...ideLanguage() };
