/**
 * The physics trial of REFACTORING_PLAN.md A17.1: an object on the table is squeezed between two
 * flat plates that press with a largest force, lifted, held, put down and let go. It stands for a
 * gripper before there is one, and gives the numbers the engine is judged by. It only uses
 * `PhysicsWorld`, so the same trial runs on another engine.
 */
import type { ObjectDescription, PhysicsObject, PhysicsWorld, Pusher } from "./physics_world.ts";

/** The three kinds of object of the plan, with first guesses for their materials (to be measured, A17.6). */
export const TRIAL_OBJECTS: Record<"cube" | "sponge" | "cup", ObjectDescription> = {
    // The heaviest object the competition allows, as a hard block of 4 cm.
    cube: { name: "cube", shape: { type: "box", size: [0.04, 0.04, 0.04] }, material: { mass: 0.3, friction: 0.5, rigid: true } },
    // A dry kitchen sponge, held across its 6 cm.
    sponge: {
        name: "sponge",
        shape: { type: "box", size: [0.06, 0.03, 0.09] },
        material: { mass: 0.01, friction: 0.8, stiffness: 10000, damping: 0.01 },
        resolution: 7,
    },
    // A paper cup of 2 dl.
    cup: {
        name: "cup",
        shape: { type: "cup", bottomRadius: 0.025, topRadius: 0.036, height: 0.09 },
        material: { mass: 0.008, friction: 0.4, bendStiffness: 150, yieldStrain: 0.05, plasticLimit: 0.5 },
        resolution: 16,
    },
};

export interface TrialOptions {
    /** The largest force of each plate (newton). */
    force: number;
    /** How long the object is held in the air (seconds). */
    hold?: number;
    /** Steps per second. */
    rate?: number;
    /** At which share of the object's height the plates hold it. */
    gripHeight?: number;
    /** Called after every step, for a recording. */
    onStep?: (phase: string) => void;
}

export interface TrialResult {
    /** Whether the object left the table with the plates. */
    lifted: boolean;
    /** How far the object sank between the plates while it was held in the air (metres; 0 when it was not lifted). */
    slipped: number;
    /** The force on a plate while holding (newton). */
    holdForce: number;
    /** The distance between the plates while holding, as a share of the object's width. */
    squeezedTo: number;
    /** What is left of the squeeze once the object is free again. */
    damage: ReturnType<PhysicsObject["damage"]>;
    /** How high the object's centre is at the end, against the start (metres): 0 when it stands as before. */
    restHeight: number;
    /** Whether every number stayed a number. */
    sound: boolean;
}

const LIFT = 0.1;
const LIFT_SPEED = 0.1;
const CLOSE_SPEED = 0.05;
/** A fingertip with a TPU cap gives about a quarter of a millimetre under 5 N (a guess, to be measured). */
const SOFTNESS = 5e-5;
/** How long the arm takes to get up to speed and to stop (seconds). */
const RAMP = 0.2;
const PLATE = { thick: 0.005, half: 0.035 };

function widthOf(description: ObjectDescription): number {
    return description.shape.type === "box" ? description.shape.size[0] : 2 * description.shape.topRadius;
}

function heightOf(description: ObjectDescription): number {
    return description.shape.type === "box" ? description.shape.size[1] : description.shape.height;
}

export function squeezeAndLift(world: PhysicsWorld, description: ObjectDescription, options: TrialOptions): TrialResult {
    const rate = options.rate ?? 60;
    const dt = 1 / rate;
    const width = widthOf(description);
    const height = heightOf(description);
    const object = world.addObject(description, [0, height / 2, 0]);
    const gripY = height * (options.gripHeight ?? 0.5);
    const start = width / 2 + 0.015 + PLATE.thick;
    const plate = (side: number): Pusher => world.addPusher({
        halfSize: [PLATE.thick, Math.min(PLATE.half, height * 0.35), PLATE.half],
        position: [side * start, Math.max(gripY, Math.min(PLATE.half, height * 0.35) + 0.002), 0],
        axis: [-side, 0, 0],
        softness: SOFTNESS,
        maxForce: options.force,
        maxSpeed: CLOSE_SPEED,
        friction: 1,
    });
    const plates = [plate(-1), plate(1)];
    const gap = () => plates[1].centre()[0] - plates[0].centre()[0] - 2 * PLATE.thick;
    let sound = true;
    const run = (seconds: number, phase: string, each?: () => void) => {
        for (let k = 0; k < Math.round(seconds * rate); k++) {
            world.step(dt);
            const centre = object.centre();
            sound = sound && Number.isFinite(centre[0] + centre[1] + centre[2]) && Math.abs(centre[1]) < 10;
            each?.();
            options.onStep?.(phase);
        }
    };

    // The arm carries the plates up or down: it speeds up, goes and slows down, as an arm does.
    const carry = (distance: number, phase: string) => {
        const steps = Math.round((Math.abs(distance) / LIFT_SPEED + RAMP) * rate);
        const ramp = Math.round(RAMP * rate);
        for (let k = 0; k < steps; k++) {
            const share = Math.min(1, (k + 1) / ramp, (steps - k) / ramp);
            plates.forEach((p) => p.setCarrySpeed([0, Math.sign(distance) * LIFT_SPEED * share, 0]));
            run(1 / rate, phase);
        }
        plates.forEach((p) => p.setCarrySpeed([0, 0, 0]));
    };

    run(0.3, "rest");
    const before = object.centre()[1];
    plates.forEach((p) => p.setTarget(start)); // further than the object allows: they stop on it
    run(1.2, "close");
    carry(LIFT, "lift");
    run(0.3, "settle");
    const heldAt = object.centre()[1];
    const lifted = heldAt - before > LIFT * 0.5;
    let force = 0, squeezed = 0, samples = 0;
    run(options.hold ?? 2, "hold", () => {
        force += (plates[0].force() + plates[1].force()) / 2;
        squeezed += gap() / width;
        samples++;
    });
    const slipped = lifted ? heldAt - object.centre()[1] : 0;
    carry(-LIFT, "lower");
    plates.forEach((p) => p.setTarget(0));
    run(1.5, "open");
    return {
        lifted,
        slipped,
        holdForce: force / samples,
        squeezedTo: squeezed / samples,
        damage: object.damage(),
        restHeight: object.centre()[1] - before,
        sound,
    };
}
