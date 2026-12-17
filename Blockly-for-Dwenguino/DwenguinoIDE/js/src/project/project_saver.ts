/**
 * Where the project of this editor window is kept, and when it is saved (REFACTORING_PLAN.md A11).
 *
 * One window holds one project. It is kept in one of three places:
 * - "account": a saved project of the logged-in user. Every change is saved by itself.
 * - "browser": a draft in this browser (see draft_store.ts), for a project that is in no account (yet).
 * - "none": a project of someone else. Nothing is saved; the user can save a copy.
 *
 * The class knows nothing of the page: the IDE gives it the project's content and gets told when
 * the status changes.
 */

export type SaveTarget = "account" | "browser" | "none";

/** What the header tells the user. */
export type SaveStatus = "saved" | "saving" | "failed" | "conflict" | "draft" | "notYours";

/** Why the last save in the account failed: an id of a text in ide_messages.ts; "" when it worked. */
export type SaveFailure = "" | "saveFailedOffline" | "saveFailedLoggedOut" | "saveFailedRejected";

/**
 * How a save ended. "unchanged": the account already has this content. "redirected": saved as a new
 * project, the page goes to its address. "declined": the project is gone from the account and the
 * user chose not to save it again. "conflict": the account has a save from another window or device
 * that this window's content is not based on; nothing was saved, the user has to choose (A11.4).
 * "skipped": there was nothing to save or nowhere to save it.
 */
export type SaveResult = "saved" | "unchanged" | "redirected" | "failed" | "declined" | "conflict" | "draft" | "skipped";

/** The save from somewhere else that stands in the way of this window's. */
export interface SaveConflict {
    /** When the account's version was saved, as the server gives it; "" when unknown. */
    savedAt: string;
}

/** What a save holds of a project (see shared/types/saved_state.types.ts). */
export interface ProjectContent {
    blocklyXml: string;
    view: string;
    scenario: string;
    board: string;
    socialRobotXml: string;
    cppCode: { filename: string; cppCode: string }[];
    /** What the user set in each scenario, per scenario name (A11.5). */
    scenarioSettings?: ScenarioSettings;
    /** What the user built in each scenario, per scenario name (A12.4). */
    scenarioDocuments?: ScenarioDocuments;
    /** What is fixed in the project (a copy of a starter project, A15.6); null: nothing. */
    fixed?: FixedParts | null;
    /** The automatic checks of the project (A15.16); null: none. */
    checks?: ProjectChecks | null;
}

import type { DraftStore, StoredDraft } from "./draft_store";
import type { ScenarioSettings } from "../../../../../shared/types/saved_state.types";
import type { ScenarioDocuments } from "../../../../../shared/types/scenario_document.ts";
import type { FixedParts } from "../../../../../shared/types/fixed_parts.ts";
import type { ProjectChecks } from "../../../../../shared/types/project_checks";
import { newId } from "./new_id";

export interface ProjectSaverOptions {
    /** The server's address, without a slash at the end. */
    hostname: string;
    loggedIn: boolean;
    /** The uuid of the saved project this page opened; "" for a draft. */
    uuid: string;
    /** False when the opened project belongs to someone else. */
    ownProject: boolean;
    /** The opened project's name; "" when it has none. */
    name: string;
    /**
     * The revision of the opened project (A11.4): the server only saves a change that is based on
     * the revision the account has. Leave out to save without that check.
     */
    revision?: string;
    /** The page's language: the server opens a new project in it. */
    language: string;
    /** The project as it is now; null while the page is still opening it. */
    getContent: () => ProjectContent | null;
    /** The drafts of this browser; leave out on a page that keeps nothing (a read-only page). */
    drafts?: DraftStore;
    fetch?: typeof fetch;
    /** The project is gone from the account: asks whether to save it again. */
    confirmResave: () => boolean;
    /** Goes to the address of a project that was saved as a new one. */
    redirect: (url: string) => void;
    /** The status, the failure or the name changed. */
    onChange?: () => void;
    /** A save in the account holds everything: nothing is unsaved any more. */
    onSaved?: () => void;
    /** Another window or device saved the project in the meantime: the user has to choose. */
    onConflict?: () => void;
    /** Names a save; default a random id. */
    newId?: () => string;
}

/** Browsers let a request of up to 64 kB finish after its tab is closed. */
const KEEPALIVE_LIMIT = 60000;
/** A project that was saved in an account without a name has this name. */
const NO_NAME = "no name";

export class ProjectSaver {
    name: string;
    failure: SaveFailure = "";
    /** Set while the account has a save from somewhere else that the user has not chosen about. */
    conflict: SaveConflict | null = null;

