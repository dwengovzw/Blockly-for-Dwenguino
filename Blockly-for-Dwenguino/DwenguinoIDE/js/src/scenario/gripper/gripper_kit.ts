/**
 * The grippers of the Grip->IT kit as data and formulas (REFACTORING_PLAN.md A17.2, A17.3): which
 * grippers can be built, and where every part of one is for the angles of its servos. Without
 * the DOM and without three.js, so that the physics and the tests use the same numbers as the view.
 *
 * A gripper is a connection plate with two to four fingers, spread evenly around its axis. Each
 * finger has its own servo and one of three mechanisms:
 * - the parallelogram: two equal arms carry the finger, which stays parallel to itself;
 * - the rotating arm: an arm with a gear printed on swings the finger in; a large gear between it
 *   and the servo's gear passes the turning on, so the arm turns as far as the servo;
 * - the flexible rotating arm: in the place of that arm and its tip, a finger of two thin walls
 *   with ribs between them, which bends around what it presses on.
 * The tip of a finger is plain, or carries the sensor module with its soft cap (the flexible arm
 * has no tip of its own).
 *
 * The same numbers must come out in every browser (the physics uses them), so angles go through
 * the sine and cosine of physics/xpbd/det_math.ts.
 *
 * Frames (as tools/gripper_kit/convert.mjs, which measured the parts): metres; the gripper hangs
 * down; its origin is on its axis, on the plate's face that carries the fingers; y points up to
 * the wrist. Finger 0 lies along +x and its parts turn about axes along z; the other fingers are
 * finger 0 turned about y. Matrices are 4x4 by columns, as three.js has them.
 */
import { FLEXIBLE_CAD, KIT_BOXES, LINKAGE_CAD, PAD_IN_TIP, ROTATIONAL_CAD } from "./kit_geometry.ts";
import { detCos, detSin } from "./physics/xpbd/det_math.ts";

export type Mechanism = "parallel" | "rotating" | "flexible";
export type Fingertip = "plain" | "sensor";

export interface GripperConfig {
    mechanism: Mechanism;
    /** 2, 3 or 4: what the connection plate takes. */
    fingers: number;
    fingertip: Fingertip;
}

export const MECHANISMS: Mechanism[] = ["parallel", "rotating", "flexible"];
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
        /** The servo's gear, the large gear between, and the gear printed on the arm. */
        servoTeeth: 14,
        idlerTeeth: 25,
        armTeeth: 14,
        /**
         * How far the arm is turned outwards from where it stands in the building instructions
         * when the servo is at 0 (degrees). The building instructions' pose is taken as open (a
         * guess); it is closed where the pads of two fingers meet on the axis.
         */
        openTurn: 0,
    },
    flexible: {
        /** How far the finger leans outwards from straight down when the servo is at 0 (degrees; a guess). */
        openLean: 30,
        /** How stiff the finger is where it bends: newton metre per radian, at each of the two places (a guess). */
        stiffness: 2.5,
        /** Its ribs make the top of the finger turn in when the rest is pushed out: by this share of that bend (a guess). */
        wrap: 1,
    },
    /** An MG90s without load: 0.1 s for 60 degrees at 4.8 V (its data sheet). */
    servoSpeed: 600,
    /** And its largest torque, at standstill: 1.8 kg cm at 4.8 V (newton metre). */
    servoTorque: 0.18,
    /** The largest angle a servo is sent to. */
    servoMost: 180,
};

// ---------- matrices ----------

const IDENTITY: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/** The product of two matrices that only turn and move (their last row is 0 0 0 1). */
export function multiply(a: Mat4, b: Mat4): Mat4 {
    return [
        a[0] * b[0] + a[4] * b[1] + a[8] * b[2], a[1] * b[0] + a[5] * b[1] + a[9] * b[2], a[2] * b[0] + a[6] * b[1] + a[10] * b[2], 0,
        a[0] * b[4] + a[4] * b[5] + a[8] * b[6], a[1] * b[4] + a[5] * b[5] + a[9] * b[6], a[2] * b[4] + a[6] * b[5] + a[10] * b[6], 0,
        a[0] * b[8] + a[4] * b[9] + a[8] * b[10], a[1] * b[8] + a[5] * b[9] + a[9] * b[10], a[2] * b[8] + a[6] * b[9] + a[10] * b[10], 0,
        a[0] * b[12] + a[4] * b[13] + a[8] * b[14] + a[12], a[1] * b[12] + a[5] * b[13] + a[9] * b[14] + a[13], a[2] * b[12] + a[6] * b[13] + a[10] * b[14] + a[14], 1,
    ];
}

