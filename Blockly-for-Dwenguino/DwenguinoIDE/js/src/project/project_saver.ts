/**
 * Where the project of this editor window is kept, and when it is saved (REFACTORING_PLAN.md A11).
 *
 * One window holds one project. It is kept in one of three places:
 * - "account": a saved project of the logged-in user. Every change is saved by itself.
 * - "browser": a draft in this browser's storage, for a project that is in no account (yet).
 * - "none": a project of someone else. Nothing is saved; the user can save a copy.
 *
 * The class knows nothing of the page: the IDE gives it the project's content and gets told when
 * the status changes.
 */

export type SaveTarget = "account" | "browser" | "none";

/** What the header tells the user. */
export type SaveStatus = "saved" | "saving" | "failed" | "draft" | "notYours";

/** Why the last save in the account failed: an id of a text in ide_messages.ts; "" when it worked. */
export type SaveFailure = "" | "saveFailedOffline" | "saveFailedLoggedOut" | "saveFailedRejected";

/**
 * How a save ended. "unchanged": the account already has this content. "redirected": saved as a new
 * project, the page goes to its address. "declined": the project is gone from the account and the
 * user chose not to save it again. "skipped": there was nothing to save or nowhere to save it.
 */
export type SaveResult = "saved" | "unchanged" | "redirected" | "failed" | "declined" | "draft" | "skipped";

/** What a save holds of a project (see shared/types/saved_state.types.ts). */
export interface ProjectContent {
    blocklyXml: string;
    view: string;
    scenario: string;
    board: string;
    socialRobotXml: string;
    cppCode: { filename: string; cppCode: string }[];
}

/** A draft as it is stored in the browser. */
export type ProjectDraft = Partial<ProjectContent> & { name?: string };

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
    /** The page's language: the server opens a new project in it. */
    language: string;
    /** The project as it is now; null while the page is still opening it. */
    getContent: () => ProjectContent | null;
    /** The browser's storage for the draft; leave out when there is none (a private window). */
    storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">;
    fetch?: typeof fetch;
    /** The project is gone from the account: asks whether to save it again. */
    confirmResave: () => boolean;
    /** Goes to the address of a project that was saved as a new one. */
    redirect: (url: string) => void;
    /** The status, the failure or the name changed. */
    onChange?: () => void;
    /** A save in the account holds everything: nothing is unsaved any more. */
    onSaved?: () => void;
}

/** The one draft of this browser. A11.3 gives each window its own. */
export const DRAFT_KEY = "editorState";
/** Browsers let a request of up to 64 kB finish after its tab is closed. */
const KEEPALIVE_LIMIT = 60000;
/** Drafts from before A11.2 have this as their name. */
const NO_NAME = "no name";

export class ProjectSaver {
    name: string;
    failure: SaveFailure = "";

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

    constructor(options: ProjectSaverOptions) {
        this.options = options;
        this.name = options.name === NO_NAME ? "" : options.name;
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
        if (this.loading) return;
        this.changeCount++;
        if (!this.dirty) {
            this.dirty = true;
            this.changed();
        }
    }

    /** The draft in this browser; null when there is none or it cannot be read. */
    readDraft(): ProjectDraft | null {
        try {
            const stored = this.options.storage?.getItem(DRAFT_KEY);
            if (!stored) return null;
            const draft = JSON.parse(stored) as ProjectDraft;
            if (draft.name === NO_NAME) draft.name = "";
            return draft;
        } catch {
            return null;
        }
    }

    hasDraft(): boolean {
        return this.readDraft() !== null;
    }

    removeDraft(): void {
        try {
            this.options.storage?.removeItem(DRAFT_KEY);
        } catch {
            // No storage: there was no draft.
        }
    }

    /** Saves the changes, if there are any and the project has a place for them. */
    async autosave(): Promise<SaveResult> {
        if (this.loading || this.inFlight || !this.dirty || this.target === "none") return "skipped";
        if (this.target === "browser") return this.writeDraft();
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
        const content = this.options.getContent();
        if (!content) return "skipped";
        if (!this.dirty && this.snapshot(content) === this.savedSnapshot) return "unchanged";
        return this.send(content, this.options.uuid, false);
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
        if (!content || !this.options.storage) return "failed";
        try {
            this.options.storage.setItem(DRAFT_KEY, JSON.stringify({ ...content, name: this.name, uuid: "" }));
        } catch {
            // Storage full or switched off: the page asks before it is left.
            return "failed";
        }
        this.dirty = false;
        return "draft";
    }

    /** One save at a time: a second one waits, and then sends what is newer. */
    private async send(content: ProjectContent, uuid: string, isAutosave: boolean, name = this.name): Promise<SaveResult> {
        while (this.inFlight) {
            await this.inFlight.catch(() => undefined);
        }
        const save = this.post(content, uuid, isAutosave, name);
        this.inFlight = save;
        try {
            return await save;
        } finally {
            this.inFlight = null;
        }
    }

    private async post(content: ProjectContent, uuid: string, isAutosave: boolean, name: string): Promise<SaveResult> {
        const changesAtSend = this.changeCount;
        const wasDraft = this.target === "browser";
        const body = JSON.stringify({ ...content, name: name || NO_NAME, uuid, lang: this.options.language });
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
            return this.failed("saveFailedOffline");
        }
        if (response.status === 200) {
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
            if (wasDraft) this.removeDraft(); // the draft is the saved project now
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
        return this.failed(response.status === 401 ? "saveFailedLoggedOut" : "saveFailedRejected");
    }

    private failed(failure: SaveFailure): SaveResult {
        this.failure = failure;
        this.changed();
        return "failed";
    }
}
