/**
 * @jest-environment jsdom
 */
// Where the IDE's project is kept and when it is saved (A11.1, A11.2, A11.4).
import { describe, expect, it, jest } from "@jest/globals";
import { ProjectSaver } from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/project/project_saver.ts";
import { DraftStore, DRAFT_PREFIX } from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/project/draft_store.ts";
import { memoryStorage } from "./memory_storage.js";

const content = (blocks = "<xml/>") => ({ blocklyXml: blocks, view: "blocks", scenario: "moving", board: "dwenguino", socialRobotXml: "", cppCode: [] });
const answer = (status, body = {}) => ({ status, json: async () => body });

/** The drafts of a browser with these drafts in it, as {id: draft}. */
function draftsOf(stored = {}, user = "") {
    const local = memoryStorage(Object.fromEntries(Object.entries(stored).map(([id, draft]) => [DRAFT_PREFIX + id, JSON.stringify({ id, updatedAt: Date.now(), ...draft })])));
    const session = memoryStorage(Object.keys(stored).length ? { "dwengo.draft": Object.keys(stored)[0] } : {});
    return { local, drafts: new DraftStore({ local, session, user }) };
}
const storedDrafts = (local) => Object.keys(local.items).filter((key) => key.startsWith(DRAFT_PREFIX)).map((key) => JSON.parse(local.items[key]));

/** A saver with a project the test can change, a fake server and a fake storage. */
function setup(options = {}, answers = []) {
    const project = { content: content() };
    const queue = [...answers];
    const fetch = jest.fn(async () => {
        const next = queue.shift() ?? answer(200);
        if (next instanceof Error) throw next;
        return typeof next === "function" ? next() : next;
    });
    const drafts = "drafts" in options ? options.drafts : draftsOf().drafts;
    const redirect = jest.fn();
    const onChange = jest.fn();
    const onSaved = jest.fn();
    const confirmResave = jest.fn(() => true);
    const saver = new ProjectSaver({
        hostname: "http://ide", loggedIn: true, uuid: "abc", ownProject: true, name: "My project", language: "nl",
        getContent: () => project.content, fetch, redirect, onChange, onSaved, confirmResave, ...options, drafts,
    });
    const sent = (call = fetch.mock.calls.length - 1) => JSON.parse(fetch.mock.calls[call][1].body);
    const change = (blocks) => { project.content = content(blocks); saver.markChanged(); };
    return { saver, project, fetch, drafts, redirect, onChange, onSaved, confirmResave, sent, change };
}

describe("where a project is kept", () => {
    it.each([
        [{ loggedIn: true, uuid: "abc", ownProject: true }, "account", "saved"],
        [{ loggedIn: true, uuid: "abc", ownProject: false }, "none", "notYours"],
        [{ loggedIn: true, uuid: "" }, "browser", "draft"],
        [{ loggedIn: false, uuid: "" }, "browser", "draft"],
    ])("%j is kept in: %s", (options, target, status) => {
        const { saver } = setup(options);
        expect(saver.target).toBe(target);
        expect(saver.status).toBe(status);
    });
});

