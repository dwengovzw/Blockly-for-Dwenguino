// The sensor module of the first finger and the arm's commands over Bluetooth (A17.5): what a
// program can ask of the gripper scenario.
import { describe, expect, test } from "@jest/globals";
import GripperScene from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/gripper_scene.ts";
import { ArmMotion } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/pick_place.ts";
import { SENSOR, axesOf, distanceSeen, pressureRaw, sightTo } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/sensors.ts";

const gripper = (mechanism = "parallel", fingers = 2, fingertip = "sensor") => ({ mechanism, fingers, fingertip });
const STEP = 1 / 60;
const STRAIGHT = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

describe("the pressure sensor", () => {
    test("gives 0 without a force, 4095 from its full force on, and in between in proportion", () => {
        expect(pressureRaw(0)).toBe(0);
        expect(pressureRaw(-3)).toBe(0);
        expect(pressureRaw(NaN)).toBe(0);
        expect(pressureRaw(SENSOR.fullForce / 2)).toBe(2048);
        expect(pressureRaw(SENSOR.fullForce)).toBe(4095);
        expect(pressureRaw(10 * SENSOR.fullForce)).toBe(4095);
    });
});

describe("the distance sensor", () => {
    const box = { centre: [0.1, 0, 0], half: [0.02, 0.02, 0.02], axes: STRAIGHT };

    test("sees the face of a box in front of it", () => {
        expect(sightTo([0, 0, 0], [1, 0, 0], box)).toBeCloseTo(0.08, 9);
        expect(distanceSeen([0, 0, 0], [1, 0, 0], [box])).toBe(80);
    });

    test("does not see a box beside its line of sight, or behind it", () => {
        expect(sightTo([0, 0.03, 0], [1, 0, 0], box)).toBe(null);
        expect(sightTo([0, 0, 0], [-1, 0, 0], box)).toBe(null);
        expect(distanceSeen([0, 0.03, 0], [1, 0, 0], [box])).toBe(SENSOR.farthest);
    });

    test("sees the nearest of several, and a turned box at its corner", () => {
        const far = { centre: [0.3, 0, 0], half: [0.02, 0.02, 0.02], axes: STRAIGHT };
        expect(distanceSeen([0, 0, 0], [1, 0, 0], [far, box])).toBe(80);
        // Turned 45 degrees about the vertical: its corner points at the sensor.
        const turned = { ...box, axes: axesOf([0, Math.sin(Math.PI / 8), 0, Math.cos(Math.PI / 8)]) };
        expect(sightTo([0, 0, 0], [1, 0, 0], turned)).toBeCloseTo(0.1 - 0.02 * Math.SQRT2, 9);
    });

    test("inside a box it gives 0", () => {
        expect(distanceSeen([0.1, 0, 0], [1, 0, 0], [box])).toBe(0);
    });
});

describe("an arm that sends its commands itself", () => {
    test("does not wait: it asks to close at the object and to open at the target", () => {
        const arm = new ArmMotion({ offsetX: 0, offsetY: 0, down: 0.09 }, false);
        const asked = [];
        for (let step = 0; step < 60 * 30 && arm.phase !== "done"; step++) {
            arm.step(STEP, false);
            expect(arm.waiting()).toBe(null);
            if (asked[asked.length - 1]?.[1] !== arm.wantsClosed()) {
                asked.push([arm.phase, arm.wantsClosed()]);
            }
        }
        expect(arm.phase).toBe("done");
        expect(asked).toEqual([["start", false], ["grasp", true], ["release", false]]);
    });
});

describe("the scene, as a program reads it", () => {
    /** The example program of the gripper blocks: closed while the arm asks for it. */
    const run = (scene, most = 20) => {
        const seen = [];
        for (let time = 0; time < most && !scene.state().result; time += STEP) {
            scene.setServos(new Array(scene.config.fingers).fill(scene.closeAsked() ? 180 : 0));
            scene.advance(STEP);
            const state = scene.state();
            seen.push({ phase: state.phase, pressure: state.pressure, distance: state.distance, closeAsked: state.closeAsked });
        }
        return { end: scene.state(), seen };
    };
    const during = (seen, phase) => seen.filter((moment) => moment.phase === phase);

    test("with the arm's commands the whole pick and place runs without anyone pressing a button", () => {
        const scene = new GripperScene(gripper(), { signal: "bluetooth" });
        expect(scene.press()).toBe(false);
        const { end, seen } = run(scene);
        expect(end.result.outcome).toBe("placed");
        expect(end.result.distance).toBeLessThan(0.002);
        expect(during(seen, "down").every((moment) => !moment.closeAsked)).toBe(true);
        expect(during(seen, "across").every((moment) => moment.closeAsked)).toBe(true);
        expect(during(seen, "upToEnd").every((moment) => !moment.closeAsked)).toBe(true);
    });

    test("an arm that waits for the button never asks anything", () => {
        const scene = new GripperScene(gripper());
        scene.advance(3);
        expect(scene.state().phase).toBe("waitGrasp");
        expect(scene.closeAsked()).toBe(false);
        scene.press();
        scene.advance(0.5);
        expect(scene.closeAsked()).toBe(false);
    });

    test("the pressure is 0 while the fingers are free and steady while they hold the cube", () => {
        const { seen } = run(new GripperScene(gripper(), { signal: "bluetooth" }));
        expect(during(seen, "down").every((moment) => moment.pressure === 0)).toBe(true);
        const held = during(seen, "across").map((moment) => moment.pressure);
        // The servo's torque on the cap: about 10 N, half of the sensor's range.
        expect(Math.min(...held)).toBeGreaterThan(1500);
        expect(Math.max(...held)).toBeLessThan(3000);
        expect(Math.max(...held) - Math.min(...held)).toBeLessThan(100);
        expect(during(seen, "upToEnd").slice(-10).every((moment) => moment.pressure === 0)).toBe(true);
    });

    test("the weak rotating arm presses much less", () => {
        const { seen } = run(new GripperScene(gripper("rotating"), { signal: "bluetooth" }));
        const held = during(seen, "across").map((moment) => moment.pressure);
        expect(Math.max(...held)).toBeLessThan(800);
        expect(Math.min(...held)).toBeGreaterThan(100);
    });

    test("the distance is the opening while the fingers are open and nearly 0 on the cube", () => {
        const { seen } = run(new GripperScene(gripper(), { signal: "bluetooth" }));
        // Open: the cap of the opposite finger, 79.6 mm away less what the caps stand out.
        for (const moment of during(seen, "start")) {
            expect(moment.distance).toBeGreaterThan(70);
            expect(moment.distance).toBeLessThan(80);
        }
        expect(during(seen, "across").every((moment) => moment.distance <= 2)).toBe(true);
    });

    test("with three fingers the sensor looks between the other two, at the cube", () => {
        const scene = new GripperScene(gripper("parallel", 3));
        // Open and high above the cube: nothing in front of it.
        expect(scene.distance()).toBe(SENSOR.farthest);
        const { seen } = run(new GripperScene(gripper("parallel", 3), { signal: "bluetooth" }));
        expect(during(seen, "across").every((moment) => moment.distance <= 3)).toBe(true);
    });

    test("without the sensor module, and on the flexible arm, both sensors give nothing", () => {
        for (const config of [gripper("parallel", 2, "plain"), gripper("flexible")]) {
            const { seen } = run(new GripperScene(config, { signal: "bluetooth" }));
            expect(seen.every((moment) => moment.pressure === 0 && moment.distance === SENSOR.farthest)).toBe(true);
        }
    });
});
