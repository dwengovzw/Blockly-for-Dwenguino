// The pick-and-place task (A17.4): the arm's fixed motion, the button it waits for, and what a
// run comes to. The "program" here does what the example program of blocks does: it waits for
// the button, closes the gripper, waits for the button again and opens it.
import { describe, expect, test } from "@jest/globals";
import GripperScene, { CUBE, usualDown } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/gripper_scene.ts";
import { ARM, ArmMotion, NUMBER_LIMITS, TaskWatch, numbersFrom } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/pick_place.ts";

const gripper = (mechanism = "parallel", fingers = 2, fingertip = "sensor") => ({ mechanism, fingers, fingertip });
const STEP = 1 / 60;

/** The example program: at each press of the button it closes the gripper when it is open, and opens it when it is closed. */
const example = () => {
    let closed = false, was = false;
    return (scene) => {
        const down = scene.buttonDown();
        if (down && !was) {
            closed = !closed;
        }
        was = down;
        return closed ? 180 : 0;
    };
};

/**
 * Runs the task to its end with this program; the user presses the button whenever the arm waits
 * for it (but not for what `never` names). Returns the last state and the phases the arm went through.
 */
const runTask = (scene, program = example(), { never = null, most = 30 } = {}) => {
    const phases = [];
    for (let time = 0; time < most; time += STEP) {
        const state = scene.state();
        if (phases[phases.length - 1] !== state.phase) {
            phases.push(state.phase);
        }
        if (state.result) {
            return { ...state, phases };
        }
        if (state.waiting && state.waiting !== never && !scene.buttonDown()) {
            scene.press();
        }
        scene.setServos(new Array(scene.config.fingers).fill(program(scene, state)));
        scene.advance(STEP);
    }
    return { ...scene.state(), phases };
};

describe("the arm's motion", () => {
    const run = (arm, seconds, pressed = false) => {
        let fastest = 0;
        for (let step = 0; step < Math.round(seconds * 60); step++) {
            const [vx, vy, vz] = arm.step(STEP, pressed);
            fastest = Math.max(fastest, Math.hypot(vx, vy, vz));
        }
        return fastest;
    };
    const numbers = { offsetX: 0.01, offsetY: -0.02, down: 0.09 };

    test("starts above the object, moved by the pupil's two numbers, and goes straight down as far as the third", () => {
        const arm = new ArmMotion(numbers);
        expect(arm.position).toEqual([0.01, ARM.startHeight, -0.02]);
        const fastest = run(arm, 5);
        expect(arm.phase).toBe("waitGrasp");
        expect(arm.position[0]).toBe(0.01);
        expect(arm.position[1]).toBeCloseTo(ARM.startHeight - 0.09, 9);
        expect(arm.position[2]).toBe(-0.02);
        expect(fastest).toBeGreaterThan(0.99 * ARM.downSpeed);
        expect(fastest).toBeLessThanOrEqual(ARM.downSpeed + 1e-12);
    });

    test("waits at the object until the button is pressed, however long that takes", () => {
        const arm = new ArmMotion(numbers);
        run(arm, 60);
        expect(arm.phase).toBe("waitGrasp");
        expect(arm.waiting()).toBe("grasp");
        arm.step(STEP, true);
        expect(arm.phase).toBe("grasp");
        expect(arm.waiting()).toBe(null);
        // It gives the gripper its time, and only then goes up.
        expect(run(arm, ARM.graspTime - 0.1)).toBe(0);
        run(arm, 0.2);
        expect(arm.phase).toBe("up");
    });

    test("goes up, across to above the target, down as far again, waits for the button, and up", () => {
        const arm = new ArmMotion(numbers);
        const seen = [];
        for (let step = 0; step < 60 * 40 && arm.phase !== "done"; step++) {
            if (seen[seen.length - 1] !== arm.phase) {
                seen.push(arm.phase);
            }
            if (arm.phase === "waitRelease") {
                // Above the target, moved by the same two numbers.
                expect(arm.position[0]).toBeCloseTo(0.01 + ARM.target[0], 9);
                expect(arm.position[1]).toBeCloseTo(ARM.startHeight - 0.09, 9);
                expect(arm.position[2]).toBeCloseTo(-0.02 + ARM.target[1], 9);
            }
            arm.step(STEP, arm.waiting() !== null);
        }
        expect(seen).toEqual(["start", "down", "waitGrasp", "grasp", "up", "across", "downToPlace", "waitRelease", "release", "upToEnd"]);
        expect(arm.phase).toBe("done");
        expect(arm.position[1]).toBeCloseTo(ARM.startHeight, 9);
        expect(arm.step(STEP, true)).toEqual([0, 0, 0]);
    });

    test("a press while it moves is not kept for later", () => {
        const arm = new ArmMotion(numbers);
        run(arm, 1, true);
        run(arm, 5);
        expect(arm.phase).toBe("waitGrasp");
    });

    test("the numbers stay within their limits, and what is no number is the default", () => {
        expect(numbersFrom(1, -1, 5, 0.09)).toEqual({ offsetX: NUMBER_LIMITS.offset, offsetY: -NUMBER_LIMITS.offset, down: NUMBER_LIMITS.down[1] });
        expect(numbersFrom("3", NaN, undefined, 0.09)).toEqual({ offsetX: 0, offsetY: 0, down: 0.09 });
        expect(numbersFrom(0.01, 0.02, 0.05, 0.09)).toEqual({ offsetX: 0.01, offsetY: 0.02, down: 0.05 });
    });
});

