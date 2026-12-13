/**
 * The dialogs of the project menu (REFACTORING_PLAN.md A11.2). The IDE reaches them through
 * window.DwengoUI (see ./index.ts).
 */
import "@vaadin/text-field";
import type { TextField } from "@vaadin/text-field";
import { html, nothing } from "lit";
import { msg, str } from "@lit/localize";
import { showDialog } from "../util/dialog";
import { getLocale } from "../../localization/localization";

/** The longest name the server takes (renameProgramBody in backend/validation/schemas.ts). */
const MAX_NAME_LENGTH = 200;

export interface ProjectNameOptions {
    /** "save": a draft becomes a project in the account. "copy": a copy of the open project. */
    kind: "save" | "copy" | "rename";
    /** The project's name now; "" when it has none. */
    name: string;
}

/**
 * Asks for a project's name. Resolves to the name, or null when the user cancelled (or left the
 * name empty while renaming).
 */
export async function askProjectName(options: ProjectNameOptions): Promise<string | null> {
    const untitled = msg("Untitled project");
    const texts = {
        save: { title: msg("Save in your account"), confirm: msg("Save"), value: options.name },
        copy: { title: msg("Save a copy in your account"), confirm: msg("Save a copy"), value: msg(str`Copy of ${options.name || untitled}`) },
        rename: { title: msg("Rename project"), confirm: msg("Rename"), value: options.name },
    }[options.kind];
    const field = document.createElement("vaadin-text-field") as TextField;
    field.id = "project-name";
    field.label = msg("Project name");
    field.placeholder = untitled;
    field.value = texts.value.slice(0, MAX_NAME_LENGTH);
    field.maxlength = MAX_NAME_LENGTH;
    field.style.width = "100%";
    const dialog = showDialog({
        id: "project-name-dialog",
        title: texts.title,
        body: field,
        width: "28rem",
        buttons: [
            { label: msg("Cancel"), value: "cancel", theme: "tertiary" },
            { label: texts.confirm, value: "confirm", theme: "primary" },
        ],
    });
    field.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
            dialog.close("confirm");
        }
    });
    setTimeout(() => {
        field.focus();
        (field.inputElement as HTMLInputElement | undefined)?.select();
    }, 100);
    if ((await dialog.closed) !== "confirm") {
        return null;
    }
    const name = field.value.trim();
    if (options.kind === "rename") {
        return name || null;
    }
    return name || untitled;
}

interface SavedProjectInfo {
    uuid: string;
    name: string;
    savedAt: string;
}

/**
 * Shows the user's saved projects. Resolves to the uuid of the chosen one, or null.
 * @param currentUuid the project that is open in this window, shown as such
 */
export async function chooseSavedProject(currentUuid = ""): Promise<string | null> {
    let projects: SavedProjectInfo[] | null = null;
    try {
        const response = await fetch(`${globalSettings.hostname}/savedstates/all`);
        if (response.status === 200) {
            projects = ((await response.json()) as SavedProjectInfo[]).sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt));
        }
    } catch {
        projects = null;
    }
    const when = (savedAt: string) =>
        new Date(Date.parse(savedAt)).toLocaleDateString(getLocale(), { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "numeric" });
    const manageUrl = `${globalSettings.hostname}/dashboard/savedstates?lang=${getLocale()}`;
    const dialog = showDialog({
        id: "open-project-dialog",
        title: msg("Open project"),
        width: "36rem",
        buttons: [{ label: msg("Cancel"), value: "cancel", theme: "tertiary" }],
        body: html`
            <style>
                .project-list { display: flex; flex-direction: column; margin: 0; padding: 0; list-style: none; max-height: 55vh; overflow-y: auto; }
                .project-list button { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; width: 100%;
                    min-height: var(--dwengo-touch-target, 44px); padding: 0 var(--dwengo-space-m, 12px); border: none;
                    border-radius: var(--dwengo-radius-m, 8px); background: none; color: inherit; font: inherit; text-align: start; cursor: pointer; }
                .project-list button:hover, .project-list button:focus-visible { background: var(--dwengo-green-light, #eef6e6); outline: none; }
                .project-list button:focus-visible { box-shadow: inset 0 0 0 2px var(--dwengo-primary, #4e7d24); }
                .project-list button[disabled] { cursor: default; color: var(--dwengo-text-secondary, #56614b); background: none; }
                .project-list .project-name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
                .project-list .project-date { flex: 0 0 auto; color: var(--dwengo-text-secondary, #56614b); font-size: var(--dwengo-font-size-s, 0.875rem); }
                .project-manage { margin: var(--dwengo-space-m, 12px) 0 0; font-size: var(--dwengo-font-size-s, 0.875rem); }
                .project-manage a { color: var(--dwengo-primary, #4e7d24); }
            </style>
            ${projects === null
                ? html`<p role="alert">${msg("Your projects could not be loaded. Check your internet connection and whether you are still logged in.")}</p>`
                : projects.length === 0
                  ? html`<p>${msg("You have no saved projects yet.")}</p>`
                  : html`<ul class="project-list">
                        ${projects.map(
                            (project) => html`<li>
                                <button data-uuid=${project.uuid} ?disabled=${project.uuid === currentUuid} @click=${() => dialog.close(project.uuid)}>
                                    <span class="project-name">${project.name}${project.uuid === currentUuid ? html` ${msg("(open now)")}` : nothing}</span>
                                    <span class="project-date">${when(project.savedAt)}</span>
                                </button>
                            </li>`
                        )}
                    </ul>`}
            ${projects?.length
                ? html`<p class="project-manage"><a href=${manageUrl} target="_blank" rel="noopener">${msg("Rename or delete projects in your dashboard")}</a></p>`
                : nothing}
        `,
    });
    const value = await dialog.closed;
    return value && value !== "cancel" ? value : null;
}

export interface NewProjectOptions {
    /**
     * True when this window shows the draft that the browser keeps. False when the window shows a
     * project from an account and the browser still keeps a draft from before.
     */
    draftIsThisWindow: boolean;
    /** The name of the draft; "" when it has none. */
    draftName: string;
}

/**
 * The browser keeps one project that is in no account, and a new project takes its place. Asks
 * what to do: "new" (start a new project, the kept one is removed), "draft" (go on with the kept
 * one) or null (cancel).
 */
export async function confirmNewProject(options: NewProjectOptions): Promise<"new" | "draft" | null> {
    const name = options.draftName || msg("Untitled project");
    const dialog = showDialog({
        id: "new-project-dialog",
        title: msg("New project"),
        width: "32rem",
        body: options.draftIsThisWindow
            ? html`<p>${msg(str`“${name}” is only kept in this browser. A new project takes its place: download it or save it in your account first if you want to keep it.`)}</p>`
            : html`<p>${msg(str`This browser still keeps a project that is not saved in an account: “${name}”. A new project takes its place.`)}</p>`,
        buttons: [
            { label: msg("Cancel"), value: "cancel", theme: "tertiary" },
            ...(options.draftIsThisWindow ? [] : [{ label: msg("Open that project"), value: "draft" }]),
            { label: msg("Start a new project"), value: "new", theme: "primary error" },
        ],
    });
    const value = await dialog.closed;
    return value === "new" || value === "draft" ? value : null;
}
