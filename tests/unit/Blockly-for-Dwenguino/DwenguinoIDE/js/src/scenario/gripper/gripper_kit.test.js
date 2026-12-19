// The grippers of the Grip->IT kit (A17.2): the formulas of the two mechanisms against the parts
// as the building instructions place them, the model file, and the scenario's settings.
import { beforeAll, describe, expect, test } from "@jest/globals";
import { readFileSync, statSync } from "node:fs";
import {
    ARM_LENGTH, CAD_AT, CLOSED_AT, DEFAULT_GRIPPER, FINGER_COUNTS, KIT, MECHANISMS, contactBoxes, fingerFrame, fingerGroups, fingerPose, followServo,
    gripperFrom, gripperPose, multiply, padDistance, reachable, transform,
} from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/gripper_kit.ts";
import { KIT_BOXES, KIT_MESHES, LINKAGE_CAD, ROTATIONAL_CAD } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/kit_geometry.ts";
import { parseKitModel } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/kit_model.ts";
import GripperScenario from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/gripper_scenario.ts";

const MODEL = "Blockly-for-Dwenguino/DwenguinoIDE/models/gripper_kit.glb";
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const near = (a, b, digits = 6) => a.forEach((value, k) => expect(value).toBeCloseTo(b[k], digits));
const between = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe("the parallelogram as the building instructions have it", () => {
    test("its arms are 30 mm between their axes, and equal and parallel", () => {
        expect(ARM_LENGTH).toBeCloseTo(0.03, 4);
        expect(between(LINKAGE_CAD.linkOnBase, LINKAGE_CAD.linkOnCarrier)).toBeCloseTo(ARM_LENGTH, 4);
        expect(LINKAGE_CAD.armOnCarrier[0] - LINKAGE_CAD.armOnBase[0]).toBeCloseTo(LINKAGE_CAD.linkOnCarrier[0] - LINKAGE_CAD.linkOnBase[0], 4);
        expect(LINKAGE_CAD.armOnCarrier[1] - LINKAGE_CAD.armOnBase[1]).toBeCloseTo(LINKAGE_CAD.linkOnCarrier[1] - LINKAGE_CAD.linkOnBase[1], 4);
    });

    test("at the angle of the building instructions every part is where they put it", () => {
        const pose = fingerPose("parallel", CAD_AT.parallel);
        for (const group of ["linkage.arm", "linkage.link", "linkage.gear", "linkage.carrier", "base"]) {
            near(pose.groups[group], IDENTITY);
        }
        near(pose.groups.tip, LINKAGE_CAD.tip);
    });

    test("the gears mesh: their axes are half the sum of their pitch circles apart", () => {
        // Module 1: a gear's pitch circle is as many millimetres across as it has teeth.
        const { servoTeeth, armTeeth } = KIT.parallel;
        expect(between(LINKAGE_CAD.gear, LINKAGE_CAD.armOnBase)).toBeCloseTo((servoTeeth + armTeeth) / 2000, 3);
    });
});