describe("a project in the account", () => {
    it("does not count opening it as a change", async () => {
        const { saver, fetch } = setup();
        saver.markChanged(); // the page reports changes while it opens the project
        expect(await saver.autosave()).toBe("skipped");
        saver.finishLoading();
        expect(saver.hasUnsavedChanges).toBe(false);
        expect(await saver.autosave()).toBe("skipped");
        expect(fetch).not.toHaveBeenCalled();
    });

    it("saves a change and tells the page", async () => {
        const { saver, fetch, sent, change, onSaved } = setup();
        saver.finishLoading();
        change("<xml>1</xml>");
        expect(saver.status).toBe("saving");
        expect(await saver.autosave()).toBe("saved");
        expect(fetch.mock.calls[0][0]).toBe("http://ide/savedstates/save");
        expect(sent()).toMatchObject({ uuid: "abc", name: "My project", lang: "nl", blocklyXml: "<xml>1</xml>" });
        expect(saver.status).toBe("saved");
        expect(onSaved).toHaveBeenCalledTimes(1);
    });

    it("does not send a reported change that changes nothing", async () => {
        const { saver, fetch } = setup();
        saver.finishLoading();
        saver.markChanged(); // e.g. the social robot after loading
        expect(await saver.autosave()).toBe("unchanged");
        expect(saver.status).toBe("saved");
        expect(fetch).not.toHaveBeenCalled();
    });

    it("keeps a change made during a save as unsaved, and saves it next", async () => {
        const t = setup();
        t.saver.finishLoading();
        t.change("<xml>1</xml>");
        let finish;
        t.fetch.mockImplementationOnce(() => new Promise((resolve) => { finish = () => resolve(answer(200)); }));
        const first = t.saver.autosave();
        t.change("<xml>2</xml>");
        expect(await t.saver.autosave()).toBe("skipped"); // one save at a time
        finish();
        expect(await first).toBe("saved");
        expect(t.saver.hasUnsavedChanges).toBe(true);
        expect(t.onSaved).not.toHaveBeenCalled();
        expect(await t.saver.autosave()).toBe("saved");
        expect(t.sent().blocklyXml).toBe("<xml>2</xml>");
        expect(t.saver.status).toBe("saved");
    });

    it.each([
        [new TypeError("Failed to fetch"), "saveFailedOffline"],
        [answer(401), "saveFailedLoggedOut"],
        [answer(403), "saveFailedRejected"],
        [answer(500), "saveFailedRejected"],
    ])("tells why a save failed (%#), and saves when it works again", async (reply, failure) => {
        const { saver, change } = setup({}, [reply]);
        saver.finishLoading();
        change("<xml>1</xml>");
        expect(await saver.autosave()).toBe("failed");
        expect(saver.status).toBe("failed");
        expect(saver.failure).toBe(failure);
        expect(await saver.autosave()).toBe("saved");
        expect(saver.status).toBe("saved");
        expect(saver.failure).toBe("");
    });

    it("saves a project that is gone as a new one, with its name, when the user agrees", async () => {
        const { saver, change, sent, redirect, confirmResave } = setup({}, [answer(204), answer(302, { redirectUrl: "http://ide/savedstates/open?uuid=new" })]);
        saver.finishLoading();
        change("<xml>1</xml>");
        expect(await saver.autosave()).toBe("redirected");
        expect(confirmResave).toHaveBeenCalledTimes(1);
        expect(sent()).toMatchObject({ uuid: "", name: "My project" });
        expect(redirect).toHaveBeenCalledWith("http://ide/savedstates/open?uuid=new");
    });

    it("asks once about a project that is gone; the user's own save asks again", async () => {
        const { saver, change, fetch, confirmResave } = setup({}, [answer(204), answer(204), answer(302, { redirectUrl: "http://ide/x" })]);
        confirmResave.mockReturnValueOnce(false);
        saver.finishLoading();
        change("<xml>1</xml>");
        expect(await saver.autosave()).toBe("declined");
        expect(await saver.autosave()).toBe("declined");
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(await saver.save()).toBe("redirected");
        expect(confirmResave).toHaveBeenCalledTimes(2);
    });

    it("does not send a save the user asks for when nothing changed", async () => {
        const { saver, fetch } = setup();
        saver.finishLoading();
        expect(await saver.save()).toBe("unchanged");
        expect(fetch).not.toHaveBeenCalled();
    });

    it("renames the project in the account", async () => {
        const { saver, fetch } = setup({}, [answer(200), answer(404)]);
        saver.finishLoading();
        expect(await saver.rename("  Robot  ")).toBe("");
        expect(fetch.mock.calls[0][0]).toBe("http://ide/savedstates/updateName");
        expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ uuid: "abc", name: "Robot" });
        expect(saver.name).toBe("Robot");
        expect(await saver.rename("Other")).toBe("saveFailedRejected");
        expect(saver.name).toBe("Robot");
        expect(await saver.rename("   ")).toBe("saveFailedRejected");
        expect(saver.failure).toBe(""); // a failed rename is not a failed save
    });

    it("asks before leaving only with a change that is not saved, and sends that change", async () => {
        const { saver, change, fetch } = setup();
        saver.finishLoading();
        expect(saver.leaving()).toBe(false);
        change("<xml>1</xml>");
        expect(saver.leaving()).toBe(true);
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(fetch.mock.calls[0][1].keepalive).toBe(true);
    });

    it("does not keep a large save alive after the tab", async () => {
        const { saver, change, fetch } = setup();
        saver.finishLoading();
        change("<xml>" + "x".repeat(70000) + "</xml>");
        await saver.autosave();
        expect(fetch.mock.calls[0][1].keepalive).toBe(false);
    });

    it("leaves the drafts in the browser alone", async () => {
        const { local, drafts } = draftsOf({ d1: { blocklyXml: "<xml>draft</xml>", name: "Draft" } });
        const { saver, change } = setup({ drafts });
        saver.finishLoading();
        change("<xml>1</xml>");
        await saver.autosave();
        expect(storedDrafts(local)).toMatchObject([{ name: "Draft", blocklyXml: "<xml>draft</xml>" }]);
    });
});