    private readonly options: ProjectSaverOptions;
    private loading = true;
    private dirty = false;
    /** Counts the changes, so a save that was under way during a change does not count as saving it. */
    private changeCount = 0;
    /** The content the account has, to tell a real change from a report of one. */
    private savedSnapshot = "";
    private inFlight: Promise<SaveResult> | null = null;
    /** The user chose not to save a project again that is gone: the autosave does not ask again. */
    private resaveDeclined = false;
    /** The revision of the account's version that this window's content is based on. */
    private revision: string | undefined;
    /** The names of saves whose answer never came: the account may or may not have them. */
    private readonly unanswered = new Set<string>();

    constructor(options: ProjectSaverOptions) {
        this.options = options;
        this.name = options.name === NO_NAME ? "" : options.name;
        this.revision = options.revision;
    }

    get target(): SaveTarget {
        if (this.options.loggedIn && this.options.uuid !== "") {
            return this.options.ownProject ? "account" : "none";
        }
        return "browser";
    }

    get status(): SaveStatus {
        if (this.target === "none") return "notYours";
        if (this.target === "browser") return "draft";
        if (this.conflict) return "conflict";
        if (!this.dirty) return "saved";
        return this.failure ? "failed" : "saving";
    }

    get loggedIn(): boolean {
        return this.options.loggedIn;
    }

    get hasUnsavedChanges(): boolean {
        return this.dirty;
    }

    get isLoading(): boolean {
        return this.loading;
    }

    /** The page has opened its project: from here on a change is the user's. */
    finishLoading(): void {
        this.loading = false;
        this.savedSnapshot = this.snapshot(this.options.getContent());
    }

    /** Called on every change of the project. Opening a project is not a change. */
    markChanged(): void {
        // A page that keeps nothing (a read-only page) has no changes to save or to ask about.
        if (this.loading || (this.target === "browser" && !this.options.drafts)) return;
        this.changeCount++;
        if (!this.dirty) {
            this.dirty = true;
            this.changed();
        }
    }

    /** This window's draft in the browser; null when there is none. */
    readDraft(): StoredDraft | null {
        return this.options.drafts?.current() ?? null;
    }

    /** Saves the changes, if there are any and the project has a place for them. */
    async autosave(): Promise<SaveResult> {
        if (this.loading || this.inFlight || !this.dirty || this.target === "none") return "skipped";
        if (this.target === "browser") return this.writeDraft();
        if (this.conflict) return "conflict"; // not before the user has chosen
        if (this.resaveDeclined) return "declined";
        const content = this.options.getContent();
        if (!content) return "skipped";
        if (this.snapshot(content) === this.savedSnapshot) {
            // Something reported a change, but the project is what the account already has.
            this.failure = "";
            this.dirty = false;
            this.changed();
            return "unchanged";
        }
        return this.send(content, this.options.uuid, true);
    }

    /** A save the user asked for, of the project where it is: asks again about a project that is gone. */
    async save(): Promise<SaveResult> {
        if (this.loading || this.target === "none") return "skipped";
        if (this.target === "browser") return this.writeDraft();
        if (this.conflict) return "conflict";
        const content = this.options.getContent();
        if (!content) return "skipped";
        if (!this.dirty && this.snapshot(content) === this.savedSnapshot) return "unchanged";
        return this.send(content, this.options.uuid, false);
    }

    /**
     * The user's choice in a conflict: this window's version replaces the one the account got from
     * somewhere else.
     */
    async overwrite(): Promise<SaveResult> {
        const content = this.options.getContent();
        if (this.loading || this.target !== "account" || !content) return "skipped";
        return this.send(content, this.options.uuid, false, this.name, true);
    }

    /**
     * Saves the project as a new one in the user's account: a draft for the first time, or a copy.
     * The page then goes to the new project (see redirect).
     */
    async saveAsNew(name: string): Promise<SaveResult> {
        const content = this.options.getContent();
        if (this.loading || !content || !this.options.loggedIn) return "skipped";
        return this.send(content, "", false, name.trim());
    }

