// What the simulator's controls bar shows in each state (A12.5).
import { describe, expect, test } from "@jest/globals";
import { BUTTONS, focusAfter, moveInList } from "../../../../../../../../Blockly-for-Dwenguino/dashboards/js/src/components/ide/sim_controls_model.ts";

describe("the buttons of the controls bar", () => {
    test("only what can be done is there, in this order", () => {
        expect(BUTTONS.stopped).toEqual(["start", "step"]);
        expect(BUTTONS.running).toEqual(["stop", "pause"]);
        expect(BUTTONS.paused).toEqual(["start", "step", "stop"]);
    });

    test("a run can be left from every state it is in, and started from every state it is not in", () => {
        expect(BUTTONS.running).toContain("stop");
        expect(BUTTONS.paused).toContain("stop");
        expect(BUTTONS.stopped).not.toContain("stop");
        expect(BUTTONS.stopped).toContain("start");
        expect(BUTTONS.paused).toContain("start");
        expect(BUTTONS.running).not.toContain("start");
    });
});

describe("the keyboard focus after the state changed", () => {
    test("stays on a button that is still there", () => {
        expect(focusAfter("step", "paused")).toBe("step"); // a step, and the next one
        expect(focusAfter("stop", "paused")).toBe("stop");
        expect(focusAfter("start", "stopped")).toBe("start");
        expect(focusAfter("pause", "running")).toBe("pause");
    });

    test("goes from Start to Pause when the run starts, and back when it is paused", () => {
        expect(focusAfter("start", "running")).toBe("pause");
        expect(focusAfter("pause", "paused")).toBe("start");
    });

    test("goes to Start when the run is stopped or ends by itself", () => {
        expect(focusAfter("stop", "stopped")).toBe("start");
        expect(focusAfter("pause", "stopped")).toBe("start");
    });

    test("never moves to Stop by itself: a second press of the key does not throw the run away", () => {
        for (const state of ["stopped", "running", "paused"]) {
            for (const focused of ["start", "pause", "step"]) {
                expect(focusAfter(focused, state)).not.toBe("stop");
            }
        }
    });

    test("is always on a button the state has", () => {
        for (const state of ["stopped", "running", "paused"]) {
            for (const focused of ["start", "pause", "stop", "step"]) {
                expect(BUTTONS[state]).toContain(focusAfter(focused, state));
            }
        }
    });
});

describe("the keys in the list of scenarios", () => {
    test("the arrows go to the next and the one before, and round at the ends", () => {
        expect(moveInList("ArrowDown", 0, 6)).toBe(1);
        expect(moveInList("ArrowDown", 5, 6)).toBe(0);
        expect(moveInList("ArrowUp", 3, 6)).toBe(2);
        expect(moveInList("ArrowUp", 0, 6)).toBe(5);
    });

    test("Home and End go to the first and the last", () => {
        expect(moveInList("Home", 4, 6)).toBe(0);
        expect(moveInList("End", 1, 6)).toBe(5);
    });

    test("another key does not move, and an empty list has nowhere to go", () => {
        expect(moveInList("a", 2, 6)).toBeNull();
        expect(moveInList("Enter", 2, 6)).toBeNull();
        expect(moveInList("ArrowDown", 0, 0)).toBeNull();
    });
});
