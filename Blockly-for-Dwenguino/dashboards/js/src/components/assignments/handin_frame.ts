/**
 * Asks the editor about handed-in work from the teacher's overview (REFACTORING_PLAN.md A15.14,
 * A15.16): a picture of it, or the results of the assignment's checks. Only the editor can make
 * those: it has the blocks and the simulator. The work is opened in a frame that is not shown,
 * with the question in its address, and the editor answers with a message
 * (`pictureForOverview` and `checksForOverview` in dwenguino_blockly.js).
 */
import { getLocale } from "../../localization/localization";
import type { CheckResult } from "../../../../../../shared/types/project_checks";

/** How long the editor gets to open one project and answer. */
const ANSWER_TIMEOUT_MS = 45000;

const QUESTIONS = {
    picture: { parameter: "picture", message: "dwengo-handin-picture" },
    checks: { parameter: "check", message: "dwengo-handin-checks" },
} as const;

/** The editor's answer about this handed-in work; null when it did not come in time or `stopped` says to stop. */
function askEditor(handIn: string, question: keyof typeof QUESTIONS, stopped: () => boolean): Promise<Record<string, unknown> | null> {
    return new Promise((resolve) => {
        const frame = document.createElement("iframe");
        // Not shown and not reachable, but with a size: the editor draws in it as in a window.
        frame.setAttribute("aria-hidden", "true");
        frame.setAttribute("inert", "");
        frame.tabIndex = -1;
        frame.title = "";
        frame.style.cssText = "position: fixed; left: -20000px; top: 0; width: 1400px; height: 900px; border: 0; visibility: hidden;";
        let poll = 0;
        let timer = 0;
        const done = (answer: Record<string, unknown> | null) => {
            window.removeEventListener("message", receive);
            window.clearTimeout(timer);
            window.clearInterval(poll);
            frame.remove();
            resolve(answer);
        };
        const receive = (event: MessageEvent) => {
            // Only the editor of this site, in this frame, about this work.
            if (event.origin !== window.location.origin || event.source !== frame.contentWindow) {
                return;
            }
            const data = event.data as Record<string, unknown> | null;
            if (data?.type === QUESTIONS[question].message && data.handIn === handIn) {
                done(data);
            }
        };
        window.addEventListener("message", receive);
        timer = window.setTimeout(() => done(null), ANSWER_TIMEOUT_MS);
        poll = window.setInterval(() => stopped() && done(null), 200);
        frame.src = `${globalSettings.hostname}/assignment/handedin/${encodeURIComponent(handIn)}?${QUESTIONS[question].parameter}=1&lang=${encodeURIComponent(getLocale())}`;
        document.body.append(frame);
    });
}

/** The picture of handed-in work; null when there is none (a project of code) or it did not come. */
export async function pictureOf(handIn: string, stopped: () => boolean): Promise<Blob | null> {
    const png = (await askEditor(handIn, "picture", stopped))?.png;
    return png instanceof Blob && png.type === "image/png" ? png : null;
}

/** The results of the assignment's checks on handed-in work; null when they could not be run. */
export async function checksOf(handIn: string, stopped: () => boolean): Promise<CheckResult[] | null> {
    const results = (await askEditor(handIn, "checks", stopped))?.results;
    const sound = Array.isArray(results) && results.every((result) => result && typeof result.id === "string" && typeof result.passed === "boolean");
    return sound ? (results as CheckResult[]) : null;
}
