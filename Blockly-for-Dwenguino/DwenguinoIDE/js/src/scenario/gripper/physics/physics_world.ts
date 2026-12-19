/**
 * The physics of the pick-and-place scene (REFACTORING_PLAN.md A17), as the rest of the scenario
 * sees it. The scene, the task and the view only know this file, so that the engine behind it can
 * be changed: today the own solver in `xpbd/`.
 *
 * Units: metres, kilograms, seconds, newtons. The y axis points up and the table is the plane
 * y = 0. A world advances in fixed steps of simulated time and uses no clock and no random
 * numbers: the same calls give the same numbers on every computer.
 */

export type Vec3 = readonly [number, number, number];
/** A rotation as a quaternion: x, y, z, w. */
export type Quat = readonly [number, number, number, number];

export type ObjectShape =
    /** A block, by its three sizes. */
    | { type: "box"; size: Vec3 }
    /** A rounded solid (an egg shape) that fits in these three sizes; a soft object only. */
    | { type: "ellipsoid"; size: Vec3 }
    /** A cup that is open at the top: a thin wall around the y axis, with a bottom. */
    | { type: "cup"; bottomRadius: number; topRadius: number; height: number };

export interface ObjectMaterial {
    /** The mass of the whole object. */
    mass: number;
    /** Friction against a finger and the table (the coefficient; the pair uses the smaller of both). */
    friction: number;
    /** A rigid object does not deform; the rest of the material is then not used. */
    rigid?: boolean;
    /** How stiff a solid object is (Young's modulus, pascal). */
    stiffness?: number;
    /** How stiff the wall of a thin object is: the force per metre that one point of the wall is pushed out of its shape. */
    bendStiffness?: number;
    /** How slowly a soft object comes back to its shape (seconds): a sponge slowly, paper at once. */
    damping?: number;
    /** Pushed further out of shape than this share of the size of a piece of it, the material does not come back all the way (a dent). Absent: it always comes back. */
    yieldStrain?: number;
    /** The largest dent, as such a share. */
    plasticLimit?: number;
    /** Past this share the material falls apart there. Absent: it never does. */
    breakStrain?: number;
}

export interface ObjectDescription {
    name: string;
    shape: ObjectShape;
    material: ObjectMaterial;
    /** How many points the object is made of along its longest side (a soft object only). */
    resolution?: number;
}

/** What happened to an object for good. */
export interface Damage {
    /** How far the shape is from what it was, once it is left alone: the mean distance of its points, as a share of its size. */
    deformed: number;
    /** The share of the material that gave way for good (0 to 1). */
    yielded: number;
    /** The share of the material that tore (0 to 1). */
    torn: number;
}

export interface PhysicsObject {
    readonly description: ObjectDescription;
    /** The centre of the object. */
    centre(): Vec3;
    /** How the object is turned (for a soft object: the best fitting turn of its first shape). */
    rotation(): Quat;
    /** The points of a soft object, x y z after each other, for the view; empty for a rigid one. */
    points(): Float64Array;
    /**
     * The outside of a soft object for the view: triangles between its points (three numbers of
     * points each), and how far the real surface lies outside those points. Null for a rigid one.
     */
    skin(): { triangles: readonly number[]; radius: number } | null;
    damage(): Damage;
}

/**
 * A body that is pushed along one line by a motor as a servo has: it goes to its target with at
 * most `maxSpeed`, presses with at most `maxForce`, and only gives way to a clearly larger force. On an object it stops
 * instead of going through it. A finger of a gripper is such a body; the trial uses two flat plates.
 */
export interface PusherDescription {
    /** Half of its three sizes (a block). */
    halfSize: Vec3;
    /** Where its centre is with travel 0. */
    position: Vec3;
    /** The line it moves along. */
    axis: Vec3;
    /** How much its face gives under a force (metre per newton): a fingertip with a soft cap gives more. */
    softness: number;
    maxForce: number;
    maxSpeed: number;
    friction: number;
}

export interface Pusher {
    /** How far along its line it should be. */
    setTarget(travel: number): void;
    /** Carries the pusher as a whole (the arm moving the gripper): metres per second. */
    setCarrySpeed(velocity: Vec3): void;
    /** How far along its line it is. */
    travel(): number;
    centre(): Vec3;
    /** The force of the object on it along its line, over the last step (newton, 0 when free). */
    force(): number;
}

/** A block of a linkage: half its three sizes, and its place as a 4x4 matrix by columns (it only turns and moves). */
export interface MovedBox {
    half: Vec3;
    matrix: readonly number[];
}

/**
 * A set of blocks that move together by a few numbers, its coordinates: a finger of a gripper.
 * The first coordinate is turned by a motor as a servo has: it goes to its target with at most
 * `maxSpeed`, presses with at most `maxForce` and only gives way to a clearly larger force. The
 * other coordinates are places where the linkage gives like a spring. When a coordinate is an
 * angle (radians), its speed is in radians per second and its force and stiffness in newton metre.
 */
export interface LinkageDescription {
    /**
     * Where the blocks are for these coordinates: always the same blocks in the same order. It is
     * asked often, and may only use +, -, *, / and the square root (or physics/xpbd/det_math.ts),
     * so that a run gives the same numbers in every browser.
     */
    boxes(coordinates: readonly number[]): MovedBox[];
    /** The places that give, after the motor's coordinate. */
    springs?: { stiffness: number }[];
    /** How much its faces give under a force (metre per newton). */
    softness: number;
    maxForce: number;
    maxSpeed: number;
    friction: number;
}

export interface Linkage {
    /** Where the motor's coordinate should be. */
    setTarget(value: number): void;
    /** Carries the linkage as a whole (the arm moving the gripper): metres per second. */
    setCarrySpeed(velocity: Vec3): void;
    coordinates(): number[];
    /** How far it has been carried. */
    carried(): Vec3;
    /** The force of the objects on the motor's coordinate, over the last step (0 when free). */
    force(): number;
    /** The force of the objects on the linkage as a whole, over the last step (newton): what the arm that carries it feels. */
    load(): Vec3;
    touching(): boolean;
}

export interface PhysicsWorld {
    /** Simulated seconds since the world was made. */
    readonly time: number;
    addObject(description: ObjectDescription, position: Vec3): PhysicsObject;
    addPusher(description: PusherDescription): Pusher;
    addLinkage(description: LinkageDescription): Linkage;
    /** Advances the world by one step of this length (the caller always uses the same length). */
    step(dt: number): void;
}
