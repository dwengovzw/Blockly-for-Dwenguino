/**
 * The sound of the page (REFACTORING_PLAN.md, A12.3): one audio context for the board picture and
 * the buzzer part of the social robot. A browser allows only a few contexts, and lets one start
 * only after the user did something on the page, so it is made when a sound is first asked for.
 */
let context = null;

/**
 * @returns {AudioContext | null} the audio context of the page; null in a browser without sound
 */
export function getAudioContext() {
    if (!context) {
        const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!Context) {
            return null;
        }
        try {
            context = new Context();
        } catch (e) {
            console.log('Web Audio API is not supported in this browser');
            return null;
        }
    }
    if (context.state === "suspended" && typeof context.resume === "function") {
        // Made before the user's first click: it may start now.
        const resumed = context.resume();
        if (resumed && typeof resumed.catch === "function") {
            resumed.catch(() => {});
        }
    }
    return context;
}
