/**
 * The grippers of the Grip->IT kit as data and formulas (REFACTORING_PLAN.md A17.2): which
 * grippers can be built, and where every part of one is for the angles of its servos. Without
 * the DOM and without three.js, so that the physics and the tests use the same numbers as the view.
 *
 * A gripper is a connection plate with two to four fingers, spread evenly around its axis. Each
 * finger has its own servo and one of two mechanisms:
 * - the parallelogram: two equal arms carry the finger, which stays parallel to itself;
 * - the rotating arm: one arm on a large gear swings the finger in.
 * The tip of a finger is plain, or carries the sensor module with its soft cap.
 *
 * Frames (as tools/gripper_kit/convert.mjs, which measured the parts): metres; the gripper hangs
 * down; its origin is on its axis, on the plate's face that carries the fingers; y points up to
 * the wrist. Finger 0 lies along +x and its parts turn about axes along z; the other fingers are
 * finger 0 turned about y. Matrices are 4x4 by columns, as three.js has them.
 */
import { KIT_BOXES, LINKAGE_CAD, PAD_IN_TIP, ROTATIONAL_CAD } from "./kit_geometry.ts";

export type Mechanism = "parallel" | "rotating";
export type Fingertip = "plain" | "sensor";

export interface GripperConfig {
    mechanism: Mechanism;
    /** 2, 3 or 4: what the connection plate takes. */
    fingers: number;
    fingertip: Fingertip;
}

export const MECHANISMS: Mechanism[] = ["parallel", "rotating"];
export const FINGERTIPS: Fingertip[] = ["plain", "sensor"];
export const FINGER_COUNTS = [2, 3, 4];
export const DEFAULT_GRIPPER: GripperConfig = { mechanism: "parallel", fingers: 2, fingertip: "sensor" };

/** A gripper from values that come from a project file: what is not valid becomes the default. */
export function gripperFrom(mechanism: unknown, fingers: unknown, fingertip: unknown): GripperConfig {
    return {
        mechanism: MECHANISMS.includes(mechanism as Mechanism) ? (mechanism as Mechanism) : DEFAULT_GRIPPER.mechanism,
        fingers: FINGER_COUNTS.includes(fingers as number) ? (fingers as number) : DEFAULT_GRIPPER.fingers,
        fingertip: FINGERTIPS.includes(fingertip as Fingertip) ? (fingertip as Fingertip) : DEFAULT_GRIPPER.fingertip,
    };
}

export type Mat4 = number[];

const DEGREES = Math.PI / 180;

/**
 * The numbers of the two mechanisms that are not measured from the parts. 0 degrees on the servo
 * is fully open and a larger angle closes, as in the kit's example sketch
 * (`parallel_gripper_servo`): to be corrected here after a test on the real kit.
 */
export const KIT = {
    parallel: {
        /** The teeth of the servo's gear and of the arm's gear. */
        servoTeeth: 10,
        armTeeth: 16,
        /** The arm's angle when open and when closed, as the sketch measures it: from the direction to the gripper's axis. */
        openAngle: 154.2,
        closedAngle: 65.4,
    },
    rotating: {
        servoTeeth: 14,
        armTeeth: 25,
        /**
         * How far the arm is turned from where it stands in the building instructions (degrees):
         * outwards when open, inwards when closed. Open is taken as the building instructions show
         * it (a guess); closed is where the pads of two fingers meet on the axis.
         */
        openTurn: 0,
        closedTurn: 38,
    },
    /** An MG90s without load: 0.1 s for 60 degrees at 4.8 V (its data sheet). */
    servoSpeed: 600,
    /** The largest angle a servo is sent to. */
    servoMost: 180,
};

// ---------- matrices ----------

const IDENTITY: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

export function multiply(a: Mat4, b: Mat4): Mat4 {
    const out = new Array(16).fill(0);
    for (let column = 0; column < 4; column++) {
        for (let row = 0; row < 4; row++) {
            for (let k = 0; k < 4; k++) {
                out[4 * column + row] += a[4 * k + row] * b[4 * column + k];
            }
        }
    }
    return out;
}