describe("the parallelogram at every servo angle", () => {
    const angles = [0, 20, 45, 90, 120, CLOSED_AT.parallel];

    test("the arms keep their length and the finger does not turn", () => {
        for (const angle of angles) {
            const { groups } = fingerPose("parallel", angle);
            const arm = transform(groups["linkage.arm"], [...LINKAGE_CAD.armOnCarrier, 0]);
            const link = transform(groups["linkage.link"], [...LINKAGE_CAD.linkOnCarrier, 0]);
            const carrierArm = transform(groups["linkage.carrier"], [...LINKAGE_CAD.armOnCarrier, 0]);
            const carrierLink = transform(groups["linkage.carrier"], [...LINKAGE_CAD.linkOnCarrier, 0]);
            // The end of each arm is still on the carrier's axis for it.
            near(arm, carrierArm);
            // The second arm is measured from its own bolts: equal to the first within 0.05 mm.
            near(link, carrierLink, 4);
            expect(between(arm, LINKAGE_CAD.armOnBase)).toBeCloseTo(ARM_LENGTH, 6);
            // Only moved: the turning part of its matrix is that of no turn.
            near(groups["linkage.carrier"].slice(0, 12), IDENTITY.slice(0, 12));
        }
    });

    test("0 degrees is open, as in the kit's sketch: 79 mm between two pads", () => {
        expect(2 * padDistance("parallel", 0)).toBeGreaterThan(0.078);
        expect(2 * padDistance("parallel", 0)).toBeLessThan(0.081);
    });

    test("a larger angle closes, until the pads of two fingers meet", () => {
        let last = Infinity;
        for (const angle of angles) {
            const distance = padDistance("parallel", angle);
            expect(distance).toBeLessThan(last);
            last = distance;
        }
        expect(Math.abs(padDistance("parallel", CLOSED_AT.parallel))).toBeLessThan(0.001);
    });

    test("the servo's gear turns 16 teeth for every 10 of the arm's, the other way", () => {
        const turnOf = (matrix) => Math.atan2(matrix[1], matrix[0]) * 180 / Math.PI;
        const a = fingerPose("parallel", 30).groups, b = fingerPose("parallel", 50).groups;
        expect(turnOf(b["linkage.gear"]) - turnOf(a["linkage.gear"])).toBeCloseTo(20, 6);
        expect(turnOf(b["linkage.arm"]) - turnOf(a["linkage.arm"])).toBeCloseTo(-20 * 10 / 16, 6);
    });
});

describe("the rotating arm", () => {
    test("at the angle of the building instructions every part is where they put it", () => {
        const pose = fingerPose("rotating", CAD_AT.rotating);
        near(pose.groups["rotational.rotor"], IDENTITY);
        near(pose.groups["rotational.gear"], IDENTITY);
        near(pose.groups.tip, ROTATIONAL_CAD.tip);
    });

    test("the gears mesh", () => {
        const { servoTeeth, armTeeth } = KIT.rotating;
        expect(between(ROTATIONAL_CAD.gear, ROTATIONAL_CAD.rotorOnBase)).toBeCloseTo((servoTeeth + armTeeth) / 2000, 3);
    });

    test("the arm turns about its axis: every point of it keeps its distance to the axis", () => {
        const start = transform(ROTATIONAL_CAD.tip, [0, 0, 0]);
        for (const angle of [0, 20, 40, CLOSED_AT.rotating]) {
            const now = transform(fingerPose("rotating", angle).groups.tip, [0, 0, 0]);
            expect(between(now, ROTATIONAL_CAD.rotorOnBase)).toBeCloseTo(between(start, ROTATIONAL_CAD.rotorOnBase), 6);
            expect(now[2]).toBeCloseTo(start[2], 6);
        }
    });

    test("a larger angle closes, until the pads of two fingers meet", () => {
        expect(padDistance("rotating", 0)).toBeGreaterThan(0.05);
        expect(padDistance("rotating", 30)).toBeLessThan(padDistance("rotating", 0));
        expect(Math.abs(padDistance("rotating", CLOSED_AT.rotating))).toBeLessThan(0.002);
    });
});

describe("a servo", () => {
    test("cannot go past the stops of its mechanism", () => {
        for (const mechanism of MECHANISMS) {
            expect(reachable(mechanism, -20)).toBe(0);
            expect(reachable(mechanism, 180)).toBe(CLOSED_AT[mechanism]);
            expect(reachable(mechanism, NaN)).toBe(0);
            near(fingerPose(mechanism, 180).pad, fingerPose(mechanism, CLOSED_AT[mechanism]).pad);
        }
    });

    test("turns at its speed towards the angle that is asked", () => {
        // 600 degrees per second: 6 degrees in 10 ms.
        expect(followServo("parallel", 0, 90, 0.01)).toBeCloseTo(6, 6);
        expect(followServo("parallel", 88, 90, 0.01)).toBeCloseTo(90, 6);
        expect(followServo("parallel", 90, 0, 0.01)).toBeCloseTo(84, 6);
        expect(followServo("parallel", 100, 180, 10)).toBeCloseTo(CLOSED_AT.parallel, 6);
    });
});

