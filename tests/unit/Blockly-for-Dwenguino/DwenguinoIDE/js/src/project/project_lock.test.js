/**
 * @jest-environment jsdom
 */
// Noticing that a project from an account is open in another window of this browser (A11.4).
import { describe, expect, it } from "@jest/globals";
import { openInAnotherWindow, PROJECT_LOCK_PREFIX } from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/project/project_lock.ts";
import { memoryLocks } from "./memory_storage.js";

describe("a project open in two windows", () => {
    it("is not reported for the first window, and is for the second", async () => {
        const locks = memoryLocks();
        expect(await openInAnotherWindow(locks, "abc", 0)).toBe(false);
        expect(await openInAnotherWindow(locks, "abc", 0)).toBe(true);
        expect(await openInAnotherWindow(locks, "other", 0)).toBe(false);
    });

    it("is not reported for a page that is loaded again while the lock of the page before is given up", async () => {
        const locks = memoryLocks();
        await openInAnotherWindow(locks, "abc", 0);
        setTimeout(() => locks.release(PROJECT_LOCK_PREFIX + "abc"), 10);
        expect(await openInAnotherWindow(locks, "abc", 50)).toBe(false);
    });

    it("makes the second window the one that has the project when the first closes", async () => {
        const locks = memoryLocks();
        await openInAnotherWindow(locks, "abc", 0);
        expect(await openInAnotherWindow(locks, "abc", 0)).toBe(true);
        locks.release(PROJECT_LOCK_PREFIX + "abc"); // the first window closes
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(await openInAnotherWindow(locks, "abc", 0)).toBe(true); // a third window
    });

    it("reports nothing without Web Locks, without a project, or when the locks fail", async () => {
        expect(await openInAnotherWindow(undefined, "abc", 0)).toBe(false);
        expect(await openInAnotherWindow(memoryLocks(), "", 0)).toBe(false);
        const broken = { request: async () => { throw new Error("no locks here"); } };
        expect(await openInAnotherWindow(broken, "abc", 0)).toBe(false);
    });
});
