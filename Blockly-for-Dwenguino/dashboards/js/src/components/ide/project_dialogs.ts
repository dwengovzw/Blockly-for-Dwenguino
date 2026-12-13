/**
 * The dialogs of the project menu (REFACTORING_PLAN.md A11.2 to A11.4). The IDE reaches them through
 * window.DwengoUI (see ./index.ts).
 */
import "@vaadin/text-field";
import type { TextField } from "@vaadin/text-field";
import { msg, str } from "@lit/localize";
import { html, nothing, render } from "lit";
import { confirmDialog, showDialog } from "../util/dialog";
import { getLocale } from "../../localization/localization";

/** The longest name the server takes (renameProgramBody in backend/validation/schemas.ts). */
const MAX_NAME_LENGTH = 200;

export interface ProjectNameOptions {
    /**
     * "save": a draft becomes a project in the account. "offer": the same, proposed to a user who
     * logged in with a draft from before. "copy": a copy of the open project.
     */
    kind: "save" | "offer" | "copy" | "rename";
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
        offer: { title: msg("Save in your account?"), confirm: msg("Save"), value: options.name },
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
    const body = document.createElement("div");
    if (options.kind === "offer") {
        const intro = document.createElement("p");
        intro.style.marginTop = "0";
        intro.textContent = msg("This project was made before you logged in and is only kept in this browser. Save it in your account to keep it and to open it on another computer.");
        body.append(intro);
    }
    body.append(field);
    const dialog = showDialog({
        id: "project-name-dialog",
        title: texts.title,
        body,
        width: "28rem",
        buttons: [
            { label: options.kind === "offer" ? msg("Not now") : msg("Cancel"), value: "cancel", theme: "tertiary" },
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

/** A project that is only kept in this browser (DwenguinoIDE project/draft_store.ts). */
export interface DraftInfo {
    id: string;
    /** "" when it has none. */
    name: string;
    /** Time of the last change, in milliseconds. */
    updatedAt: number;
}

export interface ChooseProjectOptions {
    /** The browser's projects that this window can open: not its own, not those open in another window. */
    drafts: DraftInfo[];
    loggedIn: boolean;
    /** The account project that is open in this window, shown as such. */
    currentUuid?: string;
    /**
     * True at the start of a new window: the dialog proposes to go on with one of the browser's
     * projects, and closing it starts a new one.
     */
    offer?: boolean;
    /** Removes a draft from the browser, after the user confirmed. */
    deleteDraft(id: string): void;
}

/** A draft of this browser, a project of the account, or nothing. */
export type ProjectChoice = { draft: string } | { uuid: string } | null;

async function savedProjects(): Promise<SavedProjectInfo[] | null> {
    try {
        const response = await fetch(`${globalSettings.hostname}/savedstates/all`);
        if (response.status === 200) {
            return ((await response.json()) as SavedProjectInfo[]).sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt));
        }
    } catch {
        // No connection: the caller says so.
    }
    return null;
}

/**
 * Shows the projects that this window can open: those that are only kept in this browser and,
 * for a logged-in user, those in the account.
 */
export async function chooseProject(options: ChooseProjectOptions): Promise<ProjectChoice> {
    const untitled = msg("Untitled project");
    let drafts = [...options.drafts];
    const showAccount = options.loggedIn && !options.offer;
    const projects = showAccount ? await savedProjects() : [];
    const when = (time: number) =>
        new Date(time).toLocaleDateString(getLocale(), { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "numeric" });
    const manageUrl = `${globalSettings.hostname}/dashboard/savedstates?lang=${getLocale()}`;
    const body = document.createElement("div");
    const dialog = showDialog({
        id: "open-project-dialog",
        title: options.offer ? msg("Go on with a project?") : msg("Open project"),
        width: "36rem",
        buttons: options.offer
            ? [{ label: msg("Start a new project"), value: "cancel", theme: "primary" }]
            : [{ label: msg("Cancel"), value: "cancel", theme: "tertiary" }],
        body,
    });
    const deleteDraft = async (draft: DraftInfo) => {
        const name = draft.name || untitled;
        const confirmed = await confirmDialog({
            title: msg("Delete project"),
            body: msg(str`“${name}” is only kept in this browser. Once deleted, it cannot be brought back.`),
            confirmLabel: msg("Delete"),
            danger: true,
        });
        if (!confirmed) {
            return;
        }
        options.deleteDraft(draft.id);
        drafts = drafts.filter((other) => other.id !== draft.id);
        if (options.offer && drafts.length === 0) {
            dialog.close("cancel");
        } else {
            show();
        }
    };
    const draftList = () => html`<ul class="project-list">
        ${drafts.map(
            (draft) => html`<li>
                <button class="project-open" data-draft=${draft.id} @click=${() => dialog.close(`draft:${draft.id}`)}>
                    <span class="project-name">${draft.name || untitled}</span>
                    <span class="project-date">${when(draft.updatedAt)}</span>
                </button>
                <button class="project-delete" data-delete=${draft.id} title=${msg(str`Delete “${draft.name || untitled}”`)}
                    aria-label=${msg(str`Delete “${draft.name || untitled}”`)} @click=${() => deleteDraft(draft)}>
                    <span aria-hidden="true" class="material-symbols-outlined">delete</span>
                </button>
            </li>`
        )}
    </ul>`;
    const keptNote = html`<p class="project-note">${msg("A project that is only kept in this browser is removed 30 days after its last change.")}</p>`;
    const show = () =>
        render(
            html`
                <style>
                    .project-lists { max-height: 60vh; overflow-y: auto; }
                    .project-lists h3 { margin: var(--dwengo-space-m, 12px) 0 var(--dwengo-space-xs, 4px); font-size: var(--dwengo-font-size-m, 1rem); }
                    .project-lists h3:first-child, .project-lists p:first-child { margin-top: 0; }
                    .project-list { display: flex; flex-direction: column; margin: 0; padding: 0; list-style: none; }
                    .project-list li { display: flex; align-items: center; gap: var(--dwengo-space-xs, 4px); }
                    .project-list button { min-height: var(--dwengo-touch-target, 44px); border: none; border-radius: var(--dwengo-radius-m, 8px);
                        background: none; color: inherit; font: inherit; cursor: pointer; }
                    .project-list .project-open { display: flex; flex: 1 1 auto; align-items: center; justify-content: space-between; gap: 1rem;
                        min-width: 0; padding: 0 var(--dwengo-space-m, 12px); text-align: start; }
                    .project-list .project-delete { display: flex; flex: 0 0 auto; align-items: center; justify-content: center;
                        width: var(--dwengo-touch-target, 44px); padding: 0; color: var(--dwengo-text-secondary, #56614b); }
                    .project-list button:hover, .project-list button:focus-visible { background: var(--dwengo-green-light, #eef6e6); outline: none; }
                    .project-list button:focus-visible { box-shadow: inset 0 0 0 2px var(--dwengo-primary, #4e7d24); }
                    .project-list button[disabled] { cursor: default; color: var(--dwengo-text-secondary, #56614b); background: none; }
                    .project-list .project-name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
                    .project-list .project-date { flex: 0 0 auto; color: var(--dwengo-text-secondary, #56614b); font-size: var(--dwengo-font-size-s, 0.875rem); }
                    .project-note, .project-manage { margin: var(--dwengo-space-xs, 4px) 0 0; color: var(--dwengo-text-secondary, #56614b);
                        font-size: var(--dwengo-font-size-s, 0.875rem); }
                    .project-manage a { color: var(--dwengo-primary, #4e7d24); }
                </style>
                <div class="project-lists">
                    ${options.offer
                        ? html`<p>${msg("This browser keeps projects that are not saved in an account. Open one to go on with it, or start a new project.")}</p>
                              ${draftList()} ${keptNote}`
                        : html`
                              ${showAccount || drafts.length > 0 ? html`<h3>${msg("In this browser")}</h3>` : nothing}
                              ${drafts.length > 0
                                  ? html`${draftList()} ${keptNote}`
                                  : html`<p>${msg("This browser keeps no other projects.")}</p>`}
                              ${showAccount
                                  ? html`<h3>${msg("In your account")}</h3>
                                        ${projects === null
                                            ? html`<p role="alert">${msg("Your projects could not be loaded. Check your internet connection and whether you are still logged in.")}</p>`
                                            : projects.length === 0
                                              ? html`<p>${msg("You have no saved projects yet.")}</p>`
                                              : html`<ul class="project-list">
                                                        ${projects.map(
                                                            (project) => html`<li>
                                                                <button class="project-open" data-uuid=${project.uuid} ?disabled=${project.uuid === options.currentUuid}
                                                                    @click=${() => dialog.close(`uuid:${project.uuid}`)}>
                                                                    <span class="project-name">${project.name}${project.uuid === options.currentUuid ? html` ${msg("(open now)")}` : nothing}</span>
                                                                    <span class="project-date">${when(Date.parse(project.savedAt))}</span>
                                                                </button>
                                                            </li>`
                                                        )}
                                                    </ul>
                                                    <p class="project-manage"><a href=${manageUrl} target="_blank" rel="noopener">${msg("Rename or delete projects in your dashboard")}</a></p>`}`
                                  : html`<p class="project-note">${msg("Log in to save projects in your account and open them again.")}</p>`}
                          `}
                </div>
            `,
            body
        );
    show();
    const value = (await dialog.closed) ?? "";
    if (value.startsWith("draft:")) {
        return { draft: value.slice("draft:".length) };
    }
    if (value.startsWith("uuid:")) {
        return { uuid: value.slice("uuid:".length) };
    }
    return null;
}

export interface SaveConflictOptions {
    /** The project's name; "" when it has none. */
    name: string;
    /** When the other version was saved, as the server gives it; "" when unknown. */
    savedAt: string;
}

/**
 * "copy": keep both, this window's version as a new project. "theirs": load the version the
 * account has. "mine": this window's version replaces it. null: decide later.
 */
export type SaveConflictChoice = "copy" | "theirs" | "mine" | null;

/**
 * The project was saved from another window or device after this window opened it (A11.4): the
 * two versions differ, and the user chooses which to keep.
 */
export async function resolveSaveConflict(options: SaveConflictOptions): Promise<SaveConflictChoice> {
    const name = options.name || msg("Untitled project");
    const time = Date.parse(options.savedAt);
    const when = Number.isNaN(time)
        ? ""
        : new Date(time).toLocaleString(getLocale(), { day: "numeric", month: "long", hour: "numeric", minute: "numeric" });
    const choices: { value: Exclude<SaveConflictChoice, null>; icon: string; title: string; text: string }[] = [
        { value: "copy", icon: "file_copy", title: msg("Keep both"), text: msg("Save this window's version as a copy. The other version stays as it is.") },
        { value: "theirs", icon: "download", title: msg("Use the other version"), text: msg("Load it in this window. What you changed in this window is lost.") },
        { value: "mine", icon: "upload", title: msg("Use this window's version"), text: msg("Save it over the other version. What was changed in the other window is lost.") },
    ];
    const dialog = showDialog({
        id: "save-conflict-dialog",
        title: msg("Changed in another window"),
        width: "34rem",
        buttons: [{ label: msg("Decide later"), value: "later", theme: "tertiary" }],
        body: html`
            <style>
                .conflict-intro { margin: 0 0 var(--dwengo-space-m, 12px); }
                .conflict-choices { display: flex; flex-direction: column; gap: var(--dwengo-space-s, 8px); }
                .conflict-choices button { display: flex; align-items: center; gap: var(--dwengo-space-m, 12px); width: 100%;
                    padding: var(--dwengo-space-s, 8px) var(--dwengo-space-m, 12px); border: 1px solid var(--dwengo-border, #cfd6c6);
                    border-radius: var(--dwengo-radius-m, 8px); background: none; color: inherit; font: inherit; text-align: start; cursor: pointer; }
                .conflict-choices button:hover, .conflict-choices button:focus-visible { background: var(--dwengo-green-light, #eef6e6);
                    border-color: var(--dwengo-primary, #4e7d24); outline: none; }
                .conflict-choices strong { display: block; }
                .conflict-choices .conflict-text { color: var(--dwengo-text-secondary, #56614b); font-size: var(--dwengo-font-size-s, 0.875rem); }
            </style>
            <p class="conflict-intro">
                ${when
                    ? msg(str`“${name}” was saved from another window or another device (${when}), after you opened it here. This window does not have those changes, so nothing is saved from this window until you choose.`)
                    : msg(str`“${name}” was saved from another window or another device, after you opened it here. This window does not have those changes, so nothing is saved from this window until you choose.`)}
            </p>
            <div class="conflict-choices">
                ${choices.map(
                    (choice) => html`<button data-choice=${choice.value} @click=${() => dialog.close(choice.value)}>
                        <span aria-hidden="true" class="material-symbols-outlined">${choice.icon}</span>
                        <span><strong>${choice.title}</strong><span class="conflict-text">${choice.text}</span></span>
                    </button>`
                )}
            </div>
        `,
    });
    const value = await dialog.closed;
    return value === "copy" || value === "theirs" || value === "mine" ? value : null;
}

/** Tells the user that the project is already open in another window of this browser (A11.4). */
export function warnOpenElsewhere(name: string): void {
    const shown = name || msg("Untitled project");
    showDialog({
        id: "open-elsewhere-dialog",
        title: msg("Already open in another window"),
        width: "30rem",
        body: msg(str`“${shown}” is also open in another window of this browser. Work in one of the two: a change in one window does not show in the other.`),
    });
}