describe("what a run came to", () => {
    const onTarget = [ARM.target[0], ARM.target[1]];
    /** A run as the watch sees it: per phase whether the object is off the table. */
    const watched = (seen) => {
        const watch = new TaskWatch();
        seen.forEach(([phase, offTable]) => watch.see(offTable, phase));
        return watch;
    };
    const carried = [["grasp", false], ["up", true], ["across", true], ["downToPlace", true]];

    test("there is no result while the arm is on its way", () => {
        expect(watched(carried).result("downToPlace", true, onTarget)).toBe(null);
    });

    test("placed: carried all the way and lying within the target", () => {
        const result = watched([...carried, ["release", false]]).result("done", false, [ARM.target[0] + 0.01, ARM.target[1]]);
        expect(result.outcome).toBe("placed");
        expect(result.distance).toBeCloseTo(0.01, 9);
    });

    test("beside: put down outside the target", () => {
        expect(watched(carried).result("done", false, [ARM.target[0] + ARM.targetRadius + 0.001, ARM.target[1]]).outcome).toBe("beside");
    });

    test("dropped: back on the table while the arm still carried it, wherever it lies", () => {
        expect(watched([["up", true], ["across", true], ["across", false], ["downToPlace", false]]).result("done", false, onTarget).outcome).toBe("dropped");
    });

    test("missed: it never left the table", () => {
        expect(watched([["up", false], ["across", false]]).result("done", false, [0, 0]).outcome).toBe("missed");
    });

    test("not released: still off the table at the end", () => {
        expect(watched(carried).result("done", true, onTarget).outcome).toBe("notReleased");
    });

    test("the arm stopped: on the table, or on the object", () => {
        expect(watched([]).result("stopped", false, [0, 0], "table").outcome).toBe("hitTable");
        expect(watched([]).result("stopped", false, [0, 0], "object").outcome).toBe("hitObject");
    });
});