export function transform(matrix: Mat4, point: number[]): number[] {
    return [0, 1, 2].map((row) => matrix[row] * point[0] + matrix[4 + row] * point[1] + matrix[8 + row] * point[2] + matrix[12 + row]);
}

/** A turn about a line along z through (x, y), anticlockwise seen from +z. */
function turnAbout(point: number[], degrees: number): Mat4 {
    const c = Math.cos(degrees * DEGREES), s = Math.sin(degrees * DEGREES);
    const [x, y] = point;
    return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, x - c * x + s * y, y - s * x - c * y, 0, 1];
}

function shift(x: number, y: number): Mat4 {
    return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, 0, 1];
}

/** The frame of finger `index` of `count` in the gripper's frame: finger 0 turned about the axis. */
export function fingerFrame(index: number, count: number): Mat4 {
    const angle = (2 * Math.PI * index) / count;
    const c = Math.cos(angle), s = Math.sin(angle);
    return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
}

// ---------- the mechanisms ----------

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, Number.isFinite(value) ? value : low));

const LINKAGE_ARM = [LINKAGE_CAD.armOnCarrier[0] - LINKAGE_CAD.armOnBase[0], LINKAGE_CAD.armOnCarrier[1] - LINKAGE_CAD.armOnBase[1]];
/** The length of the parallelogram's arms, between their axes. */
export const ARM_LENGTH = Math.hypot(LINKAGE_ARM[0], LINKAGE_ARM[1]);
/** The arm's angle in the building instructions, measured as the sketch does. */
const LINKAGE_CAD_ANGLE = Math.atan2(-LINKAGE_ARM[1], -LINKAGE_ARM[0]) / DEGREES;

/** The servo angle at which each mechanism is closed as far as it goes. */
export const CLOSED_AT: Record<Mechanism, number> = {
    parallel: ((KIT.parallel.openAngle - KIT.parallel.closedAngle) * KIT.parallel.armTeeth) / KIT.parallel.servoTeeth,
    rotating: ((KIT.rotating.openTurn + KIT.rotating.closedTurn) * KIT.rotating.armTeeth) / KIT.rotating.servoTeeth,
};

/** The servo angle at which a finger stands as in the building instructions. */
export const CAD_AT: Record<Mechanism, number> = {
    parallel: ((KIT.parallel.openAngle - LINKAGE_CAD_ANGLE) * KIT.parallel.armTeeth) / KIT.parallel.servoTeeth,
    rotating: (KIT.rotating.openTurn * KIT.rotating.armTeeth) / KIT.rotating.servoTeeth,
};

/** The servo angle a mechanism can follow: past its stops the servo stalls. */
export function reachable(mechanism: Mechanism, servoAngle: number): number {
    return clamp(servoAngle, 0, Math.min(KIT.servoMost, CLOSED_AT[mechanism]));
}

/**
 * Where a servo is after `seconds`, on its way from `angle` to the angle the program asks for:
 * it turns at its own speed and stops where the mechanism stops.
 */
export function followServo(mechanism: Mechanism, angle: number, asked: number, seconds: number): number {
    const target = reachable(mechanism, asked);
    const most = KIT.servoSpeed * Math.max(0, seconds);
    return angle + clamp(target - angle, -most, most);
}

export interface FingerPose {
    /** Per group of the model that moves together: its matrix in the finger's frame. */
    groups: Record<string, Mat4>;
    /** The middle of the tip's pad (the soft cap), in the finger's frame. */
    pad: number[];
}

