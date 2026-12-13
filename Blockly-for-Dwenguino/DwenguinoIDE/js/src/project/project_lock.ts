/**
 * Notices that a project from an account is already open in another window of this browser
 * (REFACTORING_PLAN.md A11.4). Each window holds a Web Lock on its project for as long as its page
 * lives. Another device is not seen here: the server notices that when it saves (a 409, see
 * project_saver.ts).
 */

/** The part of the browser's Web Locks (navigator.locks) that is used. */
export interface ProjectLocks {
    request(name: string, options: { ifAvailable?: boolean }, callback: (lock: unknown) => Promise<void> | undefined): Promise<unknown>;
}

export const PROJECT_LOCK_PREFIX = "dwengo.project.";

/**
 * Takes the lock on a project. Resolves true when another window has it: this window then waits
 * for the lock, so that it is the one that has the project open when the other window closes.
 * @param retryMs how long to wait before the lock counts as taken: a page that is loaded again can
 *   be ahead of the browser giving up the lock of the page before
 */
export async function openInAnotherWindow(locks: ProjectLocks | undefined, uuid: string, retryMs = 300): Promise<boolean> {
    if (!locks || !uuid) return false;
    const name = PROJECT_LOCK_PREFIX + uuid;
    const forever = () => new Promise<void>(() => undefined);
    const take = () =>
        new Promise<boolean>((resolve) => {
            locks
                .request(name, { ifAvailable: true }, (lock) => {
                    resolve(lock !== null);
                    return lock === null ? undefined : forever();
                })
                .catch(() => resolve(true)); // no locks after all: do not warn
        });
    try {
        if (await take()) return false;
        await new Promise((resolve) => setTimeout(resolve, retryMs));
        if (await take()) return false;
        void locks.request(name, {}, forever).catch(() => undefined);
        return true;
    } catch {
        return false;
    }
}