    /** Gives the project another name. Returns "" when that worked, else why it failed. */
    async rename(name: string): Promise<SaveFailure> {
        name = name.trim();
        if (!name || this.target === "none") return "saveFailedRejected";
        if (this.target === "account") {
            try {
                const response = await this.fetch(`${this.options.hostname}/savedstates/updateName`, {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ uuid: this.options.uuid, name }),
                });
                if (response.status !== 200) {
                    return response.status === 401 ? "saveFailedLoggedOut" : "saveFailedRejected";
                }
            } catch {
                return "saveFailedOffline";
            }
        }
        this.name = name;
        this.changed();
        // A draft holds its name.
        return this.target === "account" || this.loading || this.writeDraft() === "draft" ? "" : "saveFailedRejected";
    }

    /**
     * The page is about to be left. A draft is written at once. A change that is not in the account
     * yet is sent, but the answer comes too late to know. True when the browser should ask first.
     */
    leaving(): boolean {
        if (!this.dirty) return false;
        if (this.target === "browser") return this.writeDraft() !== "draft";
        void this.autosave();
        return true;
    }

    private get fetch(): typeof fetch {
        return this.options.fetch ?? ((input, init) => fetch(input, init));
    }

    private changed(): void {
        this.options.onChange?.();
    }

    private snapshot(content: ProjectContent | null): string {
        return content ? JSON.stringify(content) : "";
    }

    private writeDraft(): SaveResult {
        const content = this.options.getContent();
        // Without a place for it (storage full or switched off) the page asks before it is left.
        if (!content || !this.options.drafts?.write(content, this.name)) return "failed";
        this.dirty = false;
        return "draft";
    }

    /** One save at a time: a second one waits, and then sends what is newer. */
    private async send(content: ProjectContent, uuid: string, isAutosave: boolean, name = this.name, overwrite = false): Promise<SaveResult> {
        while (this.inFlight) {
            await this.inFlight.catch(() => undefined);
        }
        const save = this.post(content, uuid, isAutosave, name, overwrite);
        this.inFlight = save;
        try {
            return await save;
        } finally {
            this.inFlight = null;
        }
    }

    private async post(content: ProjectContent, uuid: string, isAutosave: boolean, name: string, overwrite = false): Promise<SaveResult> {
        const changesAtSend = this.changeCount;
        const wasDraft = this.target === "browser";
        // An update names itself, and says which revision it is based on (not when it overwrites).
        const revision = uuid ? (this.options.newId ?? newId)() : undefined;
        const baseRevision = uuid && !overwrite ? this.revision : undefined;
        const body = JSON.stringify({ ...content, name: name || NO_NAME, uuid, lang: this.options.language, revision, baseRevision });
        let response: Response;
        try {
            response = await this.fetch(`${this.options.hostname}/savedstates/save`, {
                method: "POST",
                cache: "no-cache",
                headers: { "Content-Type": "application/json" },
                body,
                keepalive: new Blob([body]).size < KEEPALIVE_LIMIT,
            });
        } catch {
            // Without an answer the account may have this save all the same.
            if (revision) this.unanswered.add(revision);
            return this.failed("saveFailedOffline");
        }
        if (response.status === 200) {
            this.revision = revision;
            this.unanswered.clear();
            this.conflict = null;
            this.failure = "";
            this.savedSnapshot = this.snapshot(content);
            // Changes made while the save was under way are not in it: they stay unsaved.
            if (this.changeCount === changesAtSend) {
                this.dirty = false;
                this.options.onSaved?.();
            }
            this.changed();
            return "saved";
        }
        if (response.status === 302) {
            // A new project in the account: the page opens it at its own address.
            let redirectUrl: unknown;
            try {
                redirectUrl = (await response.json()).redirectUrl;
            } catch {
                redirectUrl = undefined;
            }
            if (typeof redirectUrl !== "string") return this.failed("saveFailedRejected");
            if (wasDraft) this.options.drafts?.removeCurrent(); // the draft is the saved project now
            this.dirty = false;
            this.options.redirect(redirectUrl);
            return "redirected";
        }
        if (response.status === 204) {
            // The project is gone from the account (deleted in the list of saved projects).
            if (isAutosave && this.resaveDeclined) return "declined";
            if (!this.options.confirmResave()) {
                this.resaveDeclined = true;
                return "declined";
            }
            this.resaveDeclined = false;
            return this.post(content, "", isAutosave, name);
        }
        if (response.status === 409) {
            let theirs: { revision?: unknown; savedAt?: unknown } = {};
            try {
                theirs = await response.json();
            } catch {
                // An answer without details is a conflict all the same.
            }
            if (typeof theirs.revision === "string" && this.unanswered.has(theirs.revision)) {
                // The account's version is a save of this window whose answer got lost: go on from it.
                this.revision = theirs.revision;
                this.unanswered.clear();
                return this.post(content, uuid, isAutosave, name);
            }
            this.failure = "";
            this.conflict = { savedAt: typeof theirs.savedAt === "string" ? theirs.savedAt : "" };
            this.changed();
            this.options.onConflict?.();
            return "conflict";
        }
        return this.failed(response.status === 401 ? "saveFailedLoggedOut" : "saveFailedRejected");
    }

    private failed(failure: SaveFailure): SaveResult {
        this.failure = failure;
        this.changed();
        return "failed";
    }
}