describe("a gripper", () => {
    test("has its fingers spread evenly around its axis", () => {
        for (const count of FINGER_COUNTS) {
            const pads = [];
            for (let finger = 0; finger < count; finger++) {
                pads.push(transform(multiply(fingerFrame(finger, count), fingerPose("parallel", 40).groups.tip), [0, 0, 0]));
            }
            // Together they balance around the axis, each as far from it and as high.
            expect(pads.reduce((sum, pad) => sum + pad[0], 0)).toBeCloseTo(0, 6);
            expect(pads.reduce((sum, pad) => sum + pad[2], 0)).toBeCloseTo(0, 6);
            for (const pad of pads) {
                expect(Math.hypot(pad[0], pad[2])).toBeCloseTo(Math.hypot(pads[0][0], pads[0][2]), 6);
                expect(pad[1]).toBeCloseTo(pads[0][1], 6);
            }
        }
    });

    test("shows one plate and, per finger, the parts of its mechanism and fingertip", () => {
        const plain = gripperPose({ mechanism: "rotating", fingers: 3, fingertip: "plain" }, [0, 0, 0]);
        expect(plain.filter((part) => part.group === "plate")).toHaveLength(1);
        expect(plain.filter((part) => part.group === "rotational.rotor").map((part) => part.finger)).toEqual([0, 1, 2]);
        expect(plain.some((part) => part.group === "cap" || part.group.startsWith("linkage"))).toBe(false);
        expect(fingerGroups({ mechanism: "parallel", fingers: 2, fingertip: "sensor" })).toEqual(expect.arrayContaining(["linkage.arm", "sensor", "cap"]));
    });

    test("each finger follows its own servo", () => {
        const pose = gripperPose({ ...DEFAULT_GRIPPER, fingers: 2 }, [0, 90]);
        const carrier = pose.filter((part) => part.group === "linkage.carrier");
        expect(Math.hypot(carrier[0].matrix[12], carrier[0].matrix[14])).not.toBeCloseTo(Math.hypot(carrier[1].matrix[12], carrier[1].matrix[14]), 3);
    });

    test("has a box around every part that can touch something, and the boxes move with the parts", () => {
        const open = contactBoxes(DEFAULT_GRIPPER, [0, 0]), closed = contactBoxes(DEFAULT_GRIPPER, [120, 120]);
        expect(open.map((box) => box.part)).toEqual(expect.arrayContaining(["sensor_sleeve_v4_tpu_cover", "finger_extension_v3", "base_v5", "servo"]));
        const cap = (boxes) => boxes.find((box) => box.part === "sensor_sleeve_v4_tpu_cover" && box.finger === 0);
        expect(cap(closed).matrix[12]).toBeLessThan(cap(open).matrix[12] - 0.02);
        for (const box of open) {
            // No box is larger than the gripper or thinner than a printed wall.
            expect(Math.max(...box.half)).toBeLessThan(0.06);
            expect(Math.min(...box.half)).toBeGreaterThan(0.0005);
        }
    });

    test("from a project file: what is not valid becomes the default", () => {
        expect(gripperFrom("rotating", 3, "plain")).toEqual({ mechanism: "rotating", fingers: 3, fingertip: "plain" });
        expect(gripperFrom("magnet", 7, null)).toEqual(DEFAULT_GRIPPER);
        expect(gripperFrom(undefined, "3", {})).toEqual(DEFAULT_GRIPPER);
    });
});

