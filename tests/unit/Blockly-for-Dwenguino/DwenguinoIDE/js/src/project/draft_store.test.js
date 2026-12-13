/**
 * @jest-environment jsdom
 */
// The projects kept in the browser: one draft per window, of a user or of nobody, for 30 days (A11.3).
import { describe, expect, it } from "@jest/globals";
import { DraftStore, DRAFT_PREFIX, MAX_AGE_MS, sourceOf } from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/project/draft_store.ts";
import { memoryStorage, memoryLocks } from "./memory_storage.js";

const content = (blocks = "<xml/>") => ({ blocklyXml: blocks, view: "blocks", scenario: "moving", board: "dwenguino", socialRobotXml: "", cppCode: [] });

/** A browser: its storage, its locks and a clock. tab() opens a window in it, reload() loads a tab's page again. */
function browser() {
    const local = memoryStorage();
    const locks = memoryLocks();
    const clock = { now: 1_000_000 };
    let ids = 0;
    const open = (session, options) => new DraftStore({ local, session, locks, user: "", lockRetryMs: 0, now: () => clock.now, newId: () => `id${++ids}`, ...options });
    const tab = (options = {}) => {
        const session = memoryStorage();
        return { session, store: open(session, options), reload: (other = {}) => open(session, { ...options, ...other }) };
    };
    const stored = () => Object.keys(local.items).filter((key) => key.startsWith(DRAFT_PREFIX)).map((key) => JSON.parse(local.items[key]));
    return { local, locks, clock, tab, stored };
}

describe("one draft per window", () => {
    it("keeps a tab's project apart from another tab's", () => {
        const b = browser();
        const first = b.tab();
        const second = b.tab();
        expect(first.store.current()).toBeNull();
        first.store.write(content("<xml>1</xml>"), "One");
        second.store.write(content("<xml>2</xml>"), "Two");
        first.store.write(content("<xml>1b</xml>"), "One");
        expect(b.stored()).toHaveLength(2);
        expect(first.reload().current()).toMatchObject({ name: "One", blocklyXml: "<xml>1b</xml>" });
        expect(second.reload().current()).toMatchObject({ name: "Two", blocklyXml: "<xml>2</xml>" });
    });

    it("starts a new tab empty, and lists the drafts that are not open in a tab", async () => {
        const b = browser();
        const first = b.tab();
        first.store.write(content(), "Open in a tab");
        const closed = b.tab();
        closed.store.write(content(), "Closed");
        b.locks.held.delete(DRAFT_PREFIX + closed.store.current().id); // its tab was closed
        const fresh = b.tab();
        expect(fresh.store.current()).toBeNull();
        expect((await fresh.store.listOthers()).map((draft) => draft.name)).toEqual(["Closed"]);
        expect((await first.store.listOthers()).map((draft) => draft.name)).toEqual(["Closed"]);
    });

    it("opens a chosen draft on the tab's next page, and an empty project after 'new project'", () => {
        const b = browser();
        const first = b.tab();
        first.store.write(content("<xml>1</xml>"), "One");
        const id = first.store.current().id;
        const other = b.tab();
        other.store.openNext(id);
        expect(other.reload().current().name).toBe("One");
        first.store.startNewNext();
        const next = first.reload();
        expect(next.current()).toBeNull();
        expect(next.takeStartNew()).toBe(true);
        expect(next.takeStartNew()).toBe(false);
        next.write(content("<xml>new</xml>"), "");
        expect(b.stored().map((draft) => draft.blocklyXml).sort()).toEqual(["<xml>1</xml>", "<xml>new</xml>"]);
    });

    it("gives a duplicated tab a copy to go on with", async () => {
        const b = browser();
        const first = b.tab();
        first.store.write(content("<xml>1</xml>"), "One");
        expect(await first.store.claim()).toBe(false);
        // The browser copies the tab's session storage into the duplicate.
        const copy = new DraftStore({ local: b.local, session: memoryStorage(first.session.items), locks: b.locks, user: "", lockRetryMs: 0, now: () => b.clock.now, newId: () => "copy" });
        expect(await copy.claim()).toBe(true);
        expect(copy.current()).toMatchObject({ id: "copy", name: "One", blocklyXml: "<xml>1</xml>" });
        copy.write(content("<xml>2</xml>"), "One");
        expect(first.reload().current().blocklyXml).toBe("<xml>1</xml>");
        expect(await copy.claim()).toBe(false);
    });

    it("leaves the tab's draft alone on the page of a project from an account, and has it back afterwards", async () => {
        const b = browser();
        const tab = b.tab();
        tab.store.write(content("<xml>1</xml>"), "One");
        b.locks.held.clear(); // the page before is gone, and its lock with it
        const accountPage = tab.reload({ detached: true });
        expect(accountPage.current()).toBeNull();
        // Not this page's project: another window may open it.
        expect((await accountPage.listOthers()).map((draft) => draft.name)).toEqual(["One"]);
        accountPage.removeCurrent(); // nothing of this page to remove
        expect(b.stored()).toHaveLength(1);
        expect(tab.reload().current()).toMatchObject({ name: "One" });
    });

    it("keeps an opened file as a draft of its own, without touching this window's", () => {
        const b = browser();
        const tab = b.tab();
        tab.store.write(content("<xml>mine</xml>"), "Mine");
        const id = tab.store.add({ blocklyXml: "<xml>file</xml>" }, "blocks");
        expect(tab.store.current().name).toBe("Mine");
        tab.store.openNext(id);
        expect(tab.reload().current()).toMatchObject({ name: "blocks", blocklyXml: "<xml>file</xml>" });
        expect(b.stored()).toHaveLength(2);
    });
});

