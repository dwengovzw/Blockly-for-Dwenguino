// The grippers of the Grip->IT kit (A17.2, A17.3): the formulas of the mechanisms against the parts
// as the building instructions place them, the model file, and the scenario's settings.
import { beforeAll, describe, expect, test } from "@jest/globals";
import { readFileSync, statSync } from "node:fs";
import {
    ARM_LENGTH, CAD_AT, CLOSED_AT, DEFAULT_GRIPPER, FINGER_COUNTS, FLEXIBLE_HINGES, KIT, MECHANISMS, contactBoxes, fingerFrame, fingerGroups, fingerPose,
    flexiblePieces, gripperFrom, gripperPose, multiply, padDistance, reachable, transform,
} from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/gripper_kit.ts";
import { FLEXIBLE_CAD, KIT_BOXES, KIT_MESHES, LINKAGE_CAD, ROTATIONAL_CAD } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/kit_geometry.ts";
import { parseKitModel } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/kit_model.ts";
import GripperScenario, { BUTTON } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/gripper_scenario.ts";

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
        near(pose.groups["rotational.idler"], IDENTITY);
        near(pose.groups["rotational.gear"], IDENTITY);
        near(pose.groups.tip, ROTATIONAL_CAD.tip);
    });

    test("the large gear stands between the servo's gear and the arm's, and meshes with both", () => {
        const { servoTeeth, idlerTeeth, armTeeth } = KIT.rotating;
        expect(between(ROTATIONAL_CAD.gear, ROTATIONAL_CAD.idler)).toBeCloseTo((servoTeeth + idlerTeeth) / 2000, 4);
        expect(between(ROTATIONAL_CAD.idler, ROTATIONAL_CAD.rotorOnBase)).toBeCloseTo((idlerTeeth + armTeeth) / 2000, 4);
    });

    test("so the arm turns as far as the servo, the same way, and the large gear the other way", () => {
        const turnOf = (matrix) => Math.atan2(matrix[1], matrix[0]) * 180 / Math.PI;
        const pose = fingerPose("rotating", 20);
        expect(turnOf(pose.groups["rotational.rotor"])).toBeCloseTo(-20, 6);
        expect(turnOf(pose.groups["rotational.gear"])).toBeCloseTo(-20, 6);
        expect(turnOf(pose.groups["rotational.idler"])).toBeCloseTo((20 * 14) / 25, 6);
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
        expect(Math.abs(padDistance("rotating", CLOSED_AT.rotating))).toBeLessThan(0.0005);
        expect(CLOSED_AT.rotating).toBeGreaterThan(30);
        expect(CLOSED_AT.rotating).toBeLessThan(60);
    });
});

