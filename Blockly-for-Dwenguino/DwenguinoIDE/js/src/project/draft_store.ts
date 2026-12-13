/**
 * The projects that are kept in this browser, in no account: drafts (REFACTORING_PLAN.md A11.3).
 *
 * - Each browser window (tab) has its own draft: the tab remembers which one in its session storage.
 * - A draft belongs to the user who last changed it, or to nobody when that was a visitor. A user
 *   sees their own drafts and nobody's; a visitor sees nobody's.
 * - A draft that was not changed for 30 days is removed.
 * - Two tabs never share a draft: a tab holds a lock on its draft (Web Locks), and a tab that finds
 *   its draft taken (a duplicated tab) goes on with a copy.
 */
import type { ProjectContent } from "./project_saver";
import { newId } from "./new_id";

export interface StoredDraft extends Partial<ProjectContent> {
    id: string;
    name: string;
    /** Who last changed it: the page's user key, or "" for a visitor. */
    owner: string;
    /** When it was last changed, in ms since 1970. */
    updatedAt: number;
    /** What the project was started from (see DraftStore.source); "" for an empty project. */
    source: string;
    /** The logged-in user was asked once whether to save it in the account. */
    offered?: boolean;
}

type KeyValueStorage = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

export interface DraftStoreOptions {
    /** The browser's storage for the drafts (localStorage); leave out when there is none. */
    local?: KeyValueStorage;
    /** The tab's own storage (sessionStorage), for which draft is this window's. */
    session?: Pick<Storage, "getItem" | "setItem" | "removeItem">;
    /** The logged-in user's key; "" for a visitor. */
    user: string;
    /**
     * What this page starts its project from, when that is not an empty project: a short text that
     * is the same for the same link (see sourceOf). On such a page the tab goes on with its draft
     * only when the draft was started from the same thing; another link starts a new project.
     */
    source?: string;
    /**
     * True on a page that shows a project from an account: the tab's draft is not this page's project.
     * The tab still remembers it, for when the user goes back.
     */
    detached?: boolean;
    /** How long to wait before a draft that is locked counts as open in another tab; default 300 ms. */
    lockRetryMs?: number;
    /** The browser's Web Locks, to keep two tabs from sharing a draft; leave out when there are none. */
    locks?: Pick<LockManager, "request" | "query">;
    now?: () => number;
    newId?: () => string;
}

export const DRAFT_PREFIX = "dwengo.draft.";
/** The tab's storage: the id of this window's draft. */
export const CURRENT_KEY = "dwengo.draft";
/** The tab's storage: set by "new project", so the next page starts empty without offering drafts. */
export const START_NEW_KEY = "dwengo.startNew";
/** The one draft of before A11.3, and the social robot that was kept beside it. */
const LEGACY_DRAFT_KEY = "editorState";
const LEGACY_ROBOT_KEY = "dwenguinoSocialRobot";
export const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/** A short text that is the same for the same start of a project (a link's blocks, a posted file). */
export function sourceOf(...parts: string[]): string {
    const text = parts.join("\u0000");
    if (text.replace(/\u0000/g, "") === "") return "";
    // FNV-1a, 32 bits: to tell links apart, not for security.
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193);
    }
    return `${text.length}.${(hash >>> 0).toString(36)}`;
}

export class DraftStore {
    private readonly options: DraftStoreOptions;
    private currentId = "";
    private lockedId = "";
    private releaseLock: (() => void) | null = null;
    private pendingLock: { id: string; result: Promise<boolean> } | null = null;

    constructor(options: DraftStoreOptions) {
        this.options = options;
        this.migrateLegacyDraft();
        this.removeOldDrafts();
        this.currentId = options.detached ? "" : this.readSession(CURRENT_KEY);
        const current = this.current();
        // Not this user's draft: a new project. So is a link to something the draft was not started from.
        if (!current || (this.source !== "" && current.source !== this.source)) {
            this.currentId = "";
        }
        this.holdLock();
    }

    /** What this page starts its project from; "" for an empty project. */
    get source(): string {
        return this.options.source ?? "";
    }

    /** True once after "new project" was chosen: the page starts empty and offers no drafts. */
    takeStartNew(): boolean {
        const startNew = this.readSession(START_NEW_KEY) === "1";
        try {
            this.options.session?.removeItem(START_NEW_KEY);
        } catch {
            // No storage: there was no mark.
        }
        return startNew;
    }