describe("a project that is saved from two windows (A11.4)", () => {
    /** A saver on revision "r0" whose saves are named s1, s2, … */
    function opened(answers) {
        let saves = 0;
        const onConflict = jest.fn();
        const test = setup({ revision: "r0", newId: () => `s${++saves}`, onConflict }, answers);
        test.saver.finishLoading();
        return { ...test, onConflict };
    }
    const conflict = (revision = "theirs") => answer(409, { revision, savedAt: "2026-12-13T10:00:00.000Z" });

    it("names each save and says which revision it is based on", async () => {
        const { saver, sent, change } = opened();
        change("<xml>1</xml>");
        await saver.autosave();
        expect(sent()).toMatchObject({ baseRevision: "r0", revision: "s1" });
        change("<xml>2</xml>");
        await saver.autosave();
        expect(sent()).toMatchObject({ baseRevision: "s1", revision: "s2" });
    });

    it("stops saving when another window saved in between, and tells the page once", async () => {
        const { saver, fetch, change, onConflict, onSaved } = opened([conflict()]);
        change("<xml>1</xml>");
        expect(await saver.autosave()).toBe("conflict");
        expect(saver.status).toBe("conflict");
        expect(saver.conflict).toEqual({ savedAt: "2026-12-13T10:00:00.000Z" });
        expect(saver.hasUnsavedChanges).toBe(true);
        expect(onConflict).toHaveBeenCalledTimes(1);
        expect(onSaved).not.toHaveBeenCalled();
        // Not again by itself, and not by the save button either: the user has to choose first.
        change("<xml>2</xml>");
        expect(await saver.autosave()).toBe("conflict");
        expect(await saver.save()).toBe("conflict");
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(saver.leaving()).toBe(true);
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it("overwrites the other version when the user chooses that, and saves by itself again", async () => {
        const { saver, sent, change } = opened([conflict()]);
        change("<xml>1</xml>");
        await saver.autosave();
        expect(await saver.overwrite()).toBe("saved");
        expect(sent()).toMatchObject({ uuid: "abc", blocklyXml: "<xml>1</xml>", revision: "s2" });
        expect(sent()).not.toHaveProperty("baseRevision");
        expect(saver.conflict).toBeNull();
        expect(saver.status).toBe("saved");
        change("<xml>2</xml>");
        expect(await saver.autosave()).toBe("saved");
        expect(sent()).toMatchObject({ baseRevision: "s2" });
    });

    it("stays in conflict when overwriting fails", async () => {
        const { saver, change } = opened([conflict(), new Error("offline")]);
        change("<xml>1</xml>");
        await saver.autosave();
        expect(await saver.overwrite()).toBe("failed");
        expect(saver.status).toBe("conflict");
    });

    it("can save this window's version as a copy instead", async () => {
        const { saver, sent, change, redirect } = opened([conflict(), answer(302, { redirectUrl: "http://ide/savedstates/open?uuid=copy" })]);
        change("<xml>1</xml>");
        await saver.autosave();
        expect(await saver.saveAsNew("Copy of My project")).toBe("redirected");
        expect(sent()).toMatchObject({ uuid: "", name: "Copy of My project", blocklyXml: "<xml>1</xml>" });
        expect(sent()).not.toHaveProperty("revision");
        expect(redirect).toHaveBeenCalledWith("http://ide/savedstates/open?uuid=copy");
    });

    it("knows its own save again when the answer to it got lost", async () => {
        // The save s1 reached the account, its answer did not reach the window.
        const { saver, sent, change, onConflict } = opened([new Error("connection lost"), conflict("s1"), answer(200)]);
        change("<xml>1</xml>");
        expect(await saver.autosave()).toBe("failed");
        expect(await saver.autosave()).toBe("saved");
        expect(sent()).toMatchObject({ baseRevision: "s1", revision: "s3" });
        expect(onConflict).not.toHaveBeenCalled();
        expect(saver.status).toBe("saved");
    });

    it("does not take another window's save for its own after a lost answer", async () => {
        const { saver, change, onConflict } = opened([new Error("connection lost"), conflict("theirs")]);
        change("<xml>1</xml>");
        await saver.autosave();
        expect(await saver.autosave()).toBe("conflict");
        expect(onConflict).toHaveBeenCalledTimes(1);
    });

    it("saves without a base when the page does not know the revision", async () => {
        const { saver, sent, change } = setup();
        saver.finishLoading();
        change("<xml>1</xml>");
        await saver.autosave();
        expect(sent()).not.toHaveProperty("baseRevision");
    });
});

describe("a draft in the browser", () => {
    const draft = { loggedIn: false, uuid: "", name: "" };

    it("writes a change to the browser, with the project's name", async () => {
        const { local, drafts } = draftsOf();
        const { saver, change, fetch } = setup({ ...draft, drafts });
        saver.finishLoading();
        expect(await saver.autosave()).toBe("skipped");
        expect(storedDrafts(local)).toEqual([]);
        change("<xml>1</xml>");
        expect(await saver.rename("Lights")).toBe("");
        change("<xml>2</xml>");
        expect(await saver.autosave()).toBe("draft");
        expect(storedDrafts(local)).toMatchObject([{ blocklyXml: "<xml>2</xml>", name: "Lights" }]);
        expect(saver.readDraft().name).toBe("Lights");
        expect(fetch).not.toHaveBeenCalled();
    });

    it("writes the draft when the page is left, without a question", () => {
        const { local, drafts } = draftsOf();
        const { saver, change } = setup({ ...draft, drafts });
        saver.finishLoading();
        change("<xml>1</xml>");
        expect(saver.leaving()).toBe(false);
        expect(storedDrafts(local)[0].blocklyXml).toBe("<xml>1</xml>");
    });

    it("asks before leaving when the browser cannot keep the draft", () => {
        const local = { length: 0, key: () => null, getItem: () => null, removeItem: () => {}, setItem: () => { throw new Error("QuotaExceededError"); } };
        const { saver, change } = setup({ ...draft, drafts: new DraftStore({ local, session: memoryStorage(), user: "" }) });
        saver.finishLoading();
        change("<xml>1</xml>");
        expect(saver.leaving()).toBe(true);
    });

    it("becomes a project in the account: the draft is removed and the page goes to the project", async () => {
        const { local, drafts } = draftsOf({ d1: { blocklyXml: "<xml/>", name: "" } }, "user1");
        const { saver, sent, redirect } = setup({ loggedIn: true, uuid: "", name: "", drafts }, [answer(302, { redirectUrl: "http://ide/savedstates/open?uuid=new" })]);
        saver.finishLoading();
        expect(await saver.saveAsNew(" Lights ")).toBe("redirected");
        expect(sent()).toMatchObject({ uuid: "", name: "Lights" });
        expect(storedDrafts(local)).toEqual([]);
        expect(redirect).toHaveBeenCalledWith("http://ide/savedstates/open?uuid=new");
        expect(saver.hasUnsavedChanges).toBe(false);
    });

    it("cannot be saved in an account without a login", async () => {
        const { saver, fetch } = setup(draft);
        saver.finishLoading();
        expect(await saver.saveAsNew("x")).toBe("skipped");
        expect(fetch).not.toHaveBeenCalled();
    });

    it("keeps nothing on a page without drafts (a read-only page), and never asks", async () => {
        const { saver, change } = setup({ ...draft, drafts: undefined });
        saver.finishLoading();
        change("<xml>1</xml>");
        expect(saver.hasUnsavedChanges).toBe(false);
        expect(await saver.autosave()).toBe("skipped");
        expect(saver.leaving()).toBe(false);
    });
});

describe("a project of someone else", () => {
    const theirs = { ownProject: false, name: "Their robot" };

    it("is never saved to the original, and asks before leaving with changes", async () => {
        const { saver, change, fetch } = setup(theirs);
        saver.finishLoading();
        change("<xml>1</xml>");
        expect(await saver.autosave()).toBe("skipped");
        expect(await saver.save()).toBe("skipped");
        expect(await saver.rename("Mine now")).toBe("saveFailedRejected");
        expect(fetch).not.toHaveBeenCalled();
        expect(saver.leaving()).toBe(true);
    });

    it("can be saved as a copy, which leaves the drafts in the browser alone", async () => {
        const { local, drafts } = draftsOf({ d1: { name: "Draft" } });
        const { saver, sent, redirect } = setup({ ...theirs, drafts }, [answer(302, { redirectUrl: "http://ide/copy" })]);
        saver.finishLoading();
        expect(await saver.saveAsNew("My copy")).toBe("redirected");
        expect(sent()).toMatchObject({ uuid: "", name: "My copy" });
        expect(storedDrafts(local)).toMatchObject([{ name: "Draft" }]);
        expect(redirect).toHaveBeenCalledWith("http://ide/copy");
    });
});