describe("the model file", () => {
    let meshes;
    beforeAll(() => {
        const bytes = readFileSync(MODEL);
        meshes = parseKitModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    });

    test("is under 1 MB and holds exactly the meshes the measures name", () => {
        expect(statSync(MODEL).size).toBeLessThan(1024 * 1024);
        expect(meshes.map((mesh) => mesh.name).sort()).toEqual([...KIT_MESHES].sort());
    });

    test("has a mesh for every group a gripper shows, and a group for every box", () => {
        const groups = new Set(meshes.map((mesh) => mesh.name.slice(0, mesh.name.lastIndexOf("."))));
        for (const mechanism of MECHANISMS) {
            for (const group of ["plate", ...fingerGroups({ mechanism, fingers: 2, fingertip: "sensor" })]) {
                expect(groups.has(group)).toBe(true);
            }
        }
        for (const box of KIT_BOXES) {
            expect(groups.has(box.group)).toBe(true);
        }
    });

    test("its parts are the size of the kit, in metres, and its triangles point at its points", () => {
        for (const mesh of meshes) {
            let far = 0;
            for (const value of mesh.positions) {
                far = Math.max(far, Math.abs(value));
            }
            expect(far).toBeGreaterThan(0.004);
            expect(far).toBeLessThan(0.2);
            expect(mesh.indices.length % 3).toBe(0);
            expect(Math.max(...mesh.indices.subarray(0, 3000))).toBeLessThan(mesh.positions.length / 3);
        }
        // The plate is 7 to 10 cm across, around the gripper's axis.
        const plate = meshes.find((mesh) => mesh.name === "plate.green");
        let low = Infinity, high = -Infinity;
        for (let k = 0; k < plate.positions.length; k += 3) {
            low = Math.min(low, plate.positions[k]);
            high = Math.max(high, plate.positions[k]);
        }
        expect(high - low).toBeGreaterThan(0.07);
        expect(high - low).toBeLessThan(0.1);
        expect(Math.abs(high + low)).toBeLessThan(0.02);
    });

    test("other bytes are refused", () => {
        expect(() => parseKitModel(new ArrayBuffer(64))).toThrow();
    });
});

describe("the scenario", () => {
    const board = (angles) => ({ definition: { parts: { servos: angles.map((_, k) => `SERVO_${k + 1}`) } }, getServoAngle: (nr) => angles[nr - 1] ?? 0 });
    const scenario = () => {
        const made = new GripperScenario(null, "gripper");
        // Without a page there is no picture of the board to update.
        made.picture = { updateScenario() {}, resetScenario() {} };
        return made;
    };

    test("keeps the gripper that is built as settings of the project", () => {
        const made = scenario();
        expect(made.getSettings()).toEqual({ mechanism: "parallel", fingers: 2, fingertip: "sensor" });
        made.applySettings({ mechanism: "rotating", fingers: 4, fingertip: "plain" });
        expect(made.getSettings()).toEqual({ mechanism: "rotating", fingers: 4, fingertip: "plain" });
        made.applySettings({ mechanism: "x", fingers: 40 });
        expect(made.getSettings()).toEqual({ mechanism: "parallel", fingers: 2, fingertip: "sensor" });
    });

    test("its fingers follow the board's servos in simulated time, and open again at Stop", () => {
        const made = scenario();
        made.update(50, board([90, 30]));
        expect(made.getGripper().angles).toEqual([30, 30]);
        made.update(1000, board([90, 30]));
        expect(made.getGripper().angles).toEqual([90, 30]);
        made.reset(board([90, 30]));
        expect(made.getGripper().angles).toEqual([0, 0]);
    });

    test("with more fingers than servo connectors, fingers share a servo", () => {
        const made = scenario();
        made.applySettings({ mechanism: "parallel", fingers: 3, fingertip: "plain" });
        made.update(1000, board([40, 70]));
        expect(made.getGripper().angles).toEqual([40, 70, 40]);
    });
});