    /** This window's draft; null when it has none (yet). */
    current(): StoredDraft | null {
        const draft = this.currentId ? this.read(this.currentId) : null;
        return draft && this.visible(draft) ? draft : null;
    }

    /** Writes this window's project as its draft. False when the browser could not keep it. */
    write(content: ProjectContent, name: string): boolean {
        if (!this.options.local) return false;
        const previous = this.current();
        const id = previous?.id ?? this.newId();
        const draft: StoredDraft = {
            ...content,
            id,
            name,
            owner: this.options.user || previous?.owner || "",
            updatedAt: this.now(),
            source: this.source || previous?.source || "",
            offered: previous?.offered,
        };
        if (!this.store(draft)) return false;
        this.setCurrent(id);
        return true;
    }

    /** Marks this window's draft: the user was asked whether to save it in the account. */
    markOffered(): void {
        const draft = this.current();
        if (draft) this.store({ ...draft, offered: true });
    }

    /** Removes this window's draft: it became a project in an account. */
    removeCurrent(): void {
        if (this.currentId) this.remove(this.currentId);
        this.setCurrent("");
    }

    remove(id: string): void {
        try {
            this.options.local?.removeItem(DRAFT_PREFIX + id);
        } catch {
            // No storage: there was no draft.
        }
    }

    /** Makes the next page of this tab open this draft (see startPage). */
    openNext(id: string): void {
        this.writeSession(CURRENT_KEY, id);
        this.writeSession(START_NEW_KEY, "");
    }

    /** Makes the next page of this tab start an empty project. This window's draft stays kept. */
    startNewNext(): void {
        this.writeSession(CURRENT_KEY, "");
        this.writeSession(START_NEW_KEY, "1");
    }

    /**
     * Keeps a project as a new draft, e.g. an opened file, without changing this window's project.
     * Returns its id, or "" when the browser could not keep it.
     */
    add(content: Partial<ProjectContent>, name: string): string {
        const draft: StoredDraft = { ...content, id: this.newId(), name, owner: this.options.user, updatedAt: this.now(), source: "" };
        return this.store(draft) ? draft.id : "";
    }

    /** The drafts this user may see, the last changed first. */
    list(): StoredDraft[] {
        const drafts: StoredDraft[] = [];
        const local = this.options.local;
        try {
            for (let i = 0; local && i < local.length; i++) {
                const key = local.key(i);
                if (!key?.startsWith(DRAFT_PREFIX)) continue;
                const draft = this.read(key.slice(DRAFT_PREFIX.length));
                if (draft && this.visible(draft)) drafts.push(draft);
            }
        } catch {
            // No storage: no drafts.
        }
        return drafts.sort((a, b) => b.updatedAt - a.updatedAt);
    }

    /** The drafts this user may see that are not open in another tab (or in this one). */
    async listOthers(): Promise<StoredDraft[]> {
        const drafts = this.list().filter((draft) => draft.id !== this.currentId);
        const locks = this.options.locks;
        if (!locks) return drafts;
        try {
            const held = new Set((await locks.query()).held?.map((lock) => lock.name));
            return drafts.filter((draft) => !held.has(DRAFT_PREFIX + draft.id));
        } catch {
            return drafts;
        }
    }

    /**
     * Makes sure no other tab has this window's draft. A duplicated tab starts with the id of the
     * tab it came from: it then goes on with a copy. Resolves true when a copy was made.
     */
    async claim(): Promise<boolean> {
        const draft = this.current();
        if (!draft || !this.options.locks) return false;
        if (await this.tryLock(draft.id)) return false;
        // The page that was loaded again can be ahead of the browser giving up the lock of the page before.
        await new Promise((resolve) => setTimeout(resolve, this.options.lockRetryMs ?? 300));
        if (await this.tryLock(draft.id)) return false;
        const copy = { ...draft, id: this.newId(), updatedAt: this.now() };
        if (!this.store(copy)) return false;
        this.setCurrent(copy.id);
        return true;
    }

    private get now(): () => number {
        return this.options.now ?? Date.now;
    }

    private newId(): string {
        return (this.options.newId ?? newId)();
    }