describe("a link that starts a project", () => {
    const link = sourceOf("<xml>from a link</xml>");

    it("is the same for the same blocks, different for other blocks, and empty for nothing", () => {
        expect(sourceOf("<xml>from a link</xml>")).toBe(link);
        expect(sourceOf("<xml>another link</xml>")).not.toBe(link);
        expect(sourceOf("", "")).toBe("");
        expect(sourceOf("ab", "c")).not.toBe(sourceOf("a", "bc"));
    });

    it("starts a new project instead of replacing the tab's draft", () => {
        const b = browser();
        const tab = b.tab();
        tab.store.write(content("<xml>mine</xml>"), "Mine");
        const linked = tab.reload({ source: link });
        expect(linked.current()).toBeNull();
        linked.write(content("<xml>from a link, changed</xml>"), "");
        expect(b.stored().map((draft) => draft.name).sort()).toEqual(["", "Mine"]);
    });

    it("goes on with the draft that was started from it when the page is loaded again", () => {
        const b = browser();
        const tab = b.tab({ source: link });
        tab.store.write(content("<xml>from a link, changed</xml>"), "");
        expect(tab.reload().current().blocklyXml).toBe("<xml>from a link, changed</xml>");
        // The IDE's own address in the same tab: still this window's project.
        expect(tab.reload({ source: "" }).current().blocklyXml).toBe("<xml>from a link, changed</xml>");
        expect(tab.reload({ source: sourceOf("<xml>another link</xml>") }).current()).toBeNull();
    });
});

describe("whose draft it is", () => {
    it("shows a user their own drafts and nobody's, and a visitor only nobody's", () => {
        const b = browser();
        b.tab().store.write(content(), "Visitor's");
        b.tab({ user: "alice" }).store.write(content(), "Alice's");
        b.tab({ user: "bob" }).store.write(content(), "Bob's");
        const names = (user) => b.tab({ user }).store.list().map((draft) => draft.name).sort();
        expect(names("")).toEqual(["Visitor's"]);
        expect(names("alice")).toEqual(["Alice's", "Visitor's"]);
        expect(names("bob")).toEqual(["Bob's", "Visitor's"]);
    });

    it("keeps a visitor's draft in the tab after logging in, and makes it the user's at the next change", () => {
        const b = browser();
        const tab = b.tab();
        tab.store.write(content("<xml>1</xml>"), "Mine");
        const loggedIn = tab.reload({ user: "alice" });
        expect(loggedIn.current()).toMatchObject({ name: "Mine", owner: "" });
        loggedIn.markOffered();
        loggedIn.write(content("<xml>2</xml>"), "Mine");
        expect(loggedIn.current()).toMatchObject({ owner: "alice", offered: true });
        // After logging out, or for the next user of the computer, the tab starts empty.
        expect(tab.reload({ user: "" }).current()).toBeNull();
        expect(tab.reload({ user: "bob" }).current()).toBeNull();
    });
});

describe("keeping the storage tidy", () => {
    it("removes a draft that was not changed for 30 days", () => {
        const b = browser();
        b.tab().store.write(content(), "Old");
        b.clock.now += MAX_AGE_MS - 1000;
        b.tab().store.write(content(), "Recent");
        expect(b.tab().store.list().map((draft) => draft.name)).toEqual(["Recent", "Old"]);
        b.clock.now += 2000;
        expect(b.tab().store.list().map((draft) => draft.name)).toEqual(["Recent"]);
        expect(b.stored()).toHaveLength(1);
    });

    it("turns the one draft of before into a draft of nobody, with its social robot", () => {
        const b = browser();
        b.local.setItem("editorState", JSON.stringify({ ...content("<xml>old</xml>"), name: "no name", uuid: "", lang: "nl" }));
        b.local.setItem("dwenguinoSocialRobot", "<xml>robot</xml>");
        b.local.setItem("dwenguino_board_selection", "halberd");
        const store = b.tab({ user: "alice" }).store;
        expect(store.current()).toBeNull();
        expect(store.list()).toMatchObject([{ name: "", owner: "", blocklyXml: "<xml>old</xml>", socialRobotXml: "<xml>robot</xml>" }]);
        expect(b.stored()[0]).not.toHaveProperty("uuid");
        expect(Object.keys(b.local.items).sort()).toEqual([DRAFT_PREFIX + "id1", "dwenguino_board_selection"]);
    });

    it("works without storage: nothing is kept", async () => {
        const store = new DraftStore({ user: "" });
        expect(store.current()).toBeNull();
        expect(store.write(content(), "x")).toBe(false);
        expect(store.list()).toEqual([]);
        expect(await store.listOthers()).toEqual([]);
        expect(await store.claim()).toBe(false);
        expect(store.takeStartNew()).toBe(false);
    });

    it("ignores a stored draft that cannot be read", () => {
        const b = browser();
        b.local.setItem(DRAFT_PREFIX + "broken", "{not json");
        expect(b.tab().store.list()).toEqual([]);
    });
});
