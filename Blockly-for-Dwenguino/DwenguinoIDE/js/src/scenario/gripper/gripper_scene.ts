/**
 * The pick-and-place scene (REFACTORING_PLAN.md A17.3, A17.4): a table with an object, the gripper
 * on the arm's wrist, and the arm's task, advanced in simulated time. Without the DOM, so that the
 * scenario and the tests run the same scene.
 *
 * The arm (pick_place.ts) carries the gripper through its fixed motion. It waits twice for the
 * button of the gripper, or it sends "close" and "open" itself (A17.5); the program of the pupil
 * moves the fingers, and can read the sensor module of the first finger (sensors.ts).
 */
import GripperBody, { type GripperBodyOptions } from "./gripper_body.ts";
import { CLOSED_AT, contactBoxes, fingerPose, transform, type GripperConfig } from "./gripper_kit.ts";
import { axesOf, distanceSeen, pressureRaw, type SeenBox } from "./sensors.ts";
import { ARM, ArmMotion, TaskWatch, numbersFrom, type Phase, type TaskNumbers, type TaskResult } from "./pick_place.ts";
import { OBJECTS, damageOf, sizeOf, type ObjectDamage, type ObjectName, type TaskObject } from "./objects.ts";
import type { ObjectDescription, PhysicsObject, Quat, Vec3 } from "./physics/physics_world.ts";
import { XpbdWorld } from "./physics/xpbd/world.ts";

/** The steps of the physics per second of simulated time. */
const RATE = 60;
/** How far the lowest point of the fingers stays above the table when the arm goes down as far as is usual for a gripper (metres). */
const CLEARANCE = 0.004;
/** An object whose underside is higher than this is off the table (metres). */
const OFF_TABLE = 0.003;

/** Which way the first finger opens: away from the gripper's axis, along the table. */
const OUTWARDS: Vec3 = [1, 0, 0];

/** The object of a scene that names none: the wooden cube of 4 cm, 40 g. */
export const CUBE: ObjectDescription = OBJECTS.cube.description;

/** What tells the gripper to close and to open: its button, which the user presses, or the arm's commands over Bluetooth. */
export type Signal = "button" | "bluetooth";
export const SIGNALS: Signal[] = ["button", "bluetooth"];

export interface SceneOptions extends GripperBodyOptions {
    signal?: Signal;
    /** One of the task's objects by its name, or (for tests) any object. */
    object?: ObjectName | ObjectDescription;
    /** Where the object stands on the table (x, z); the arm takes it to be at 0, 0. */
    objectAt?: [number, number];
    /** The pupil's numbers; what is left out is 0 for the start and, for the way down, what is usual for the gripper. */
    numbers?: Partial<TaskNumbers>;
}

export interface SceneState {
    /** Per finger: where its servo is (degrees) and, for a flexible finger, how far it is bent. */
    angles: number[];
    bends: number[][];
    /** Where the middle of the gripper's plate is. */
    wrist: Vec3;
    /** `points`: of a soft object, x y z after each other (the physics' own numbers: read, do not keep); `skin`: its outside. */
    object: { name: string; centre: Vec3; rotation: Quat; size: Vec3; points: ArrayLike<number> | null; skin: { triangles: readonly number[]; radius: number } | null };
    /** What happened to the object for good, so far. */
    damage: ObjectDamage;
    /** The object is off the table. */
    held: boolean;
    phase: Phase;
    /** What the arm waits for: a press of the button, to grasp or to let go. */
    waiting: "grasp" | "release" | null;
    /** The middle of the target on the table (x, z). */
    target: [number, number];
    /** What the run came to, once the arm is done. */
    result: TaskResult | null;
    /** The arm has said "close" and not yet "open" (always false when it waits for the button). */
    closeAsked: boolean;
    /** The sensor module of the first finger: its pressure (0 to 4095) and its distance (millimetres). */
    pressure: number;
    distance: number;
}

/** The lowest point of the fingers of this gripper under its plate, at these servo angles (a negative number). */
function lowestPoint(config: GripperConfig, angles: readonly number[], bends: readonly (readonly number[])[] = []): number {
    let lowest = 0;
    for (const box of contactBoxes(config, angles, bends)) {
        for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
            lowest = Math.min(lowest, transform(box.matrix, [x * box.half[0], y * box.half[1], z * box.half[2]])[1]);
        }
    }
    return lowest;
}

