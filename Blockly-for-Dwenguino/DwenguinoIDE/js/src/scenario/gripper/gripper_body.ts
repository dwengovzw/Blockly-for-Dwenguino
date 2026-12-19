/**
 * A kit gripper as bodies in the physics (REFACTORING_PLAN.md A17.3). Each finger is a linkage:
 * its servo is the motor, with the speed and the torque of an MG90s, and the blocks around its
 * parts (gripper_kit.ts) are what can touch an object. A flexible finger also gives at the two
 * places where it bends. The plate is a linkage that does not move by itself. All of them are
 * carried together, as the arm will do.
 */
import { CLOSED_AT, FLEXIBLE_BENDS, KIT, contactBoxes, fingerBoxes, fingerFrame, fingerPose, multiply, reachable, type GripperConfig, type Mat4 } from "./gripper_kit.ts";
import type { Linkage, MovedBox, PhysicsWorld, Vec3 } from "./physics/physics_world.ts";

const PI = 3.141592653589793;
const TO_DEGREES = 180 / PI;
const TO_RADIANS = PI / 180;

/**
 * What a finger is like to touch. Guesses, until the filmed grasps of A17.6: the soft cap of the
 * sensor module gives most and holds best, bare printed plastic least.
 */
export const FINGER_SURFACE = {
    /** Friction against an object. */
    friction: { sensor: 0.9, plain: 0.4, flexible: 0.6 },
    /**
     * How much the face gives (metre per newton): half a millimetre for the cap under the largest
     * force of a finger. It has to stay well under half the thickness of the thinnest block, or
     * what is pressed into a block would come out at its back.
     */
    softness: { sensor: 5e-5, plain: 2e-5, flexible: 5e-5 },
};

export interface GripperBodyOptions {
    /** The largest torque of a servo (newton metre), when it is not that of the kit's servo. */
    servoTorque?: number;
}

export default class GripperBody {
    readonly config: GripperConfig;
    private readonly fingers: Linkage[] = [];
    private readonly plate: Linkage;

    /** `wrist` is where the middle of the plate's face that carries the fingers is. */
    constructor(world: PhysicsWorld, config: GripperConfig, wrist: Vec3, options: GripperBodyOptions = {}) {
        this.config = config;
        const hung: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, wrist[0], wrist[1], wrist[2], 1];
        const surface = config.mechanism === "flexible" ? "flexible" : config.fingertip;
        const friction = FINGER_SURFACE.friction[surface], softness = FINGER_SURFACE.softness[surface];
        const plateBoxes = contactBoxes(config, []).filter((box) => box.finger < 0).map((box): MovedBox => ({ half: box.half as unknown as Vec3, matrix: multiply(hung, box.matrix) }));
        this.plate = world.addLinkage({ boxes: () => plateBoxes, softness, friction, maxForce: 0, maxSpeed: 0 });
        // The blocks of a finger, each with the group it moves with.
        const blocks = fingerBoxes(config);
        for (let finger = 0; finger < config.fingers; finger++) {
            const frame = multiply(hung, fingerFrame(finger, config.fingers));
            this.fingers.push(world.addLinkage({
                boxes: (q) => {
                    const pose = fingerPose(config.mechanism, q[0] * TO_DEGREES, q.length > 1 ? [q[1], q[2]] : undefined);
                    return blocks.map((block) => ({ half: block.half as unknown as Vec3, matrix: multiply(frame, multiply(pose.groups[block.group], block.matrix)) }));
                },
                springs: config.mechanism === "flexible" ? Array.from({ length: FLEXIBLE_BENDS }, () => ({ stiffness: KIT.flexible.stiffness })) : [],
                softness, friction,
                maxForce: options.servoTorque ?? KIT.servoTorque,
                maxSpeed: KIT.servoSpeed * TO_RADIANS,
            }));
        }
    }

    /** The angle a program asks of the servo of this finger (degrees): the servo goes there at its own speed, as far as its mechanism goes. */
    setServo(finger: number, degrees: number): void {
        this.fingers[finger]?.setTarget(reachable(this.config.mechanism, degrees) * TO_RADIANS);
    }

    /** Carries the whole gripper (metres per second). */
    setCarrySpeed(velocity: Vec3): void {
        this.plate.setCarrySpeed(velocity);
        this.fingers.forEach((finger) => finger.setCarrySpeed(velocity));
    }

    /** The force of the objects on the whole gripper, over the last step (newton): what the arm feels. */
    load(): Vec3 {
        let [x, y, z] = this.plate.load();
        for (const finger of this.fingers) {
            const load = finger.load();
            x += load[0];
            y += load[1];
            z += load[2];
        }
        return [x, y, z];
    }

    /** How far the gripper has been carried from where it was made. */
    carried(): Vec3 {
        return this.plate.carried();
    }

    /** Where each finger's servo is (degrees). */
    angles(): number[] {
        return this.fingers.map((finger) => Math.min(CLOSED_AT[this.config.mechanism], Math.max(0, finger.coordinates()[0] * TO_DEGREES)));
    }

    /** How far each flexible finger is bent at its two places (radians); empty for the other fingers. */
    bends(): number[][] {
        return this.fingers.map((finger) => finger.coordinates().slice(1));
    }

    /** The force of the objects on one finger, over the last step (newton). */
    fingerLoad(finger: number): Vec3 {
        return this.fingers[finger]?.load() ?? [0, 0, 0];
    }

    /** The torque each servo holds against (newton metre). */
    torques(): number[] {
        return this.fingers.map((finger) => finger.force());
    }
}
