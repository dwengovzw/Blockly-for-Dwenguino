// The pane for pupils (A17.7): the last run kept to look back at, the example programs, and what
// the scenario gives for it without a page.
import { describe, expect, test } from "@jest/globals";
import fs from "node:fs";
import GripperScene from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/gripper_scene.ts";
import { REPLAY, Recording } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/replay.ts";
import { EXAMPLES } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/examples.ts";
import GripperScenario from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/gripper_scenario.ts";

const STEP = 1 / 60;
const PARALLEL = { mechanism: "parallel", fingers: 2, fingertip: "sensor" };

/** A whole run with the arm's own commands, offered to a recording at every step. */
const recorded = (object) => {
    const scene = new GripperScene(PARALLEL, { object, signal: "bluetooth" });
    const recording = new Recording();
    let steps = 0;
    for (let time = STEP; time < 20 && !recording.complete; time += STEP) {
        // Firm for the cube, gentle for the sponge.
        const angle = scene.closeAsked() ? (object === "cube" ? 180 : 75) : 0;
        scene.setServos([angle, angle]);
        scene.advance(STEP);
        recording.add(time, scene.state());
        steps++;
    }
    return { scene, recording, steps };
};

describe("the last run, kept to look back at", () => {
    test("keeps a moment every thirtieth of a second up to the result, and nothing after it", () => {
        const { scene, recording, steps } = recorded("cube");
        expect(recording.complete).toBe(true);
        // Every second step of the physics.
        expect(recording.length).toBeGreaterThan(steps / 2 - 2);
        expect(recording.length).toBeLessThan(steps / 2 + 3);
        const first = recording.at(0), last = recording.at(recording.length - 1);
        expect(first.time).toBeCloseTo(STEP, 9);
        expect(first.state.phase).toBe("start");
        expect(last.state.result.outcome).toBe("placed");
        const kept = recording.length;
        scene.advance(STEP);
        recording.add(99, scene.state());
        expect(recording.length).toBe(kept);
        // Times go up.
        for (let k = 1; k < kept; k++) {
            expect(recording.at(k).time).toBeGreaterThan(recording.at(k - 1).time);
        }
    });

    test("a moment stays as it was, also the points of a soft object", () => {
        const { scene, recording } = recorded("sponge");
        const carried = Array.from({ length: recording.length }, (_, k) => recording.at(k)).find((moment) => moment.state.phase === "across");
        expect(carried.state.held).toBe(true);
        expect(carried.state.object.centre[1]).toBeGreaterThan(0.1);
        const points = carried.state.object.points;
        expect(points).toBeInstanceOf(Float32Array);
        // The sponge is back on the table by now, but not in the moment that was kept.
        expect(scene.state().object.centre[1]).toBeLessThan(0.05);
        let highest = 0;
        for (let k = 1; k < points.length; k += 3) {
            highest = Math.max(highest, points[k]);
        }
        expect(highest).toBeGreaterThan(0.1);
        expect(carried.state.object.skin.triangles.length).toBeGreaterThan(0);
    });

    test("asks for a moment outside the run give the nearest one, and an empty recording gives none", () => {
        const empty = new Recording();
        expect(empty.at(0)).toBe(null);
        expect(empty.complete).toBe(false);
        const { recording } = recorded("cube");
        expect(recording.at(-5)).toBe(recording.at(0));
        expect(recording.at(1e9)).toBe(recording.at(recording.length - 1));
        expect(recording.at(NaN)).toBe(recording.at(0));
    });

    test("a run that never ends is kept up to a limit, with room for its result", () => {
        const scene = new GripperScene(PARALLEL);
        const recording = new Recording();
        const state = scene.state();
        for (let k = 0; k < REPLAY.most + 500; k++) {
            recording.add(k * REPLAY.every, state);
        }
        expect(recording.length).toBe(REPLAY.most - 1);
        recording.add(1e6, { ...state, result: { outcome: "missed", distance: 0 } });
        expect(recording.length).toBe(REPLAY.most);
        expect(recording.complete).toBe(true);
    });
});

describe("the example programs", () => {
    const fixture = (name) => fs.readFileSync(`tests/fixtures/block_programs/${name}.xml`, "utf8").trim();

    test("are the programs whose C++ the generator snapshots hold", () => {
        expect(EXAMPLES.button).toBe(fixture("gripper_button"));
        expect(EXAMPLES.bluetooth).toBe(fixture("gripper_arm_commands"));
    });
});

describe("the scenario, for the pupil's pane", () => {
    globalThis.DwengoUI = globalThis.DwengoUI ?? { t: (id) => id };
    const board = (angles, pins = {}) => ({
        definition: { parts: { servos: [{}, {}] } },
        getServoAngle: (servo) => angles[servo - 1] ?? 0,
        setInput: (pin, value) => { pins[pin] = value; },
    });
    const scenario = () => {
        const made = new GripperScenario(null, "gripper");
        made.picture = { updateScenario() {}, resetScenario() {}, setIsSimulationRunning() {}, setIsSimulationPaused() {} };
        made.applySettings({ ...made.getSettings(), signal: "bluetooth" });
        return made;
    };
    const run = (made, seconds = 20) => {
        made.setRunState("running");
        for (let frame = 0; frame < 50 * seconds && !made.getGripper().result; frame++) {
            const angle = made.armAsksClose() ? 180 : 0;
            made.update(20, board([angle, angle]));
        }
    };

    test("keeps the last run through Stop, and forgets it at the next Start and when another gripper is built", () => {
        const made = scenario();
        expect(made.getReplay()).toEqual({ moments: 0, complete: false, lookingAt: null });
        run(made);
        const kept = made.getReplay();
        expect(kept.complete).toBe(true);
        expect(kept.moments).toBeGreaterThan(200);
        made.setRunState("stopped");
        made.reset(board([0, 0]));
        expect(made.getReplay().moments).toBe(kept.moments);
        // A pause and going on is the same run.
        run(made, 1);
        expect(made.getReplay().moments).toBeGreaterThan(20);
        expect(made.getReplay().moments).toBeLessThan(40);
        made.setRunState("paused");
        made.setRunState("running");
        expect(made.getReplay().moments).toBeGreaterThan(20);
        made.applySettings({ ...made.getSettings(), fingers: 3 });
        expect(made.getReplay().moments).toBe(0);
    });

    test("looking back shows a moment of the run and leaves the scene as it is; a change of the run's state ends it", () => {
        const made = scenario();
        run(made);
        made.setRunState("stopped");
        made.reset(board([0, 0]));
        made.lookBack(1e9);
        const last = made.getReplay().moments - 1;
        expect(made.getReplay().lookingAt).toBe(last);
        expect(made.getGripper().phase).toBe("start");
        made.lookBack(-3);
        expect(made.getReplay().lookingAt).toBe(0);
        made.lookBack(null);
        expect(made.getReplay().lookingAt).toBe(null);
        made.lookBack(10);
        made.setRunState("running");
        expect(made.getReplay().lookingAt).toBe(null);
    });

    test("without a picture on the page there is no picture for the project's sheet", async () => {
        expect(await scenario().getPicture()).toBe(null);
    });
});