/** How high the plate has to be so that the fingers of this gripper stay just off the table at every servo angle. */
export function plateHeight(config: GripperConfig): number {
    let lowest = 0;
    for (let step = 0; step <= 40; step++) {
        const angle = (CLOSED_AT[config.mechanism] * step) / 40;
        lowest = Math.min(lowest, lowestPoint({ ...config, fingers: 2 }, [angle, angle]));
    }
    return CLEARANCE - lowest;
}

/** How far the arm goes down when the pupil has not said: as far as this gripper can go, in whole millimetres. */
export function usualDown(config: GripperConfig): number {
    return Math.floor((ARM.startHeight - plateHeight(config)) * 1000) / 1000;
}

export default class GripperScene {
    readonly config: GripperConfig;
    readonly numbers: TaskNumbers;
    readonly signal: Signal;
    readonly world: XpbdWorld;
    readonly gripper: GripperBody;
    readonly object: PhysicsObject;
    private readonly arm: ArmMotion;
    private readonly watch = new TaskWatch();
    private readonly thing: TaskObject;
    private readonly size: [number, number, number];
    private readonly start: Vec3;
    /** Simulated time that is not yet stepped. */
    private owed = 0;
    /** The button was pressed since the last step, and how long its press still lasts. */
    private clicked = false;
    private pressLeft = 0;
    /** What stopped the arm. */
    private hit: "table" | "object" | null = null;

    constructor(config: GripperConfig, options: SceneOptions = {}) {
        this.config = config;
        this.world = new XpbdWorld();
        this.thing = typeof options.object === "string" ? OBJECTS[options.object]
            : options.object ? { description: options.object, dentedFrom: Infinity, brokenFrom: Infinity } : OBJECTS.cube;
        const description = this.thing.description;
        this.size = sizeOf(description);
        const [x, z] = options.objectAt ?? [0, 0];
        this.object = this.world.addObject(description, [x, this.size[1] / 2, z]);
        const asked = options.numbers ?? {};
        this.numbers = numbersFrom(asked.offsetX, asked.offsetY, asked.down, usualDown(config));
        this.signal = options.signal === "bluetooth" ? "bluetooth" : "button";
        this.arm = new ArmMotion(this.numbers, this.signal === "button");
        this.start = [this.arm.position[0], this.arm.position[1], this.arm.position[2]];
        this.gripper = new GripperBody(this.world, config, this.start, options);
    }

    /** The angles the program asks of the servos, one per finger (degrees). */
    setServos(asked: readonly number[]): void {
        for (let finger = 0; finger < this.config.fingers; finger++) {
            this.gripper.setServo(finger, Number.isFinite(asked[finger]) ? asked[finger] : 0);
        }
    }

    /**
     * The user presses the button of the gripper. It can only be pressed while the arm waits for
     * it; the program then sees it pressed for a short time, and the arm goes on.
     */
    press(): boolean {
        if (!this.arm.waiting()) {
            return false; // also when the arm sends its commands itself
        }
        this.clicked = true;
        this.pressLeft = ARM.press;
        return true;
    }

    /** The button is pressed now, as the program sees it. */
    buttonDown(): boolean {
        return this.pressLeft > 0;
    }

    /** The arm has said "close" over Bluetooth, and not yet "open". */
    closeAsked(): boolean {
        return this.signal === "bluetooth" && this.arm.wantsClosed();
    }

    /** The first finger has the sensor module (the flexible arm has no fingertip to put it on). */
    private hasSensors(): boolean {
        return this.config.fingertip === "sensor" && this.config.mechanism !== "flexible";
    }

    /** What the pressure sensor of the first finger gives: from the force that pushes its cap outwards. */
    pressure(): number {
        if (!this.hasSensors()) {
            return 0;
        }
        const load = this.gripper.fingerLoad(0);
        return pressureRaw(load[0] * OUTWARDS[0] + load[2] * OUTWARDS[2]);
    }

    /**
     * What the distance sensor of the first finger gives (millimetres): it looks from the middle of
     * the cap to the gripper's axis, and sees the object and the other fingers.
     */
    distance(): number {
        if (!this.hasSensors()) {
            return distanceSeen([0, 0, 0], [1, 0, 0], []);
        }
        const angles = this.gripper.angles(), wrist = this.wrist();
        const pad = fingerPose(this.config.mechanism, angles[0]).pad;
        const from: Vec3 = [wrist[0] + pad[0], wrist[1] + pad[1], wrist[2] + pad[2]];
        const boxes: SeenBox[] = [this.seen()];
        for (const box of contactBoxes(this.config, angles, this.gripper.bends())) {
            if (box.finger > 0) {
                const m = box.matrix;
                boxes.push({ centre: [wrist[0] + m[12], wrist[1] + m[13], wrist[2] + m[14]], half: box.half, axes: [[m[0], m[1], m[2]], [m[4], m[5], m[6]], [m[8], m[9], m[10]]] });
            }
        }
        return distanceSeen(from, [-OUTWARDS[0], 0, -OUTWARDS[2]], boxes);
    }