describe("the flexible rotating arm", () => {
    test("hangs on the arm's axis, leans outwards when open and closes until its tips meet", () => {
        const open = fingerPose("flexible", 0), closed = fingerPose("flexible", CLOSED_AT.flexible);
        near(transform(open.groups["flexible.rotor"], [0, 0, 0]).slice(0, 2), ROTATIONAL_CAD.rotorOnBase);
        // Its tip is below its axis and further out; closed, it is on the gripper's axis.
        expect(open.reach[1]).toBeLessThan(ROTATIONAL_CAD.rotorOnBase[1] - 0.06);
        expect(open.reach[0]).toBeGreaterThan(ROTATIONAL_CAD.rotorOnBase[0] + 0.03);
        expect(Math.abs(closed.reach[0])).toBeLessThan(0.0005);
        // Its inner wall faces the gripper's axis: the pad is nearer to it than the middle line of the finger.
        const middle = transform(open.groups["flexible.piece1"], [0, (FLEXIBLE_HINGES[1] + FLEXIBLE_HINGES[2]) / 2, 0]);
        expect(open.pad[0]).toBeLessThan(middle[0]);
    });

    test("is as long as its print file: 9 cm from its axis to its tip", () => {
        const pose = fingerPose("flexible", 10);
        expect(between(pose.reach, ROTATIONAL_CAD.rotorOnBase)).toBeCloseTo(Math.hypot(FLEXIBLE_CAD.tip, FLEXIBLE_CAD.halfWidthTip), 5);
        expect(FLEXIBLE_CAD.tip).toBeGreaterThan(0.085);
        expect(FLEXIBLE_CAD.tip).toBeLessThan(0.095);
    });

    test("bends at two places: pushed out there, its tip moves out, and its top turns back in", () => {
        const straight = fingerPose("flexible", 20), bent = fingerPose("flexible", 20, [0.2, 0.1]);
        expect(bent.reach[0]).toBeGreaterThan(straight.reach[0] + 0.005);
        // Its pieces stay joined: each turns about a point of the piece before.
        const pieces = flexiblePieces([0.2, 0.1]);
        near(transform(pieces[0], [0, FLEXIBLE_HINGES[0], 0]), [0, FLEXIBLE_HINGES[0], 0]);
        near(transform(pieces[1], [0, FLEXIBLE_HINGES[1], 0]), transform(pieces[0], [0, FLEXIBLE_HINGES[1], 0]));
        near(transform(pieces[2], [0, FLEXIBLE_HINGES[2], 0]), transform(pieces[1], [0, FLEXIBLE_HINGES[2], 0]));
        // The top piece is turned back by what the two below it are bent (the ribs of the finger).
        const turnOf = (matrix) => Math.atan2(matrix[1], matrix[0]);
        expect(turnOf(pieces[1])).toBeCloseTo(0.3, 6);
        expect(turnOf(pieces[2])).toBeCloseTo(0.3 - KIT.flexible.wrap * 0.3, 6);
        // Not bent, it is the straight finger of the print file.
        flexiblePieces([]).forEach((piece) => near(piece, IDENTITY));
    });

    test("has no tip of its own, and a block for its gear and for each of its three pieces", () => {
        const config = { mechanism: "flexible", fingers: 2, fingertip: "sensor" };
        expect(fingerGroups(config)).not.toEqual(expect.arrayContaining(["tip"]));
        const parts = contactBoxes(config, [0, 0]).filter((box) => box.finger === 0).map((box) => box.part);
        expect(parts).toEqual(expect.arrayContaining(["flexible_arm_block", "flexible_arm_piece_1", "flexible_arm_piece_2", "flexible_arm_piece_3", "base_v5"]));
        expect(parts).not.toContain("finger_extension_v3");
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
            // The pieces of the flexible finger are drawn as one finger: they have no mesh of their own.
            for (const group of ["plate", ...fingerGroups({ mechanism, fingers: 2, fingertip: "sensor" })].filter((name) => !name.startsWith("flexible.piece"))) {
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
    /** A board with these servo angles; `pins` keeps what the scenario puts on its pins. */
    const board = (angles, pins = {}) => ({
        definition: { parts: { servos: angles.map((_, k) => `SERVO_${k + 1}`) } },
        getServoAngle: (nr) => angles[nr - 1] ?? 0,
        setInput: (name, value) => { pins[name] = value; },
    });
    const scenario = () => {
        const made = new GripperScenario(null, "gripper");
        // Without a page there is no picture of the board to update.
        made.picture = { updateScenario() {}, resetScenario() {}, setIsSimulationRunning() {}, setIsSimulationPaused() {} };
        return made;
    };

    test("keeps the gripper that is built as settings of the project", () => {
        const made = scenario();
        expect(made.getSettings()).toEqual({ mechanism: "parallel", fingers: 2, fingertip: "sensor", offsetX: 0, offsetY: 0, signal: "button", object: "cube" });
        made.applySettings({ mechanism: "rotating", fingers: 4, fingertip: "plain" });
        expect(made.getSettings()).toEqual({ mechanism: "rotating", fingers: 4, fingertip: "plain", offsetX: 0, offsetY: 0, signal: "button", object: "cube" });
        made.applySettings({ mechanism: "x", fingers: 40 });
        expect(made.getSettings()).toEqual({ mechanism: "parallel", fingers: 2, fingertip: "sensor", offsetX: 0, offsetY: 0, signal: "button", object: "cube" });
    });

    test("keeps the three numbers of the task as settings too, in whole millimetres and within their limits", () => {
        const made = scenario();
        made.applySettings({ mechanism: "parallel", fingers: 2, fingertip: "sensor", offsetX: 12.4, offsetY: -500, down: 80 });
        expect(made.getSettings()).toEqual({ mechanism: "parallel", fingers: 2, fingertip: "sensor", offsetX: 12, offsetY: -40, down: 80, signal: "button", object: "cube" });
        const now = made.getGripper();
        near(now.wrist, [0.012, 0.25, -0.04], 9);
        // Without a distance down, it is what is usual for the gripper that is built.
        made.applySettings({ mechanism: "flexible", fingers: 2, offsetX: "a" });
        expect(made.getSettings()).toEqual({ mechanism: "flexible", fingers: 2, fingertip: "sensor", offsetX: 0, offsetY: 0, signal: "button", object: "cube" });
    });

    test("its fingers follow the board's servos in simulated time, and open again at Stop", () => {
        const made = scenario();
        const run = (seconds, angles) => {
            for (let frame = 0; frame < seconds * 50; frame++) {
                made.update(20, board(angles));
            }
        };
        // 600 degrees per second: 10 degrees in the one step of the physics (1/60 s) that fits in 20 ms.
        run(0.02, [40, 20]);
        near(made.getGripper().angles, [10, 10], 3);
        run(0.5, [40, 20]);
        near(made.getGripper().angles, [40, 20], 3);
        made.reset(board([40, 20]));
        expect(made.getGripper().angles).toEqual([0, 0]);
    });

    test("with more fingers than servo connectors, fingers share a servo", () => {
        const made = scenario();
        made.applySettings({ mechanism: "parallel", fingers: 3, fingertip: "plain" });
        for (let frame = 0; frame < 25; frame++) {
            made.update(20, board([40, 20]));
        }
        near(made.getGripper().angles, [40, 20, 40], 3);
    });

    test("the arm waits for the button, which the program reads on its pin; the run ends with a result, and Stop puts everything back", () => {
        const made = scenario();
        const pins = {};
        made.setRunState("running");
        let closed = false, was = false, presses = 0;
        const phases = new Set();
        for (let frame = 0; frame < 50 * 20 && !made.getGripper().result; frame++) {
            // The program: a press of the button closes the gripper, the next one opens it.
            const down = pins[BUTTON.pin] === BUTTON.pressed;
            closed = down && !was ? !closed : closed;
            was = down;
            made.update(20, board(closed ? [180, 180] : [0, 0], pins));
            const now = made.getGripper();
            phases.add(now.phase);
            if (now.waiting && pins[BUTTON.pin] === BUTTON.released) {
                made.pressButton();
                presses++;
            }
        }
        expect(presses).toBe(2);
        expect(phases.has("across")).toBe(true);
        expect(made.getGripper().result.outcome).toBe("placed");
        expect(pins[BUTTON.pin]).toBe(BUTTON.released);
        made.reset(board([180, 180], pins));
        const again = made.getGripper();
        expect(again.phase).toBe("start");
        expect(again.result).toBe(null);
        near(again.object.centre, [0, 0.02, 0], 9);
        near(again.wrist, [0, 0.25, 0], 9);
    });

    test("with the arm's commands over Bluetooth, a program that asks the gripper picks and places without the button", async () => {
        const made = scenario();
        made.applySettings({ mechanism: "parallel", fingers: 2, fingertip: "sensor", signal: "bluetooth" });
        expect(made.getSettings().signal).toBe("bluetooth");
        made.applySettings({ ...made.getSettings(), signal: "radio" });
        expect(made.getSettings().signal).toBe("button");
        made.applySettings({ ...made.getSettings(), signal: "bluetooth" });
        const { default: module } = await import("../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/index.ts");
        const program = module.functions(made, board([0, 0]));
        made.setRunState("running");
        let pressed = 0, most = 0;
        for (let frame = 0; frame < 50 * 20 && !made.getGripper().result; frame++) {
            const angle = program.gripperCloseAsked() ? 180 : 0;
            made.update(20, board([angle, angle]));
            pressed = Math.max(pressed, program.gripperPressure());
            most = Math.max(most, program.gripperDistance());
        }
        expect(made.getGripper().result.outcome).toBe("placed");
        expect(pressed).toBeGreaterThan(1500);
        expect(most).toBeGreaterThan(70);
    });

    test("the button does nothing while the simulation does not run, or while the arm moves", () => {
        const made = scenario();
        const pins = {};
        made.pressButton();
        made.setRunState("running");
        made.pressButton();
        for (let frame = 0; frame < 50; frame++) {
            made.update(20, board([0, 0], pins));
        }
        expect(pins[BUTTON.pin]).toBe(BUTTON.released);
        expect(made.getGripper().phase).toBe("down");
    });

    test("at a high speed of the simulator the scene falls behind instead of working through it all", () => {
        const made = scenario();
        made.update(5000, board([70, 70]));
        // A tenth of a second at most: the servos are not there yet.
        expect(made.getGripper().angles[0]).toBeCloseTo(60, 3);
    });
});
