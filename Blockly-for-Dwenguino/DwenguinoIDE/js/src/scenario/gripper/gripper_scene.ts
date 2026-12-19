/**
 * The gripper above a table with an object between its fingers (REFACTORING_PLAN.md A17.3): the
 * physics world, the gripper in it and the object, advanced in simulated time. Without the DOM,
 * so that the scenario and the tests run the same scene.
 *
 * Until the arm and its task are there (A17.4) the gripper hangs at a fixed height around the
 * object, and shows by itself whether it holds: a second after its fingers have closed and
 * stopped it rises a little, and it comes down again when they open.
 */
import GripperBody, { type GripperBodyOptions } from "./gripper_body.ts";
import { CLOSED_AT, contactBoxes, transform, type GripperConfig } from "./gripper_kit.ts";
import type { ObjectDescription, PhysicsObject, Quat, Vec3 } from "./physics/physics_world.ts";
import { XpbdWorld } from "./physics/xpbd/world.ts";

/** The steps of the physics per second of simulated time. */
const RATE = 60;
/** The little lift that shows whether the object is held: how long the fingers are still before it, how high and how fast. */
export const SHOW_LIFT = { after: 1, height: 0.05, speed: 0.05 };
/** A servo that is asked less than this (degrees) counts as open. */
const OPEN_BELOW = 3;
/** How far the lowest point of the fingers stays above the table (metres). */
const CLEARANCE = 0.004;

/** The object until the task brings its own (A17.4, A17.6): a wooden cube of 4 cm, 40 g. */
export const CUBE: ObjectDescription = {
    name: "cube",
    shape: { type: "box", size: [0.04, 0.04, 0.04] },
    material: { mass: 0.04, friction: 0.5, rigid: true },
};

export interface SceneOptions extends GripperBodyOptions {
    object?: ObjectDescription;
    /** Where the object stands on the table, from the point under the gripper's axis (x, z). */
    offset?: [number, number];
}

export interface SceneState {
    /** Per finger: where its servo is (degrees) and, for a flexible finger, how far it is bent. */
    angles: number[];
    bends: number[][];
    /** How high the gripper's plate is above the table, and how far it has been lifted. */
    height: number;
    lifted: number;
    object: { centre: Vec3; rotation: Quat; size: Vec3 };
    /** The object is off the table. */
    held: boolean;
}

/** How high the plate has to hang so that the fingers of this gripper stay off the table at every servo angle. */
export function plateHeight(config: GripperConfig): number {
    let lowest = 0;
    for (let step = 0; step <= 40; step++) {
        const angle = (CLOSED_AT[config.mechanism] * step) / 40;
        for (const box of contactBoxes({ ...config, fingers: 2 }, [angle, angle])) {
            for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
                lowest = Math.min(lowest, transform(box.matrix, [x * box.half[0], y * box.half[1], z * box.half[2]])[1]);
            }
        }
    }
    return CLEARANCE - lowest;
}

export default class GripperScene {
    readonly config: GripperConfig;
    readonly world: XpbdWorld;
    readonly gripper: GripperBody;
    readonly object: PhysicsObject;
    private readonly height: number;
    private readonly size: Vec3;
    private asked: number[];
    /** Simulated time that is not yet stepped, and how long the closed fingers have been still. */
    private owed = 0;
    private still = 0;
    private lifting = false;
    private last: number[];

    constructor(config: GripperConfig, options: SceneOptions = {}) {
        this.config = config;
        this.world = new XpbdWorld();
        const description = options.object ?? CUBE;
        if (description.shape.type !== "box") {
            throw new Error("The scene takes a box for now");
        }
        this.size = description.shape.size;
        const [x, z] = options.offset ?? [0, 0];
        this.object = this.world.addObject(description, [x, this.size[1] / 2, z]);
        this.height = plateHeight(config);
        this.gripper = new GripperBody(this.world, config, [0, this.height, 0], options);
        this.asked = new Array(config.fingers).fill(0);
        this.last = this.gripper.angles();
    }

    /** The angles the program asks of the servos, one per finger (degrees). */
    setServos(asked: readonly number[]): void {
        for (let finger = 0; finger < this.config.fingers; finger++) {
            this.asked[finger] = Number.isFinite(asked[finger]) ? asked[finger] : 0;
            this.gripper.setServo(finger, this.asked[finger]);
        }
    }

    /** Advances the scene by this much simulated time, in whole steps of the physics. */
    advance(seconds: number): void {
        this.owed += Math.max(0, seconds);
        const dt = 1 / RATE;
        // Half a step of slack: a frame is rarely an exact number of steps long.
        while (this.owed >= dt / 2) {
            this.owed -= dt;
            this.lift(dt);
            this.world.step(dt);
        }
    }

    /** The lift that shows whether the object is held. */
    private lift(dt: number): void {
        const angles = this.gripper.angles();
        const closing = this.asked.some((angle) => angle >= OPEN_BELOW);
        const moving = angles.some((angle, finger) => Math.abs(angle - this.last[finger]) > 0.02);
        this.last = angles;
        this.still = closing && !moving ? this.still + dt : 0;
        if (!closing) {
            this.lifting = false;
        } else if (this.still >= SHOW_LIFT.after) {
            this.lifting = true;
        }
        const lifted = this.gripper.carried()[1];
        const step = SHOW_LIFT.speed * dt;
        let speed = 0;
        if (this.lifting && lifted < SHOW_LIFT.height - step / 2) {
            speed = SHOW_LIFT.speed;
        } else if (!this.lifting && lifted > step / 2) {
            speed = -SHOW_LIFT.speed;
        }
        this.gripper.setCarrySpeed([0, speed, 0]);
    }

    state(): SceneState {
        const lifted = this.gripper.carried()[1];
        const centre = this.object.centre();
        return {
            angles: this.gripper.angles(),
            bends: this.gripper.bends(),
            height: this.height + lifted,
            lifted,
            object: { centre, rotation: this.object.rotation(), size: this.size },
            held: centre[1] - this.size[1] / 2 > 0.005,
        };
    }
}