    /** The object as the distance sensor sees it: a box. Around a soft object, the upright box that holds its points. */
    private seen(): SeenBox {
        const skin = this.object.skin();
        if (!skin) {
            return { centre: this.object.centre(), half: [this.size[0] / 2, this.size[1] / 2, this.size[2] / 2], axes: axesOf(this.object.rotation()) };
        }
        const points = this.object.points();
        const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
        for (let k = 0; k < points.length; k++) {
            low[k % 3] = Math.min(low[k % 3], points[k]);
            high[k % 3] = Math.max(high[k % 3], points[k]);
        }
        return {
            centre: [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2],
            half: [(high[0] - low[0]) / 2 + skin.radius, (high[1] - low[1]) / 2 + skin.radius, (high[2] - low[2]) / 2 + skin.radius],
            axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
        };
    }

    /** Advances the scene by this much simulated time, in whole steps of the physics. */
    advance(seconds: number): void {
        this.owed += Math.max(0, seconds);
        const dt = 1 / RATE;
        // Half a step of slack: a frame is rarely an exact number of steps long.
        while (this.owed >= dt / 2) {
            this.owed -= dt;
            let velocity = this.arm.step(dt, this.clicked);
            this.clicked = false;
            // The fingers on the table: the arm stops, as a real one does when it hits something.
            if (velocity[1] < 0 && this.wrist()[1] + velocity[1] * dt + lowestPoint(this.config, this.gripper.angles(), this.gripper.bends()) < 0) {
                this.arm.stop();
                this.hit = "table";
                velocity = [0, 0, 0];
            }
            this.gripper.setCarrySpeed(velocity);
            this.world.step(dt);
            // The gripper comes down on something that does not give way: the arm feels it and stops.
            if (velocity[1] < 0 && this.gripper.load()[1] > ARM.stopForce) {
                this.arm.stop();
                this.hit = "object";
                this.gripper.setCarrySpeed([0, 0, 0]);
            }
            this.pressLeft = Math.max(0, this.pressLeft - dt);
            this.watch.see(this.offTable(), this.arm.phase);
        }
    }

    private wrist(): Vec3 {
        const carried = this.gripper.carried();
        return [this.start[0] + carried[0], this.start[1] + carried[1], this.start[2] + carried[2]];
    }

    private offTable(): boolean {
        const skin = this.object.skin();
        if (skin) {
            // A soft object: its lowest point.
            const points = this.object.points();
            let lowest = Infinity;
            for (let k = 1; k < points.length; k += 3) {
                lowest = Math.min(lowest, points[k]);
            }
            return lowest - skin.radius > OFF_TABLE;
        }
        // The lowest corner of the object, however it is turned.
        const centre = this.object.centre(), [qx, qy, qz, qw] = this.object.rotation();
        const up = [2 * (qx * qy - qw * qz), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz + qw * qx)];
        const reach = (Math.abs(up[0]) * this.size[0] + Math.abs(up[1]) * this.size[1] + Math.abs(up[2]) * this.size[2]) / 2;
        return centre[1] - reach > OFF_TABLE;
    }

    state(): SceneState {
        const centre = this.object.centre();
        const held = this.offTable();
        const damage = damageOf(this.thing, this.object.damage());
        const result = this.watch.result(this.arm.phase, held, [centre[0], centre[2]], this.hit);
        const skin = this.object.skin();
        return {
            angles: this.gripper.angles(),
            bends: this.gripper.bends(),
            wrist: this.wrist(),
            object: { name: this.thing.description.name, centre, rotation: this.object.rotation(), size: this.size, points: skin ? this.object.points() : null, skin },
            damage,
            held,
            phase: this.arm.phase,
            waiting: this.arm.waiting(),
            target: [ARM.target[0], ARM.target[1]],
            result: result ? { ...result, damage } : null,
            closeAsked: this.closeAsked(),
            pressure: this.pressure(),
            distance: this.distance(),
        };
    }
}