describe("the whole pick and place with the example program", () => {
    test("a good run: the cube is carried to the target and put down on it", () => {
        const scene = new GripperScene(gripper());
        const end = runTask(scene);
        expect(end.phases).toEqual(["start", "down", "waitGrasp", "grasp", "up", "across", "downToPlace", "waitRelease", "release", "upToEnd", "done"]);
        expect(end.result.outcome).toBe("placed");
        expect(end.result.distance).toBeLessThan(0.002);
        expect(end.object.centre[1]).toBeCloseTo(0.02, 3);
        expect(end.wrist[1]).toBeCloseTo(ARM.startHeight, 6);
        expect(end.angles[0]).toBeCloseTo(0, 3);
    });

    test("the cube hangs in the gripper on the way, as high as the arm went up", () => {
        const scene = new GripperScene(gripper());
        const program = example();
        let state = scene.state();
        for (let step = 0; step < 60 * 20 && state.phase !== "downToPlace"; step++) {
            if (state.waiting && !scene.buttonDown()) {
                scene.press();
            }
            scene.setServos([program(scene), program(scene)]);
            scene.advance(STEP);
            state = scene.state();
        }
        expect(state.held).toBe(true);
        expect(state.object.centre[0]).toBeCloseTo(ARM.target[0], 2);
        expect(state.object.centre[1]).toBeCloseTo(0.02 + usualDown(gripper()), 3);
    });

    test.each([3, 4])("a good run with %i fingers", (fingers) => {
        const end = runTask(new GripperScene(gripper("parallel", fingers)));
        expect(end.result.outcome).toBe("placed");
        expect(end.result.distance).toBeLessThan(0.005);
    });

    test("the cube ends as far from the middle of the target as the gripper started from above the cube", () => {
        const end = runTask(new GripperScene(gripper(), { numbers: { offsetX: 0.01 } }));
        expect(end.result.outcome).toBe("placed");
        expect(end.result.distance).toBeGreaterThan(0.008);
        expect(end.result.distance).toBeLessThan(0.012);
    });

    test("a miss: the gripper starts beside the cube and closes on nothing", () => {
        const end = runTask(new GripperScene(gripper(), { numbers: { offsetY: 0.04 } }));
        expect(end.result.outcome).toBe("missed");
        expect(end.object.centre[0]).toBeCloseTo(0, 3);
        expect(end.result.distance).toBeCloseTo(Math.hypot(...ARM.target), 3);
    });

    test("a miss: the arm does not go down far enough", () => {
        expect(runTask(new GripperScene(gripper(), { numbers: { down: 0.05 } })).result.outcome).toBe("missed");
    });

    test("a miss: the program does not close the gripper", () => {
        expect(runTask(new GripperScene(gripper()), () => 0).result.outcome).toBe("missed");
    });

    test("a drop: the program opens the gripper on the way to the target", () => {
        const program = example();
        let letGo = false;
        const end = runTask(new GripperScene(gripper()), (scene, state) => {
            letGo = letGo || (state.phase === "across" && state.wrist[0] > ARM.target[0] / 2);
            const asked = program(scene);
            return letGo ? 0 : asked;
        });
        expect(end.result.outcome).toBe("dropped");
        // It lies on the table, between where it stood and the target.
        expect(end.object.centre[1]).toBeCloseTo(0.02, 3);
        expect(end.object.centre[0]).toBeGreaterThan(0.05);
        expect(end.object.centre[0]).toBeLessThan(0.12);
    });

    test("never released: the program keeps the gripper closed", () => {
        const end = runTask(new GripperScene(gripper()), (scene, state) => (state.phase === "start" || state.phase === "down" ? 0 : 180));
        expect(end.result.outcome).toBe("notReleased");
        expect(end.held).toBe(true);
    });

    test("too far down: the fingers reach the table and the arm stops there", () => {
        const scene = new GripperScene(gripper(), { numbers: { down: usualDown(gripper()) + 0.02 } });
        const end = runTask(scene);
        expect(end.result.outcome).toBe("hitTable");
        expect(end.phase).toBe("stopped");
        expect(end.wrist[1]).toBeLessThan(ARM.startHeight - usualDown(gripper()));
        // It stays where it stopped, and the button does nothing any more.
        expect(scene.press()).toBe(false);
        scene.advance(1);
        expect(scene.state().wrist).toEqual(end.wrist);
    });

    test("an open finger that comes down on the cube: the arm feels it and stops, and the cube stays where it is", () => {
        const end = runTask(new GripperScene(gripper(), { numbers: { offsetX: 0.035 } }));
        expect(end.result.outcome).toBe("hitObject");
        expect(Math.hypot(end.object.centre[0], end.object.centre[2])).toBeLessThan(0.003);
        expect(end.object.centre[1]).toBeCloseTo(0.02, 3);
    });

    test("the arm does not go on before the button is pressed", () => {
        const scene = new GripperScene(gripper());
        const end = runTask(scene, example(), { never: "release", most: 20 });
        expect(end.result).toBe(null);
        expect(end.waiting).toBe("release");
        expect(end.held).toBe(false); // the cube stands on the table again, still in the gripper
        expect(end.angles[0]).toBeGreaterThan(60);
    });

    test("the button can only be pressed while the arm waits, and the program sees a press for a short time", () => {
        const scene = new GripperScene(gripper());
        expect(scene.press()).toBe(false);
        expect(scene.buttonDown()).toBe(false);
        while (!scene.state().waiting) {
            scene.advance(STEP);
        }
        expect(scene.press()).toBe(true);
        expect(scene.buttonDown()).toBe(true);
        scene.advance(ARM.press - 0.05);
        expect(scene.buttonDown()).toBe(true);
        scene.advance(0.1);
        expect(scene.buttonDown()).toBe(false);
        expect(scene.state().phase).toBe("grasp");
    });

    test("a heavy cube of 300 g is carried too", () => {
        const heavy = { ...CUBE, material: { ...CUBE.material, mass: 0.3 } };
        expect(runTask(new GripperScene(gripper("parallel", 2, "plain"), { object: heavy })).result.outcome).toBe("placed");
    });

    test("the same run twice ends at exactly the same numbers", () => {
        const once = () => {
            const scene = new GripperScene(gripper("flexible", 3));
            return JSON.stringify([runTask(scene), scene.gripper.torques()]);
        };
        expect(once()).toBe(once());
    });

    test("advances in whole steps of the physics, whatever the length of a frame", () => {
        const inOne = new GripperScene(gripper()), inMany = new GripperScene(gripper());
        inOne.advance(2.5);
        for (let frame = 0; frame < 500; frame++) {
            inMany.advance(0.005);
        }
        expect(JSON.stringify(inMany.state())).toBe(JSON.stringify(inOne.state()));
        expect(inOne.state().phase).toBe("waitGrasp");
    });
});