/** Where the parts of one finger are for this angle of its servo, in the finger's frame. */
export function fingerPose(mechanism: Mechanism, servoAngle: number): FingerPose {
    const angle = reachable(mechanism, servoAngle);
    const groups: Record<string, Mat4> = { base: IDENTITY };
    let tip: Mat4;
    if (mechanism === "parallel") {
        const { servoTeeth, armTeeth, openAngle } = KIT.parallel;
        // The arm's angle, and how far that is from the building instructions.
        const arm = openAngle - (angle * servoTeeth) / armTeeth;
        const turned = arm - LINKAGE_CAD_ANGLE;
        const carried = [
            LINKAGE_CAD.armOnBase[0] - ARM_LENGTH * Math.cos(arm * DEGREES) - LINKAGE_CAD.armOnCarrier[0],
            LINKAGE_CAD.armOnBase[1] - ARM_LENGTH * Math.sin(arm * DEGREES) - LINKAGE_CAD.armOnCarrier[1],
        ];
        groups["linkage.base"] = IDENTITY;
        groups["linkage.arm"] = turnAbout(LINKAGE_CAD.armOnBase, turned);
        groups["linkage.link"] = turnAbout(LINKAGE_CAD.linkOnBase, turned);
        groups["linkage.gear"] = turnAbout(LINKAGE_CAD.gear, (-turned * armTeeth) / servoTeeth);
        // The carrier hangs on both arms, which stay parallel: it moves without turning.
        groups["linkage.carrier"] = shift(carried[0], carried[1]);
        tip = multiply(groups["linkage.carrier"], LINKAGE_CAD.tip);
    } else {
        const { servoTeeth, armTeeth, openTurn } = KIT.rotating;
        // Anticlockwise is outwards for an arm that hangs under its axis.
        const turned = openTurn - (angle * servoTeeth) / armTeeth;
        groups["rotational.base"] = IDENTITY;
        groups["rotational.rotor"] = turnAbout(ROTATIONAL_CAD.rotorOnBase, turned);
        groups["rotational.gear"] = turnAbout(ROTATIONAL_CAD.gear, (-turned * armTeeth) / servoTeeth);
        tip = multiply(groups["rotational.rotor"], ROTATIONAL_CAD.tip);
    }
    groups.tip = tip;
    groups.sensor = tip;
    groups.cap = tip;
    return { groups, pad: transform(tip, PAD_IN_TIP) };
}

/** The groups of the model a finger of this gripper shows. */
export function fingerGroups(config: GripperConfig): string[] {
    const mechanism = config.mechanism === "parallel"
        ? ["linkage.base", "linkage.arm", "linkage.link", "linkage.gear", "linkage.carrier"]
        : ["rotational.base", "rotational.rotor", "rotational.gear"];
    return ["base", ...mechanism, "tip", ...(config.fingertip === "sensor" ? ["sensor", "cap"] : [])];
}

export interface PlacedGroup {
    /** The group of the model. */
    group: string;
    /** The finger it is part of; -1 for the plate. */
    finger: number;
    /** Its matrix in the gripper's frame. */
    matrix: Mat4;
}

/** Every group of the gripper with its place, for these servo angles (one per finger). */
export function gripperPose(config: GripperConfig, servoAngles: number[]): PlacedGroup[] {
    const placed: PlacedGroup[] = [{ group: "plate", finger: -1, matrix: IDENTITY }];
    const shown = fingerGroups(config);
    for (let finger = 0; finger < config.fingers; finger++) {
        const frame = fingerFrame(finger, config.fingers);
        const pose = fingerPose(config.mechanism, servoAngles[finger] ?? 0);
        for (const group of shown) {
            placed.push({ group, finger, matrix: multiply(frame, pose.groups[group]) });
        }
    }
    return placed;
}

/** How far the middle of a finger's pad is from the gripper's axis at this servo angle (metres; negative: past the axis). */
export function padDistance(mechanism: Mechanism, servoAngle: number): number {
    return fingerPose(mechanism, servoAngle).pad[0];
}

export interface ContactBox {
    /** The part of the kit the box stands for. */
    part: string;
    finger: number;
    /** Half its sizes along its own axes. */
    half: number[];
    /** Its own frame in the gripper's frame. */
    matrix: Mat4;
}

/** A box around every part of the gripper that can touch something, for these servo angles. */
export function contactBoxes(config: GripperConfig, servoAngles: number[]): ContactBox[] {
    const boxes: ContactBox[] = [];
    for (const placed of gripperPose(config, servoAngles)) {
        for (const box of KIT_BOXES) {
            if (box.group === placed.group) {
                boxes.push({ part: box.part, finger: placed.finger, half: box.half, matrix: multiply(placed.matrix, box.matrix) });
            }
        }
    }
    return boxes;
}
