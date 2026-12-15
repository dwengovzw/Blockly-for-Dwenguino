/**
 * What the simulator's controls bar shows in each state (REFACTORING_PLAN.md A12.5). Without Lit,
 * so that it can be tested without a browser; <dwengo-sim-controls> draws it.
 */

/** Where a run stands (SimulationRunner.runState() in DwenguinoIDE/js/src/simulation/simulation_runner.ts). */
export type RunState = "stopped" | "running" | "paused";

/** What a button of the bar asks for. */
export type SimAction = "start" | "pause" | "stop" | "step";

/**
 * The buttons of each state, in the order they are shown. The bar shows only what can be done:
 * a button that cannot be used is not there.
 */
export const BUTTONS: Readonly<Record<RunState, readonly SimAction[]>> = {
    stopped: ["start", "step"],
    running: ["stop", "pause"],
    paused: ["start", "step", "stop"],
};

/**
 * The button that gets the keyboard focus after the state changed, when the focus was on the
 * button `focused`. A button that is still there keeps it. Else it goes to Pause during a run and
 * to Start otherwise, never to Stop: a second press of the same key then pauses or goes on, and
 * does not throw the run away.
 */
export function focusAfter(focused: SimAction, state: RunState): SimAction {
    if (BUTTONS[state].includes(focused)) {
        return focused;
    }
    return state === "running" ? "pause" : "start";
}

/** A scenario in the picker. */
export interface ScenarioChoice {
    name: string;
    /** Its name in the user's language. */
    label: string;
    /** The address of its icon. */
    icon: string;
    /** Why it cannot be chosen with the selected board; "" when it can. */
    reason: string;
}

/** A speed in the speed control. */
export interface SpeedChoice {
    value: string;
    label: string;
}

/**
 * The option a key moves to in a list of `count` options, from the option `index`; null for a
 * key that does not move.
 */
export function moveInList(key: string, index: number, count: number): number | null {
    if (count === 0) {
        return null;
    }
    switch (key) {
        case "ArrowDown":
            return (index + 1) % count;
        case "ArrowUp":
            return (index - 1 + count) % count;
        case "Home":
            return 0;
        case "End":
            return count - 1;
        default:
            return null;
    }
}