export function transform(matrix: Mat4, point: number[]): number[] {
    return [0, 1, 2].map((row) => matrix[row] * point[0] + matrix[4 + row] * point[1] + matrix[8 + row] * point[2] + matrix[12 + row]);
}

/** A turn about a line along z through (x, y), by the angle with this cosine and sine. */
function turnBy(point: number[], c: number, s: number): Mat4 {
    const [x, y] = point;
    return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, x - c * x + s * y, y - s * x - c * y, 0, 1];
}

/** A turn about a line along z through (x, y), anticlockwise seen from +z. */
function turnAbout(point: number[], degrees: number): Mat4 {
    return turnBy(point, detCos(degrees * DEGREES), detSin(degrees * DEGREES));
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
export const ARM_LENGTH = Math.sqrt(LINKAGE_ARM[0] * LINKAGE_ARM[0] + LINKAGE_ARM[1] * LINKAGE_ARM[1]);
/** The arm's angle in the building instructions, measured as the sketch does (only the servo's gear in the picture and CAD_AT use it). */
const LINKAGE_CAD_ANGLE = Math.atan2(-LINKAGE_ARM[1], -LINKAGE_ARM[0]) / DEGREES;

/** The flexible finger bends at this many places; its pieces between them stay stiff. */
export const FLEXIBLE_BENDS = 2;
const FLEXIBLE_LENGTH = FLEXIBLE_CAD.tip - FLEXIBLE_CAD.root;
/** Where the flexible finger bends, along the finger from its axis: the two places that give, and the place where the top turns in. */
export const FLEXIBLE_HINGES = [FLEXIBLE_CAD.root, FLEXIBLE_CAD.root + FLEXIBLE_LENGTH / 3, FLEXIBLE_CAD.root + (2 * FLEXIBLE_LENGTH) / 3];

/**
 * The flexible finger's three pieces for these bends (radians, positive is outwards), each as a
 * matrix in the finger's own frame (origin on its axis, y along the finger, its inner wall at +x).
 */
export function flexiblePieces(bend: readonly number[] = []): Mat4[] {
    const first = bend[0] ?? 0, second = bend[1] ?? 0;
    const angles = [first, second, -KIT.flexible.wrap * (first + second)];
    const pieces: Mat4[] = [];
    let matrix = IDENTITY;
    angles.forEach((angle, k) => {
        matrix = multiply(matrix, turnBy([0, FLEXIBLE_HINGES[k]], detCos(angle), detSin(angle)));
        pieces.push(matrix);
    });
    return pieces;
}

export interface FingerPose {
    /** Per group of the model that moves together: its matrix in the finger's frame. */
    groups: Record<string, Mat4>;
    /** The middle of the face that grips (the soft cap; the inner wall of the flexible finger), in the finger's frame. */
    pad: number[];
    /** The point of the finger that reaches the gripper's axis first, in the finger's frame. */
    reach: number[];
}

/** Where the flexible finger's inner wall is (x) at this place along the finger. */
function flexibleWall(along: number): number {
    return FLEXIBLE_CAD.halfWidthRoot + ((FLEXIBLE_CAD.halfWidthTip - FLEXIBLE_CAD.halfWidthRoot) * (along - FLEXIBLE_CAD.root)) / FLEXIBLE_LENGTH;
}

/** Where the parts of one finger are for this angle of its servo, wherever its stops are. */
function poseAt(mechanism: Mechanism, angle: number, bend: readonly number[]): FingerPose {
    const groups: Record<string, Mat4> = { base: IDENTITY };
    if (mechanism === "parallel") {
        const { servoTeeth, armTeeth, openAngle } = KIT.parallel;
        // The arm's angle, and how far that is from the building instructions.
        const arm = openAngle - (angle * servoTeeth) / armTeeth;
        const c = detCos(arm * DEGREES), s = detSin(arm * DEGREES);
        const cadC = -LINKAGE_ARM[0] / ARM_LENGTH, cadS = -LINKAGE_ARM[1] / ARM_LENGTH;
        const turnedC = c * cadC + s * cadS, turnedS = s * cadC - c * cadS;
        const carried = [
            LINKAGE_CAD.armOnBase[0] - ARM_LENGTH * c - LINKAGE_CAD.armOnCarrier[0],
            LINKAGE_CAD.armOnBase[1] - ARM_LENGTH * s - LINKAGE_CAD.armOnCarrier[1],
        ];
        groups["linkage.base"] = IDENTITY;
        groups["linkage.arm"] = turnBy(LINKAGE_CAD.armOnBase, turnedC, turnedS);
        groups["linkage.link"] = turnBy(LINKAGE_CAD.linkOnBase, turnedC, turnedS);
        groups["linkage.gear"] = turnAbout(LINKAGE_CAD.gear, (-(arm - LINKAGE_CAD_ANGLE) * armTeeth) / servoTeeth);
        // The carrier hangs on both arms, which stay parallel: it moves without turning.
        groups["linkage.carrier"] = shift(carried[0], carried[1]);
        const tip = multiply(groups["linkage.carrier"], LINKAGE_CAD.tip);
        groups.tip = groups.sensor = groups.cap = tip;
        const pad = transform(tip, PAD_IN_TIP);
        return { groups, pad, reach: pad };
    }
    const { servoTeeth, idlerTeeth, armTeeth, openTurn } = KIT.rotating;
    // Anticlockwise is outwards for an arm that hangs under its axis. The large gear between
    // makes the arm turn the same way as the servo's gear.
    const turned = (mechanism === "rotating" ? openTurn : 0) - (angle * servoTeeth) / armTeeth;
    groups["rotational.base"] = IDENTITY;
    groups["rotational.idler"] = turnAbout(ROTATIONAL_CAD.idler, (-turned * armTeeth) / idlerTeeth);
    groups["rotational.gear"] = turnAbout(ROTATIONAL_CAD.gear, (turned * armTeeth) / servoTeeth);
    if (mechanism === "rotating") {
        groups["rotational.rotor"] = turnAbout(ROTATIONAL_CAD.rotorOnBase, turned);
        const tip = multiply(groups["rotational.rotor"], ROTATIONAL_CAD.tip);
        groups.tip = groups.sensor = groups.cap = tip;
        const pad = transform(tip, PAD_IN_TIP);
        return { groups, pad, reach: pad };
    }
    // The flexible finger: its own frame hangs on the arm's axis, turned so that it points down
    // and leans outwards, with its inner wall towards the gripper's axis.
    const lean = KIT.flexible.openLean + turned;
    const [x, y] = ROTATIONAL_CAD.rotorOnBase;
    const hung = multiply(shift(x, y), turnAbout([0, 0], 180 + lean));
    groups["flexible.rotor"] = hung;
    const pieces = flexiblePieces(bend).map((piece) => multiply(hung, piece));
    pieces.forEach((piece, k) => { groups[`flexible.piece${k}`] = piece; });
    const z = (FLEXIBLE_CAD.zLow + FLEXIBLE_CAD.zHigh) / 2;
    const middle = (FLEXIBLE_HINGES[1] + FLEXIBLE_HINGES[2]) / 2;
    return {
        groups,
        pad: transform(pieces[1], [flexibleWall(middle), middle, z]),
        reach: transform(pieces[2], [FLEXIBLE_CAD.halfWidthTip, FLEXIBLE_CAD.tip, z]),
    };
}

/** The servo angle at which two fingers opposite each other meet on the gripper's axis: found by trying. */
function meetsAt(mechanism: Mechanism): number {
    const off = (angle: number) => poseAt(mechanism, angle, []).reach[0];
    let low = 0;
    while (low < KIT.servoMost && off(low + 1) > 0) {
        low += 1;
    }
    if (low >= KIT.servoMost) {
        return KIT.servoMost;
    }
    let high = low + 1;
    for (let round = 0; round < 40; round++) {
        const middle = (low + high) / 2;
        if (off(middle) > 0) {
            low = middle;
        } else {
            high = middle;
        }
    }
    return low;
}

/** The servo angle at which each mechanism is closed as far as it goes. */
export const CLOSED_AT: Record<Mechanism, number> = {
    parallel: ((KIT.parallel.openAngle - KIT.parallel.closedAngle) * KIT.parallel.armTeeth) / KIT.parallel.servoTeeth,
    rotating: meetsAt("rotating"),
    flexible: meetsAt("flexible"),
};

/** The servo angle at which a finger stands as in the building instructions (the flexible finger is not in them). */
export const CAD_AT: Record<Mechanism, number> = {
    parallel: ((KIT.parallel.openAngle - LINKAGE_CAD_ANGLE) * KIT.parallel.armTeeth) / KIT.parallel.servoTeeth,
    rotating: (KIT.rotating.openTurn * KIT.rotating.armTeeth) / KIT.rotating.servoTeeth,
    flexible: 0,
};

/** The servo angle a mechanism can follow: past its stops the servo stalls. */
export function reachable(mechanism: Mechanism, servoAngle: number): number {
    return clamp(servoAngle, 0, Math.min(KIT.servoMost, CLOSED_AT[mechanism]));
}

/**
 * Where the parts of one finger are for this angle of its servo, in the finger's frame. `bend`
 * is how far a flexible finger is bent at its two places (radians, positive is outwards).
 */
export function fingerPose(mechanism: Mechanism, servoAngle: number, bend: readonly number[] = []): FingerPose {
    return poseAt(mechanism, reachable(mechanism, servoAngle), bend);
}

/** The groups of the model a finger of this gripper shows. */
export function fingerGroups(config: GripperConfig): string[] {
    if (config.mechanism === "flexible") {
        return ["base", "rotational.base", "rotational.idler", "rotational.gear", "flexible.rotor", "flexible.piece0", "flexible.piece1", "flexible.piece2"];
    }
    const mechanism = config.mechanism === "parallel"
        ? ["linkage.base", "linkage.arm", "linkage.link", "linkage.gear", "linkage.carrier"]
        : ["rotational.base", "rotational.idler", "rotational.rotor", "rotational.gear"];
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

/** Every group of the gripper with its place, for these servo angles (one per finger) and, for flexible fingers, their bends. */
export function gripperPose(config: GripperConfig, servoAngles: readonly number[], bends: readonly (readonly number[])[] = []): PlacedGroup[] {
    const placed: PlacedGroup[] = [{ group: "plate", finger: -1, matrix: IDENTITY }];
    const shown = fingerGroups(config);
    for (let finger = 0; finger < config.fingers; finger++) {
        const frame = fingerFrame(finger, config.fingers);
        const pose = fingerPose(config.mechanism, servoAngles[finger] ?? 0, bends[finger]);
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

/** The boxes of the flexible finger: its block with the gear, and a box along the inner wall for each piece. */
const FLEXIBLE_BOXES: { group: string; part: string; half: number[]; matrix: Mat4 }[] = (() => {
    const { root, tip, halfWidthRoot, halfWidthTip, zLow, zHigh } = FLEXIBLE_CAD;
    const z = (zLow + zHigh) / 2, halfZ = (zHigh - zLow) / 2;
    const block = 0.0117, under = 0.008;
    const boxes = [{ group: "flexible.rotor", part: "flexible_arm_block", half: [block, (root + under) / 2, halfZ], matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, (root - under) / 2, z, 1] }];
    // The wall leans in towards the tip: along it, and square to it out of the finger.
    const narrowing = halfWidthRoot - halfWidthTip;
    const length = Math.sqrt(FLEXIBLE_LENGTH * FLEXIBLE_LENGTH + narrowing * narrowing);
    const out = [FLEXIBLE_LENGTH / length, narrowing / length], along = [-narrowing / length, FLEXIBLE_LENGTH / length];
    const ends = [...FLEXIBLE_HINGES, tip];
    for (let piece = 0; piece < 3; piece++) {
        const middle = (ends[piece] + ends[piece + 1]) / 2;
        const thick = Math.max(0.0015, flexibleWall(middle));
        const centre = [flexibleWall(middle) - out[0] * thick, middle - out[1] * thick];
        boxes.push({
            group: `flexible.piece${piece}`, part: `flexible_arm_piece_${piece + 1}`,
            half: [thick, ((ends[piece + 1] - ends[piece]) / 2) * (length / FLEXIBLE_LENGTH), halfZ],
            matrix: [out[0], out[1], 0, 0, along[0], along[1], 0, 0, 0, 0, 1, 0, centre[0], centre[1], z, 1],
        });
    }
    return boxes;
})();

/** The blocks of one finger of this gripper, each in the frame of the group it moves with. */
export function fingerBoxes(config: GripperConfig): { group: string; part: string; half: number[]; matrix: Mat4 }[] {
    const groups = fingerGroups(config);
    return [...KIT_BOXES, ...FLEXIBLE_BOXES].filter((box) => groups.includes(box.group));
}

/** A box around every part of the gripper that can touch something, for these servo angles (and bends of flexible fingers). */
export function contactBoxes(config: GripperConfig, servoAngles: readonly number[], bends: readonly (readonly number[])[] = []): ContactBox[] {
    const boxes: ContactBox[] = [];
    for (const placed of gripperPose(config, servoAngles, bends)) {
        for (const box of [...KIT_BOXES, ...FLEXIBLE_BOXES]) {
            if (box.group === placed.group) {
                boxes.push({ part: box.part, finger: placed.finger, half: box.half, matrix: multiply(placed.matrix, box.matrix) });
            }
        }
    }
    return boxes;
}