    private visible(draft: StoredDraft): boolean {
        return draft.owner === "" || draft.owner === this.options.user;
    }

    private setCurrent(id: string): void {
        if (id === this.currentId) return;
        this.currentId = id;
        this.writeSession(CURRENT_KEY, id);
        this.holdLock();
    }

    /** Holds the lock on this window's draft for as long as the page lives. */
    private holdLock(): void {
        if (this.currentId && this.currentId !== this.lockedId) {
            void this.tryLock(this.currentId);
        }
    }

    /** Resolves true when this tab has the lock on the draft (now, or already). */
    private tryLock(id: string): Promise<boolean> {
        const locks = this.options.locks;
        if (!locks || this.lockedId === id) return Promise.resolve(true);
        if (this.pendingLock?.id === id) return this.pendingLock.result;
        const result = new Promise<boolean>((resolve) => {
            locks
                .request(DRAFT_PREFIX + id, { ifAvailable: true }, (lock) => {
                    if (!lock) {
                        resolve(false);
                        return undefined;
                    }
                    // The lock of the draft this window had before is given up.
                    this.releaseLock?.();
                    this.lockedId = id;
                    resolve(true);
                    return new Promise<void>((release) => (this.releaseLock = release));
                })
                .catch(() => resolve(true));
        });
        const pending = { id, result };
        this.pendingLock = pending;
        void result.then(() => {
            if (this.pendingLock === pending) this.pendingLock = null;
        });
        return result;
    }

    private read(id: string): StoredDraft | null {
        try {
            const stored = this.options.local?.getItem(DRAFT_PREFIX + id);
            if (!stored) return null;
            const draft = JSON.parse(stored) as StoredDraft;
            if (!draft || typeof draft !== "object" || draft.id !== id) return null;
            return { ...draft, name: draft.name ?? "", owner: draft.owner ?? "", source: draft.source ?? "", updatedAt: Number(draft.updatedAt) || 0 };
        } catch {
            return null;
        }
    }

    private store(draft: StoredDraft): boolean {
        try {
            if (!this.options.local) return false;
            this.options.local.setItem(DRAFT_PREFIX + draft.id, JSON.stringify(draft));
            return true;
        } catch {
            // Storage full or switched off.
            return false;
        }
    }

    private readSession(key: string): string {
        try {
            return this.options.session?.getItem(key) ?? "";
        } catch {
            return "";
        }
    }

    private writeSession(key: string, value: string): void {
        try {
            if (value) this.options.session?.setItem(key, value);
            else this.options.session?.removeItem(key);
        } catch {
            // No storage: the next page starts without it.
        }
    }

    /** The one draft of before A11.3 becomes a draft of nobody, with the robot that was kept beside it. */
    private migrateLegacyDraft(): void {
        const local = this.options.local;
        try {
            const stored = local?.getItem(LEGACY_DRAFT_KEY);
            const robot = local?.getItem(LEGACY_ROBOT_KEY);
            if (stored) {
                const legacy = JSON.parse(stored) as Partial<ProjectContent> & { name?: string; uuid?: string; lang?: string };
                const { uuid: _uuid, lang: _lang, name, ...content } = legacy;
                this.store({
                    ...content,
                    socialRobotXml: content.socialRobotXml || robot || "",
                    id: this.newId(),
                    name: !name || name === "no name" ? "" : name,
                    owner: "",
                    updatedAt: this.now(),
                    source: "",
                });
            }
            local?.removeItem(LEGACY_DRAFT_KEY);
            local?.removeItem(LEGACY_ROBOT_KEY);
        } catch {
            // A draft that cannot be read is not worth stopping the page for.
        }
    }

    private removeOldDrafts(): void {
        const local = this.options.local;
        const oldest = this.now() - MAX_AGE_MS;
        try {
            const old: string[] = [];
            for (let i = 0; local && i < local.length; i++) {
                const key = local.key(i);
                if (!key?.startsWith(DRAFT_PREFIX)) continue;
                const draft = this.read(key.slice(DRAFT_PREFIX.length));
                if (!draft || draft.updatedAt < oldest) old.push(key);
            }
            old.forEach((key) => local?.removeItem(key));
        } catch {
            // No storage: nothing to remove.
        }
    }
}
