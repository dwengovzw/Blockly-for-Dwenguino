/**
 * The own solver of the pick-and-place physics (REFACTORING_PLAN.md A17.1), of the position-based
 * kind (XPBD with small steps). Every step is cut in substeps; in each, everything moves freely,
 * then the groups of the soft objects and the contacts are put right by moving positions, and the
 * speeds follow from how far everything moved.
 *
 * - A soft object is points in groups (`bodies.ts`): a group is pulled back to its own shape,
 *   keeps part of a new shape when it is pushed past its yield, and falls apart past its
 *   tearing point.
 * - A rigid object is one body with points on its surface that can touch.
 * - A linkage is a set of blocks whose places follow from a few numbers (its coordinates): the
 *   first is turned by a motor as a servo has, the others are places where it gives like a
 *   spring. Its faces give a little (a fingertip has a soft cap), so the force on it grows as it
 *   presses on; the motor goes on until that force is its largest force, and gives way to a force
 *   that is clearly larger. A pusher is the simplest linkage: one block on one line.
 * - A rigid object and a linkage touch both ways: the points of the object's surface against the
 *   blocks, and the corners and faces of the blocks against the object.
 * - Friction holds a point where it touches as long as the force along the surface stays under
 *   the friction coefficient times the force into it.
 *
 * Only +, -, *, / and the square root are used while stepping, so a run gives the same numbers
 * in every browser.
 */
import type { Damage, Linkage, LinkageDescription, MovedBox, ObjectDescription, PhysicsObject, PhysicsWorld, Pusher, PusherDescription, Quat, Vec3 } from "../physics_world.ts";
import { pointBody } from "./bodies.ts";
import { detCos, detSin } from "./det_math.ts";

const GRAVITY = 9.81;
/** Sliding friction as a share of the friction that holds. */
const SLIDING = 0.8;
/** The share a motor moves per substep of the way to where the force on it is its largest force. */
const PUSHER_EASE = 0.5;
/** A motor that is held by less than this share of its largest force counts as free. */
const STALLED = 0.001;
/** The share of the newest force in the force "over some time" that a motor's gears are judged on, per substep. */
const STEADY = 0.05;
/** How fast a place that gives like a spring moves at most (its coordinate per second). */
const SPRING_SPEED = 20;
/** How far a coordinate is put ahead to see which way each block then moves. */
const AHEAD = 1e-4;
/** And how far a coordinate may go before that is looked at again. */
const RATE_HOLDS = 0.002;
/** The points of a block that are tried against a rigid object: its corners and the middles of its faces. */
const SAMPLES: number[][] = [];
for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) SAMPLES.push([x, y, z]);
for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) SAMPLES.push([0, 1, 2].map((k) => (k === axis ? side : 0)));
/** Blocks further from an object than this are not looked at (metres). */
const NEAR = 0.005;
/** Places of a rigid object that are closer than this to something are gone over in a substep: it moves less than this in one. */
const CLOSE = 0.001;
/** A servo's gears: it is pushed back by this many times the force it can push with itself. */
const BACK_DRIVE = 1.15;
/** How often the points of a rigid body are gone over to push it out of what it touches. */
const RIGID_SWEEPS = 4;
/** And how often to hold it by friction where it touches. */
const HOLD_SWEEPS = 4;

export interface XpbdOptions {
    /** Substeps per step. More makes stiff materials stiffer and costs time in proportion. */
    substeps?: number;
    /** The friction of the table. */
    tableFriction?: number;
}

interface BoxState {
    /** Its number among all blocks of the world. */
    index: number;
    linkage: LinkageState;
    half: [number, number, number];
    /** The radius of a ball around it. */
    reach: number;
    /** Its frame: its three axes after each other, then its centre. Now, and at the start of the substep. */
    frame: Float64Array;
    prev: Float64Array;
    /** Its frame for the linkage's coordinates alone, before the linkage is carried. */
    raw: Float64Array;
    /** Per coordinate of its linkage: how fast its frame changes with that coordinate. */
    rate: Float64Array[];
}

interface LinkageState {
    index: number;
    describe: (coordinates: readonly number[]) => MovedBox[];
    boxes: BoxState[];
    /** Its coordinates: the motor's first, then the places that give. */
    q: number[];
    /** The coordinates its blocks were last placed for, and those their rates were last worked out for. */
    posed: number[];
    rated: number[];
    target: number;
    maxForce: number;
    maxSpeed: number;
    /** Per coordinate that gives: how stiff (0 for the motor's). */
    stiffness: number[];
    friction: number;
    /** How much its faces give (metre per newton). */
    softness: number;
    base: [number, number, number];
    carry: [number, number, number];
    /** How many points touch it in this substep and touched it in the last: they share its face. */
    touching: number;
    touched: number;
    /** Per coordinate: the push on the objects along the way that coordinate moves the block, in this substep. */
    pushed: number[];
    /** Per coordinate: how much of the pushes was along that way (their squares, weighted by the push), and all pushes. */
    leverSum: number[];
    pushSum: number;
    lever: number[];
    /** Per coordinate: the force of the objects on it, in the last substep (signed). */
    reaction: number[];
    /** The force on the motor's coordinate over some time. */
    steady: number;
    /** How much the motor's coordinate moved the face it last pushed with (as `lever`). */
    grip: number;
    pushedInStep: number;
    force: number;
    /** All the pushes on the objects in this step, as one arrow, and the force of the objects on the whole linkage over the last step. */
    pushedAll: [number, number, number];
    load: [number, number, number];
}

interface SoftState {
    description: ObjectDescription;
    first: number;
    count: number;
    firstGroup: number;
    groupCount: number;
    touchBeyond: number;
    /** The first shape, around its centre. */
    shape: Float64Array;
    friction: number;
    size: number;
}

interface RigidState {
    description: ObjectDescription;
    x: [number, number, number];
    q: [number, number, number, number];
    xPrev: [number, number, number];
    qPrev: [number, number, number, number];
    v: [number, number, number];
    omega: [number, number, number];
    invMass: number;
    invInertia: Vec3;
    /** The points of its surface that can touch, in its own frame. */
    surface: Float64Array;
    friction: number;
    half: [number, number, number];
    reach: number;
    /** Per place it can touch (each point with the table and with each block; each block's points with it): the push and the hold of this substep, the way out, and the place on the body. */
    pushSum: Float64Array;
    holdSum: Float64Array;
    normal: Float64Array;
    local: Float64Array;
}

// --- small vector and quaternion helpers (out parameters, no garbage while stepping) ---

function rotate(q: readonly number[], x: number, y: number, z: number, out: number[]): void {
    // v + 2 q.w (q.xyz × v) + 2 q.xyz × (q.xyz × v)
    const tx = 2 * (q[1] * z - q[2] * y);
    const ty = 2 * (q[2] * x - q[0] * z);
    const tz = 2 * (q[0] * y - q[1] * x);
    out[0] = x + q[3] * tx + (q[1] * tz - q[2] * ty);
    out[1] = y + q[3] * ty + (q[2] * tx - q[0] * tz);
    out[2] = z + q[3] * tz + (q[0] * ty - q[1] * tx);
}

function rotateBack(q: readonly number[], x: number, y: number, z: number, out: number[]): void {
    const tx = -2 * (q[1] * z - q[2] * y);
    const ty = -2 * (q[2] * x - q[0] * z);
    const tz = -2 * (q[0] * y - q[1] * x);
    out[0] = x + q[3] * tx - (q[1] * tz - q[2] * ty);
    out[1] = y + q[3] * ty - (q[2] * tx - q[0] * tz);
    out[2] = z + q[3] * tz - (q[0] * ty - q[1] * tx);
}

function normalise(q: number[]): void {
    const length = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]);
    q[0] /= length;
    q[1] /= length;
    q[2] /= length;
    q[3] /= length;
}

/** The turn that brings the shape `from` closest to the points `to` (both around their centres). */
function bestTurn(from: Float64Array, to: Float64Array, first: number, count: number, centre: Vec3): [number, number, number, number] {
    // The matrix of the sum of to * from^T, by columns.
    const a = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let k = 0; k < count; k++) {
        const px = to[3 * (first + k)] - centre[0];
        const py = to[3 * (first + k) + 1] - centre[1];
        const pz = to[3 * (first + k) + 2] - centre[2];
        for (let c = 0; c < 3; c++) {
            const s = from[3 * k + c];
            a[3 * c] += px * s;
            a[3 * c + 1] += py * s;
            a[3 * c + 2] += pz * s;
        }
    }
    const q: [number, number, number, number] = [0, 0, 0, 1];
    turnTowards(a, q, 30);
    return q;
}

const col = [0, 0, 0];

/** Turns `q` towards the turn that is closest to the matrix `a` (by columns), in at most so many rounds. */
function turnTowards(a: number[], q: number[], rounds: number): void {
    for (let round = 0; round < rounds; round++) {
        let wx = 0, wy = 0, wz = 0, dot = 0;
        for (let c = 0; c < 3; c++) {
            rotate(q, c === 0 ? 1 : 0, c === 1 ? 1 : 0, c === 2 ? 1 : 0, col);
            const ax = a[3 * c], ay = a[3 * c + 1], az = a[3 * c + 2];
            wx += col[1] * az - col[2] * ay;
            wy += col[2] * ax - col[0] * az;
            wz += col[0] * ay - col[1] * ax;
            dot += col[0] * ax + col[1] * ay + col[2] * az;
        }
        const scale = 1 / (Math.abs(dot) + 1e-12);
        wx *= scale;
        wy *= scale;
        wz *= scale;
        const angle = Math.sqrt(wx * wx + wy * wy + wz * wz);
        if (angle < 1e-10) {
            return;
        }
        const s = detSin(angle / 2) / angle;
        const c = detCos(angle / 2);
        const qx = q[0], qy = q[1], qz = q[2], qw = q[3];
        // (w * s, c) times q
        q[0] = c * qx + wx * s * qw + (wy * s * qz - wz * s * qy);
        q[1] = c * qy + wy * s * qw + (wz * s * qx - wx * s * qz);
        q[2] = c * qz + wz * s * qw + (wx * s * qy - wy * s * qx);
        q[3] = c * qw - (wx * s * qx + wy * s * qy + wz * s * qz);
        normalise(q);
    }
}

export class XpbdWorld implements PhysicsWorld {
    time = 0;
    readonly substeps: number;
    private readonly tableFriction: number;

    // The points of all soft objects.
    private count = 0;
    private pos = new Float64Array(0);
    private prev = new Float64Array(0);
    private vel = new Float64Array(0);
    private invMass = new Float64Array(0);
    private radius = new Float64Array(0);
    private owner = new Int32Array(0);

    // Their groups, and for every member of a group its place in the group's shape.
    private groupCount = 0;
    private groupStart = new Int32Array(0);
    private groupSize = new Int32Array(0);
    private groupTurn = new Float64Array(0);
    private groupStiffness = new Float64Array(0);
    private groupDamping = new Float64Array(0);
    private groupYield = new Float64Array(0);
    private groupLimit = new Float64Array(0);
    private groupTear = new Float64Array(0);
    private groupWhole = new Uint8Array(0);
    private memberCount = 0;
    private memberPoint = new Int32Array(0);
    private memberPlace = new Float64Array(0);
    private memberPlace0 = new Float64Array(0);
    /** How far each member was from its place after the last substep, and how far it is moved in this one. */
    private memberOff = new Float64Array(0);
    private memberMove = new Float64Array(0);

    private soft: SoftState[] = [];
    private rigid: RigidState[] = [];
    private linkages: LinkageState[] = [];
    private boxes: BoxState[] = [];
    private near: BoxState[] = [];
    /** The places where a rigid body may touch in this substep, four numbers each: where its sums are kept, the block (-1: the table), the point of its surface, the point of the block. */
    private places: number[] = [];
    private touches: number[] = [];
    /** Pairs of points of a thin object that are close and are not neighbours: they may touch. */
    private pairs: number[] = [];
    /** Per soft point and block: the side (1 to 6) the point came into the block from, 0 when outside. */
    private sides = new Int8Array(0);
    private substepCount = 0;
    /** The length of a substep. */
    private h = 0;

    private readonly a = [0, 0, 0];
    private readonly b = [0, 0, 0];
    private readonly c = [0, 0, 0];
    private readonly d = [0, 0, 0];
    private readonly matrix = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    private readonly turn = [0, 0, 0, 1];
    private readonly hit = { depth: 0, nx: 0, ny: 0, nz: 0 };

    constructor(options: XpbdOptions = {}) {
        this.substeps = options.substeps ?? 20;
        this.tableFriction = options.tableFriction ?? 0.6;
    }

    addObject(description: ObjectDescription, position: Vec3): PhysicsObject {
        return description.material.rigid ? this.addRigid(description, position) : this.addSoft(description, position);
    }

    private addSoft(description: ObjectDescription, position: Vec3): PhysicsObject {
        const body = pointBody(description);
        const n = body.points.length / 3;
        // Around the middle of its box, so that `position` is the object's centre.
        const mid = [0, 1, 2].map((axis) => {
            let low = Infinity, high = -Infinity;
            for (let k = 0; k < n; k++) {
                low = Math.min(low, body.points[3 * k + axis]);
                high = Math.max(high, body.points[3 * k + axis]);
            }
            return (low + high) / 2;
        });
        const first = this.count;
        const grow = <T extends Float64Array | Int32Array | Uint8Array>(old: T, size: number): T => {
            const next = new (old.constructor as new (size: number) => T)(size);
            next.set(old);
            return next;
        };
        this.count += n;
        this.pos = grow(this.pos, 3 * this.count);
        this.prev = grow(this.prev, 3 * this.count);
        this.vel = grow(this.vel, 3 * this.count);
        this.invMass = grow(this.invMass, this.count);
        this.radius = grow(this.radius, this.count);
        this.owner = grow(this.owner, this.count);
        const shape = new Float64Array(3 * n);
        let cx = 0, cy = 0, cz = 0;
        for (let k = 0; k < n; k++) {
            for (let axis = 0; axis < 3; axis++) {
                this.pos[3 * (first + k) + axis] = body.points[3 * k + axis] - mid[axis] + position[axis];
            }
            cx += body.points[3 * k] / n;
            cy += body.points[3 * k + 1] / n;
            cz += body.points[3 * k + 2] / n;
            this.invMass[first + k] = n / description.material.mass;
            this.radius[first + k] = body.radius;
            this.owner[first + k] = this.soft.length;
        }
        for (let k = 0; k < n; k++) {
            shape[3 * k] = body.points[3 * k] - cx;
            shape[3 * k + 1] = body.points[3 * k + 1] - cy;
            shape[3 * k + 2] = body.points[3 * k + 2] - cz;
        }
        this.prev.set(this.pos);

        const material = description.material;
        const firstGroup = this.groupCount;
        const firstMember = this.memberCount;
        this.groupCount += body.groups.length;
        this.memberCount += body.groups.reduce((sum, group) => sum + group.points.length, 0);
        this.groupStart = grow(this.groupStart, this.groupCount);
        this.groupSize = grow(this.groupSize, this.groupCount);
        this.groupTurn = grow(this.groupTurn, 4 * this.groupCount);
        this.groupStiffness = grow(this.groupStiffness, this.groupCount);
        this.groupDamping = grow(this.groupDamping, this.groupCount);
        this.groupYield = grow(this.groupYield, this.groupCount);
        this.groupLimit = grow(this.groupLimit, this.groupCount);
        this.groupTear = grow(this.groupTear, this.groupCount);
        this.groupWhole = grow(this.groupWhole, this.groupCount);
        this.memberPoint = grow(this.memberPoint, this.memberCount);
        this.memberPlace = grow(this.memberPlace, 3 * this.memberCount);
        this.memberPlace0 = grow(this.memberPlace0, 3 * this.memberCount);
        this.memberOff = grow(this.memberOff, 3 * this.memberCount);
        this.memberMove = grow(this.memberMove, 3 * this.memberCount);
        let member = firstMember;
        body.groups.forEach((group, k) => {
            const at = firstGroup + k;
            const size = group.points.length;
            const mid = [0, 0, 0];
            group.points.forEach((point) => {
                for (let axis = 0; axis < 3; axis++) {
                    mid[axis] += body.points[3 * point + axis] / size;
                }
            });
            // The group's own size: strains of the material are told against it.
            let spread = 0;
            group.points.forEach((point) => {
                for (let axis = 0; axis < 3; axis++) {
                    const place = body.points[3 * point + axis] - mid[axis];
                    this.memberPlace[3 * member + axis] = place;
                    this.memberPlace0[3 * member + axis] = place;
                    spread += (place * place) / size;
                }
                this.memberPoint[member++] = first + point;
            });
            spread = Math.sqrt(spread);
            this.groupStart[at] = member - size;
            this.groupSize[at] = size;
            this.groupTurn[4 * at + 3] = 1;
            this.groupStiffness[at] = group.stiffness;
            this.groupDamping[at] = material.damping ?? 0;
            this.groupYield[at] = (material.yieldStrain ?? 0) * spread;
            this.groupLimit[at] = (material.plasticLimit ?? 0) * spread;
            this.groupTear[at] = (material.breakStrain ?? 0) * spread;
            this.groupWhole[at] = 1;
        });
        const state: SoftState = {
            description, first, count: n, firstGroup, groupCount: body.groups.length, touchBeyond: body.touchBeyond, shape,
            friction: material.friction, size: body.size,
        };
        this.soft.push(state);
        return {
            description,
            centre: () => this.softCentre(state),
            rotation: () => bestTurn(state.shape, this.pos, state.first, state.count, this.softCentre(state)),
            points: () => this.pos.subarray(3 * state.first, 3 * (state.first + state.count)),
            skin: () => ({ triangles: body.skin, radius: body.radius }),
            damage: () => this.softDamage(state),
        };
    }

    private softCentre(state: SoftState): Vec3 {
        let x = 0, y = 0, z = 0;
        for (let k = state.first; k < state.first + state.count; k++) {
            x += this.pos[3 * k];
            y += this.pos[3 * k + 1];
            z += this.pos[3 * k + 2];
        }
        return [x / state.count, y / state.count, z / state.count];
    }

    private softDamage(state: SoftState): Damage {
        const centre = this.softCentre(state);
        const q = bestTurn(state.shape, this.pos, state.first, state.count, centre);
        const at = [0, 0, 0];
        let far = 0;
        for (let k = 0; k < state.count; k++) {
            rotate(q, state.shape[3 * k], state.shape[3 * k + 1], state.shape[3 * k + 2], at);
            const p = 3 * (state.first + k);
            far += Math.sqrt((this.pos[p] - centre[0] - at[0]) ** 2 + (this.pos[p + 1] - centre[1] - at[1]) ** 2 + (this.pos[p + 2] - centre[2] - at[2]) ** 2);
        }
        let members = 0, yielded = 0, torn = 0;
        for (let g = state.firstGroup; g < state.firstGroup + state.groupCount; g++) {
            torn += this.groupWhole[g] ? 0 : 1;
            for (let m = this.groupStart[g]; m < this.groupStart[g] + this.groupSize[g]; m++) {
                members++;
                const moved = Math.abs(this.memberPlace[3 * m] - this.memberPlace0[3 * m]) + Math.abs(this.memberPlace[3 * m + 1] - this.memberPlace0[3 * m + 1]) + Math.abs(this.memberPlace[3 * m + 2] - this.memberPlace0[3 * m + 2]);
                yielded += moved > 1e-9 ? 1 : 0;
            }
        }
        return { deformed: far / state.count / state.size, yielded: members ? yielded / members : 0, torn: state.groupCount ? torn / state.groupCount : 0 };
    }

    private addRigid(description: ObjectDescription, position: Vec3): PhysicsObject {
        if (description.shape.type !== "box") {
            throw new Error("A rigid object is a box for now");
        }
        const [sx, sy, sz] = description.shape.size;
        const mass = description.material.mass;
        // Points on each face, edges and corners included.
        const per = 4;
        const surface: number[] = [];
        const half = [sx / 2, sy / 2, sz / 2];
        for (let axis = 0; axis < 3; axis++) {
            const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
            for (const side of [-1, 1]) {
                for (let i = 0; i < per; i++) {
                    for (let j = 0; j < per; j++) {
                        const point = [0, 0, 0];
                        point[axis] = side * half[axis];
                        point[u] = ((2 * i) / (per - 1) - 1) * half[u];
                        point[v] = ((2 * j) / (per - 1) - 1) * half[v];
                        surface.push(point[0], point[1], point[2]);
                    }
                }
            }
        }
        const state: RigidState = {
            description,
            x: [position[0], position[1], position[2]], q: [0, 0, 0, 1],
            xPrev: [position[0], position[1], position[2]], qPrev: [0, 0, 0, 1],
            v: [0, 0, 0], omega: [0, 0, 0],
            invMass: 1 / mass,
            invInertia: [12 / (mass * (sy * sy + sz * sz)), 12 / (mass * (sx * sx + sz * sz)), 12 / (mass * (sx * sx + sy * sy))],
            surface: new Float64Array(surface),
            friction: description.material.friction,
            half: [sx / 2, sy / 2, sz / 2], reach: Math.sqrt(sx * sx + sy * sy + sz * sz) / 2,
            pushSum: new Float64Array(0), holdSum: new Float64Array(0), normal: new Float64Array(0), local: new Float64Array(0),
        };
        this.rigid.push(state);
        return {
            description,
            centre: () => [state.x[0], state.x[1], state.x[2]],
            rotation: () => [state.q[0], state.q[1], state.q[2], state.q[3]] as Quat,
            points: () => new Float64Array(0),
            skin: () => null,
            damage: () => ({ deformed: 0, yielded: 0, torn: 0 }),
        };
    }

    addLinkage(description: LinkageDescription): Linkage {
        const springs = description.springs ?? [];
        const count = 1 + springs.length;
        const state: LinkageState = {
            index: this.linkages.length,
            describe: description.boxes,
            boxes: [],
            q: new Array(count).fill(0), posed: [], rated: [],
            target: 0,
            maxForce: description.maxForce, maxSpeed: description.maxSpeed,
            stiffness: [0, ...springs.map((spring) => spring.stiffness)],
            friction: description.friction, softness: description.softness,
            base: [0, 0, 0], carry: [0, 0, 0],
            touching: 0, touched: 1,
            pushed: new Array(count).fill(0), leverSum: new Array(count).fill(0), pushSum: 0, lever: new Array(count).fill(0),
            reaction: new Array(count).fill(0), steady: 0, grip: 0, pushedInStep: 0, force: 0, pushedAll: [0, 0, 0], load: [0, 0, 0],
        };
        for (const moved of description.boxes(state.q)) {
            const [hx, hy, hz] = moved.half;
            const frames = () => Array.from({ length: count }, () => new Float64Array(12));
            const box: BoxState = {
                index: this.boxes.length, linkage: state, half: [hx, hy, hz], reach: Math.sqrt(hx * hx + hy * hy + hz * hz),
                frame: new Float64Array(12), prev: new Float64Array(12), raw: new Float64Array(12), rate: frames(),
            };
            state.boxes.push(box);
            this.boxes.push(box);
        }
        this.linkages.push(state);
        this.pose(state);
        for (const box of state.boxes) {
            box.prev.set(box.frame);
        }
        return {
            setTarget: (value) => { state.target = value; },
            setCarrySpeed: (velocity) => { state.carry = [velocity[0], velocity[1], velocity[2]]; },
            coordinates: () => [...state.q],
            carried: () => [state.base[0], state.base[1], state.base[2]],
            force: () => state.force,
            load: () => [state.load[0], state.load[1], state.load[2]],
            touching: () => state.touched > 0 && state.force > 0,
        };
    }

    addPusher(description: PusherDescription): Pusher {
        const length = Math.sqrt(description.axis[0] * description.axis[0] + description.axis[1] * description.axis[1] + description.axis[2] * description.axis[2]);
        const axis = [description.axis[0] / length, description.axis[1] / length, description.axis[2] / length];
        const [x, y, z] = description.position;
        const place = (travel: number): Vec3 => [x + axis[0] * travel, y + axis[1] * travel, z + axis[2] * travel];
        const linkage = this.addLinkage({
            boxes: (q) => [{ half: description.halfSize, matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...place(q[0]), 1] }],
            softness: description.softness, maxForce: description.maxForce, maxSpeed: description.maxSpeed, friction: description.friction,
        });
        return {
            setTarget: linkage.setTarget,
            setCarrySpeed: linkage.setCarrySpeed,
            travel: () => linkage.coordinates()[0],
            centre: () => {
                const at = place(linkage.coordinates()[0]), carried = linkage.carried();
                return [at[0] + carried[0], at[1] + carried[1], at[2] + carried[2]];
            },
            force: linkage.force,
        };
    }

    /** Puts the blocks of a linkage where its coordinates and its carrying have them. */
    private pose(linkage: LinkageState): void {
        const { q, posed, rated, boxes } = linkage;
        const fill = (frames: (box: BoxState) => Float64Array) => {
            const moved = linkage.describe(q);
            for (let b = 0; b < boxes.length; b++) {
                const m = moved[b].matrix, to = frames(boxes[b]);
                to[0] = m[0]; to[1] = m[1]; to[2] = m[2];
                to[3] = m[4]; to[4] = m[5]; to[5] = m[6];
                to[6] = m[8]; to[7] = m[9]; to[8] = m[10];
                to[9] = m[12]; to[10] = m[13]; to[11] = m[14];
            }
        };
        let same = posed.length === q.length;
        for (let j = 0; same && j < q.length; j++) {
            same = posed[j] === q[j];
        }
        if (!same) {
            fill((box) => box.raw);
            linkage.posed = [...q];
        }
        // How the blocks move with each coordinate changes slowly: it is worked out again when a
        // coordinate has gone some way.
        let fresh = rated.length === q.length;
        for (let j = 0; fresh && j < q.length; j++) {
            fresh = Math.abs(rated[j] - q[j]) < RATE_HOLDS;
        }
        if (!fresh) {
            for (let j = 0; j < q.length; j++) {
                const kept = q[j];
                q[j] = kept + AHEAD;
                fill((box) => box.rate[j]);
                q[j] = kept;
                for (const box of boxes) {
                    const rate = box.rate[j];
                    for (let k = 0; k < 12; k++) {
                        rate[k] = (rate[k] - box.raw[k]) / AHEAD;
                    }
                }
            }
            linkage.rated = [...q];
        }
        for (const box of boxes) {
            box.frame.set(box.raw);
            for (let axis = 0; axis < 3; axis++) {
                box.frame[9 + axis] += linkage.base[axis];
            }
        }
    }

    step(dt: number): void {
        const h = dt / this.substeps;
        this.findPairs();
        for (const linkage of this.linkages) {
            linkage.pushedInStep = 0;
            linkage.pushedAll[0] = linkage.pushedAll[1] = linkage.pushedAll[2] = 0;
        }
        if (this.sides.length !== this.count * this.boxes.length) {
            this.sides = new Int8Array(this.count * this.boxes.length);
        }
        for (let sub = 0; sub < this.substeps; sub++) {
            this.substep(h);
        }
        for (const linkage of this.linkages) {
            linkage.force = Math.abs(linkage.pushedInStep) / (h * h) / this.substeps;
            for (let axis = 0; axis < 3; axis++) {
                linkage.load[axis] = -linkage.pushedAll[axis] / (h * h) / this.substeps;
            }
        }
        this.time += dt;
    }

    private substep(h: number): void {
        this.substepCount++;
        this.h = h;
        const { pos, prev, vel } = this;
        // 1. Everything moves freely.
        for (const linkage of this.linkages) {
            const { q, reaction, lever } = linkage;
            // The motor: towards its target at its speed, but only as far as the force on it
            // allows: half of the way to where its soft face would carry its largest force.
            // What its face gives in metres is, for its coordinate, more as the face moves less with it.
            // (As it last touched: between two bounces of a light object nothing touches it.)
            if (lever[0] > 0) {
                linkage.grip = lever[0];
            }
            const softness = linkage.grip > 0 ? linkage.softness / linkage.grip : 0;
            let move = Math.max(-linkage.maxSpeed * h, Math.min(linkage.maxSpeed * h, linkage.target - q[0]));
            // It stops at once for a force that rises, and goes on only when the force has been
            // lower for some time: a light object that bounces off it is not chased.
            linkage.steady += STEADY * (reaction[0] - linkage.steady);
            const against = move > 0 ? Math.max(-reaction[0], -linkage.steady) : Math.max(reaction[0], linkage.steady);
            if (against > STALLED * linkage.maxForce) {
                const room = Math.max(0, linkage.maxForce - against) * softness * PUSHER_EASE;
                move = move > 0 ? Math.min(move, room) : Math.max(move, -room);
            }
            // Its gears hold against more than it can push with, but not against everything. That
            // is judged on the force over some time: a contact never presses quite evenly, and a
            // motor that gave way to every peak would creep back.
            const over = Math.abs(linkage.steady) - BACK_DRIVE * linkage.maxForce;
            if (over > 0) {
                move = (linkage.steady > 0 ? 1 : -1) * Math.min(linkage.maxSpeed * h, over * softness * PUSHER_EASE);
            }
            q[0] += move;
            // A place that gives goes to where its spring carries the force on it; what it
            // touches gives too, and takes its share.
            for (let j = 1; j < q.length; j++) {
                const stiffness = linkage.stiffness[j];
                const give = ((reaction[j] - stiffness * q[j]) / (stiffness + lever[j] / linkage.softness)) * PUSHER_EASE;
                q[j] += Math.max(-SPRING_SPEED * h, Math.min(SPRING_SPEED * h, give));
            }
            for (let j = 0; j < q.length; j++) {
                linkage.pushed[j] = 0;
                linkage.leverSum[j] = 0;
            }
            linkage.pushSum = 0;
            linkage.touched = Math.max(1, linkage.touching);
            linkage.touching = 0;
            for (let axis = 0; axis < 3; axis++) {
                linkage.base[axis] += linkage.carry[axis] * h;
            }
            for (const box of linkage.boxes) {
                box.prev.set(box.frame);
            }
            this.pose(linkage);
        }
        for (let k = 0; k < this.count; k++) {
            const p = 3 * k;
            vel[p + 1] -= GRAVITY * h;
            prev[p] = pos[p];
            prev[p + 1] = pos[p + 1];
            prev[p + 2] = pos[p + 2];
            pos[p] += vel[p] * h;
            pos[p + 1] += vel[p + 1] * h;
            pos[p + 2] += vel[p + 2] * h;
        }
        for (const body of this.rigid) {
            body.v[1] -= GRAVITY * h;
            for (let axis = 0; axis < 3; axis++) {
                body.xPrev[axis] = body.x[axis];
                body.x[axis] += body.v[axis] * h;
            }
            const [qx, qy, qz, qw] = body.q;
            body.qPrev = [qx, qy, qz, qw];
            const [ox, oy, oz] = body.omega;
            body.q[0] += 0.5 * h * (ox * qw + oy * qz - oz * qy);
            body.q[1] += 0.5 * h * (oy * qw + oz * qx - ox * qz);
            body.q[2] += 0.5 * h * (oz * qw + ox * qy - oy * qx);
            body.q[3] += 0.5 * h * (-ox * qx - oy * qy - oz * qz);
            normalise(body.q);
        }

        // 2. The groups of the soft objects.
        this.solveGroups(h);

        // 3. Contacts: the table and the pushers, and a thin object with itself.
        for (let k = 0; k < this.count; k++) {
            this.touchPoint(k);
        }
        for (const body of this.rigid) {
            this.touchRigid(body);
        }
        this.solvePairs();

        // 4. The speeds follow from how far everything moved.
        for (let k = 0; k < 3 * this.count; k++) {
            vel[k] = (pos[k] - prev[k]) / h;
        }
        for (const body of this.rigid) {
            for (let axis = 0; axis < 3; axis++) {
                body.v[axis] = (body.x[axis] - body.xPrev[axis]) / h;
            }
            const q = body.q, p = body.qPrev;
            // q * conjugate(p)
            const dx = q[0] * p[3] - q[3] * p[0] - (q[1] * p[2] - q[2] * p[1]);
            const dy = q[1] * p[3] - q[3] * p[1] - (q[2] * p[0] - q[0] * p[2]);
            const dz = q[2] * p[3] - q[3] * p[2] - (q[0] * p[1] - q[1] * p[0]);
            const dw = q[3] * p[3] + q[0] * p[0] + q[1] * p[1] + q[2] * p[2];
            const sign = dw >= 0 ? 2 / h : -2 / h;
            body.omega = [dx * sign, dy * sign, dz * sign];
        }
        for (const linkage of this.linkages) {
            for (let j = 0; j < linkage.q.length; j++) {
                linkage.reaction[j] = -linkage.pushed[j] / (h * h);
                linkage.lever[j] = linkage.pushSum > 0 ? Math.max(0, linkage.leverSum[j] / linkage.pushSum) : 0;
            }
            linkage.pushedInStep += linkage.pushed[0];
        }
    }

    /**
     * Pulls the points of every group to their places in the group's shape, where that shape
     * lies closest to them now. A place that is too far from its point moves along (a dent).
     */
    private solveGroups(h: number): void {
        const { pos, invMass, memberPoint, memberPlace, memberPlace0, memberOff, memberMove } = this;
        const a = this.matrix, q = this.turn, at = this.a;
        for (let g = 0; g < this.groupCount; g++) {
            if (!this.groupWhole[g]) {
                continue;
            }
            const start = this.groupStart[g], end = start + this.groupSize[g], size = this.groupSize[g];
            let cx = 0, cy = 0, cz = 0, mx = 0, my = 0, mz = 0;
            for (let m = start; m < end; m++) {
                const p = 3 * memberPoint[m];
                cx += pos[p];
                cy += pos[p + 1];
                cz += pos[p + 2];
                mx += memberPlace[3 * m];
                my += memberPlace[3 * m + 1];
                mz += memberPlace[3 * m + 2];
            }
            cx /= size; cy /= size; cz /= size; mx /= size; my /= size; mz /= size;
            a.fill(0);
            for (let m = start; m < end; m++) {
                const p = 3 * memberPoint[m];
                const px = pos[p] - cx, py = pos[p + 1] - cy, pz = pos[p + 2] - cz;
                for (let c = 0; c < 3; c++) {
                    const place = memberPlace[3 * m + c] - (c === 0 ? mx : c === 1 ? my : mz);
                    a[3 * c] += px * place;
                    a[3 * c + 1] += py * place;
                    a[3 * c + 2] += pz * place;
                }
            }
            // The turn of the last substep is close: two rounds from there are enough.
            q[0] = this.groupTurn[4 * g]; q[1] = this.groupTurn[4 * g + 1]; q[2] = this.groupTurn[4 * g + 2]; q[3] = this.groupTurn[4 * g + 3];
            turnTowards(a, q, 2);
            this.groupTurn[4 * g] = q[0]; this.groupTurn[4 * g + 1] = q[1]; this.groupTurn[4 * g + 2] = q[2]; this.groupTurn[4 * g + 3] = q[3];

            const w = invMass[memberPoint[start]];
            // A point that is pulled by a spring in substeps gives w * h * h more than the spring
            // does: the spring is made that much stiffer, as far as that goes.
            const give = Math.max(0, 1 / this.groupStiffness[g] - w * h * h) / (h * h);
            const slow = this.groupDamping[g] / h;
            const share = w / ((1 + slow) * w + give);
            const yieldAt = this.groupYield[g], most = this.groupLimit[g], tearAt = this.groupTear[g];
            let sx = 0, sy = 0, sz = 0;
            for (let m = start; m < end; m++) {
                const p = 3 * memberPoint[m];
                rotate(q, memberPlace[3 * m] - mx, memberPlace[3 * m + 1] - my, memberPlace[3 * m + 2] - mz, at);
                let dx = cx + at[0] - pos[p], dy = cy + at[1] - pos[p + 1], dz = cz + at[2] - pos[p + 2];
                const off = Math.sqrt(dx * dx + dy * dy + dz * dz);
                if (tearAt > 0 && off > tearAt) {
                    this.groupWhole[g] = 0;
                }
                if (yieldAt > 0 && off > yieldAt) {
                    // The place moves towards the point by what is over the yield, up to the limit.
                    const over = 1 - yieldAt / off;
                    rotateBack(q, dx * over, dy * over, dz * over, at);
                    let ex = memberPlace[3 * m] - at[0] - memberPlace0[3 * m];
                    let ey = memberPlace[3 * m + 1] - at[1] - memberPlace0[3 * m + 1];
                    let ez = memberPlace[3 * m + 2] - at[2] - memberPlace0[3 * m + 2];
                    const dent = Math.sqrt(ex * ex + ey * ey + ez * ez);
                    // The dent it would have and what it still springs back: that far it is out of shape.
                    if (tearAt > 0 && dent + yieldAt > tearAt) {
                        this.groupWhole[g] = 0;
                    }
                    if (dent > most) {
                        ex *= most / dent;
                        ey *= most / dent;
                        ez *= most / dent;
                    } else {
                        dx -= dx * over;
                        dy -= dy * over;
                        dz -= dz * over;
                    }
                    memberPlace[3 * m] = memberPlace0[3 * m] + ex;
                    memberPlace[3 * m + 1] = memberPlace0[3 * m + 1] + ey;
                    memberPlace[3 * m + 2] = memberPlace0[3 * m + 2] + ez;
                }
                // The pull of a spring with a damper: it also works against how fast the point comes.
                const ux = share * (dx + slow * (dx - memberOff[3 * m]));
                const uy = share * (dy + slow * (dy - memberOff[3 * m + 1]));
                const uz = share * (dz + slow * (dz - memberOff[3 * m + 2]));
                memberMove[3 * m] = ux;
                memberMove[3 * m + 1] = uy;
                memberMove[3 * m + 2] = uz;
                memberOff[3 * m] = dx;
                memberOff[3 * m + 1] = dy;
                memberOff[3 * m + 2] = dz;
                sx += ux;
                sy += uy;
                sz += uz;
            }
            if (!this.groupWhole[g]) {
                continue;
            }
            // The group as a whole is not moved: it only pulls its points together.
            sx /= size; sy /= size; sz /= size;
            for (let m = start; m < end; m++) {
                const p = 3 * memberPoint[m];
                const ux = memberMove[3 * m] - sx, uy = memberMove[3 * m + 1] - sy, uz = memberMove[3 * m + 2] - sz;
                pos[p] += ux;
                pos[p + 1] += uy;
                pos[p + 2] += uz;
                memberOff[3 * m] -= ux;
                memberOff[3 * m + 1] -= uy;
                memberOff[3 * m + 2] -= uz;
            }
        }
    }

    /**
     * How deep the point is in the block (with this margin around the point), and which way is out.
     * For point `k` of a soft object in block number `b`, out is the side it came in from, and
     * that side is kept for as long as it is inside: a thin block that closes fast would otherwise
     * push a point that is past its middle out at the back.
     */
    private inBox(box: BoxState, x: number, y: number, z: number, margin: number, k = -1, b = 0): boolean {
        const hit = this.hit;
        const f = box.frame;
        const dx = x - f[9], dy = y - f[10], dz = z - f[11];
        const lx = dx * f[0] + dy * f[1] + dz * f[2];
        const ly = dx * f[3] + dy * f[4] + dz * f[5];
        const lz = dx * f[6] + dy * f[7] + dz * f[8];
        const ox = Math.abs(lx) - box.half[0], oy = Math.abs(ly) - box.half[1], oz = Math.abs(lz) - box.half[2];
        const memory = k < 0 ? -1 : k * this.boxes.length + b;
        if (ox > margin || oy > margin || oz > margin) {
            if (memory >= 0) {
                this.sides[memory] = 0;
            }
            return false;
        }
        let nx = 0, ny = 0, nz = 0;
        if (ox <= 0 && oy <= 0 && oz <= 0) {
            // Inside: out through the side it came in from, or else through the nearest face.
            let side = memory >= 0 ? this.sides[memory] : 0;
            if (side === 0) {
                let axis = ox >= oy && ox >= oz ? 0 : oy >= oz ? 1 : 2;
                let positive = (axis === 0 ? lx : axis === 1 ? ly : lz) >= 0;
                if (memory >= 0) {
                    const g = box.prev;
                    const ex = this.prev[3 * k] - g[9], ey = this.prev[3 * k + 1] - g[10], ez = this.prev[3 * k + 2] - g[11];
                    const mx = ex * g[0] + ey * g[1] + ez * g[2];
                    const my = ex * g[3] + ey * g[4] + ez * g[5];
                    const mz = ex * g[6] + ey * g[7] + ez * g[8];
                    const qx = Math.abs(mx) - box.half[0], qy = Math.abs(my) - box.half[1], qz = Math.abs(mz) - box.half[2];
                    if (qx > 0 || qy > 0 || qz > 0) {
                        axis = qx >= qy && qx >= qz ? 0 : qy >= qz ? 1 : 2;
                        positive = (axis === 0 ? mx : axis === 1 ? my : mz) >= 0;
                    }
                }
                side = 2 * axis + (positive ? 1 : 2);
                if (memory >= 0) {
                    this.sides[memory] = side;
                }
            }
            if (side <= 2) {
                nx = side === 1 ? 1 : -1;
                hit.depth = margin + box.half[0] - nx * lx;
            } else if (side <= 4) {
                ny = side === 3 ? 1 : -1;
                hit.depth = margin + box.half[1] - ny * ly;
            } else {
                nz = side === 5 ? 1 : -1;
                hit.depth = margin + box.half[2] - nz * lz;
            }
        } else {
            const px = Math.max(ox, 0), py = Math.max(oy, 0), pz = Math.max(oz, 0);
            const distance = Math.sqrt(px * px + py * py + pz * pz);
            if (distance >= margin) {
                if (memory >= 0) {
                    this.sides[memory] = 0;
                }
                return false;
            }
            if (memory >= 0) {
                this.sides[memory] = 0;
            }
            nx = (lx >= 0 ? px : -px) / distance;
            ny = (ly >= 0 ? py : -py) / distance;
            nz = (lz >= 0 ? pz : -pz) / distance;
            hit.depth = margin - distance;
        }
        hit.nx = nx * f[0] + ny * f[3] + nz * f[6];
        hit.ny = nx * f[1] + ny * f[4] + nz * f[7];
        hit.nz = nx * f[2] + ny * f[5] + nz * f[8];
        return true;
    }

    /** Where the point of the block that is now at (x, y, z) is in another frame of that block. */
    private carried(box: BoxState, to: Float64Array, x: number, y: number, z: number, out: number[]): void {
        const f = box.frame;
        const dx = x - f[9], dy = y - f[10], dz = z - f[11];
        const lx = dx * f[0] + dy * f[1] + dz * f[2];
        const ly = dx * f[3] + dy * f[4] + dz * f[5];
        const lz = dx * f[6] + dy * f[7] + dz * f[8];
        out[0] = to[9] + lx * to[0] + ly * to[3] + lz * to[6];
        out[1] = to[10] + lx * to[1] + ly * to[4] + lz * to[7];
        out[2] = to[11] + lx * to[2] + ly * to[5] + lz * to[8];
    }

    /**
     * A push of this size and direction on an object, by the block at this point: what it means
     * for each coordinate of the block's linkage. `weight` is 1 for a push out of the block and 0
     * for friction (which does not count for how much the face gives).
     */
    private pushBack(box: BoxState, x: number, y: number, z: number, nx: number, ny: number, nz: number, push: number, weight: number): void {
        const linkage = box.linkage;
        const f = box.frame;
        const dx = x - f[9], dy = y - f[10], dz = z - f[11];
        const lx = dx * f[0] + dy * f[1] + dz * f[2];
        const ly = dx * f[3] + dy * f[4] + dz * f[5];
        const lz = dx * f[6] + dy * f[7] + dz * f[8];
        for (let j = 0; j < linkage.q.length; j++) {
            // How fast this point of the block moves with the coordinate, along the push.
            const to = box.rate[j];
            const along = (to[9] + lx * to[0] + ly * to[3] + lz * to[6]) * nx
                + (to[10] + lx * to[1] + ly * to[4] + lz * to[7]) * ny
                + (to[11] + lx * to[2] + ly * to[5] + lz * to[8]) * nz;
            linkage.pushed[j] += along * push;
            linkage.leverSum[j] += weight * push * along * along;
        }
        linkage.pushSum += weight * push;
        linkage.pushedAll[0] += nx * push;
        linkage.pushedAll[1] += ny * push;
        linkage.pushedAll[2] += nz * push;
    }

    /**
     * How deep a point is in a rigid body, and which way the body has to go to let it out. A
     * point within `margin` of the body also counts, with a depth that is not positive.
     */
    private inBody(body: RigidState, x: number, y: number, z: number, margin: number): boolean {
        const l = this.d, hit = this.hit;
        rotateBack(body.q, x - body.x[0], y - body.x[1], z - body.x[2], l);
        const ox = Math.abs(l[0]) - body.half[0], oy = Math.abs(l[1]) - body.half[1], oz = Math.abs(l[2]) - body.half[2];
        if (ox >= margin || oy >= margin || oz >= margin) {
            return false;
        }
        if (ox >= 0 || oy >= 0 || oz >= 0) {
            hit.depth = 0;
            return true;
        }
        let nx = 0, ny = 0, nz = 0;
        if (ox >= oy && ox >= oz) {
            nx = l[0] >= 0 ? -1 : 1;
            hit.depth = -ox;
        } else if (oy >= oz) {
            ny = l[1] >= 0 ? -1 : 1;
            hit.depth = -oy;
        } else {
            nz = l[2] >= 0 ? -1 : 1;
            hit.depth = -oz;
        }
        rotate(body.q, nx, ny, nz, l);
        hit.nx = l[0];
        hit.ny = l[1];
        hit.nz = l[2];
        return true;
    }

    /** A point of a soft object against the table and the pushers. */
    private touchPoint(k: number): void {
        const { pos, prev } = this;
        const p = 3 * k;
        const w = this.invMass[k];
        const friction = this.soft[this.owner[k]].friction;
        const r = this.radius[k];
        if (pos[p + 1] < r) {
            const depth = r - pos[p + 1];
            pos[p + 1] = r;
            // Friction with the table: the point is held, or slides with less.
            const tx = pos[p] - prev[p], tz = pos[p + 2] - prev[p + 2];
            const slide = Math.sqrt(tx * tx + tz * tz);
            if (slide > 1e-12) {
                const most = Math.min(friction, this.tableFriction) * depth;
                const keep = slide <= most ? 0 : 1 - (SLIDING * most) / slide;
                pos[p] = prev[p] + tx * keep;
                pos[p + 2] = prev[p + 2] + tz * keep;
            }
        }
        for (let b = 0; b < this.boxes.length; b++) {
            const box = this.boxes[b];
            if (!this.inBox(box, pos[p], pos[p + 1], pos[p + 2], r, k, b)) {
                continue;
            }
            const linkage = box.linkage;
            const { nx, ny, nz, depth } = this.hit;
            // The face gives as one spring: each point that touches it is a share of that spring.
            const push = depth / (w + (linkage.softness * linkage.touched) / (this.h * this.h));
            linkage.touching++;
            this.pushBack(box, pos[p], pos[p + 1], pos[p + 2], nx, ny, nz, push, 1);
            pos[p] += nx * push * w;
            pos[p + 1] += ny * push * w;
            pos[p + 2] += nz * push * w;
            // Friction: how far the point slid along the block's face in this substep.
            const was = this.d;
            this.carried(box, box.prev, pos[p], pos[p + 1], pos[p + 2], was);
            let sx = was[0] - prev[p];
            let sy = was[1] - prev[p + 1];
            let sz = was[2] - prev[p + 2];
            const into = sx * nx + sy * ny + sz * nz;
            sx -= into * nx;
            sy -= into * ny;
            sz -= into * nz;
            const slide = Math.sqrt(sx * sx + sy * sy + sz * sz);
            if (slide > 1e-12) {
                sx /= slide;
                sy /= slide;
                sz /= slide;
                let hold = slide / w;
                const most = Math.min(friction, linkage.friction) * push;
                if (hold > most) {
                    hold = SLIDING * most;
                }
                this.pushBack(box, pos[p], pos[p + 1], pos[p + 2], -sx, -sy, -sz, hold, 0);
                pos[p] -= sx * hold * w;
                pos[p + 1] -= sy * hold * w;
                pos[p + 2] -= sz * hold * w;
            }
        }
    }

    /** How easily a rigid body moves when pushed at the arm `r` from its centre in this direction. */
    private rigidGive(body: RigidState, r: number[], nx: number, ny: number, nz: number): number {
        const c = this.c;
        rotateBack(body.q, r[1] * nz - r[2] * ny, r[2] * nx - r[0] * nz, r[0] * ny - r[1] * nx, c);
        return body.invMass + c[0] * c[0] * body.invInertia[0] + c[1] * c[1] * body.invInertia[1] + c[2] * c[2] * body.invInertia[2];
    }

    /** Moves and turns a rigid body by a push of this size and direction at the arm `r`. */
    private rigidPush(body: RigidState, r: number[], px: number, py: number, pz: number): void {
        const c = this.c;
        body.x[0] += px * body.invMass;
        body.x[1] += py * body.invMass;
        body.x[2] += pz * body.invMass;
        rotateBack(body.q, r[1] * pz - r[2] * py, r[2] * px - r[0] * pz, r[0] * py - r[1] * px, c);
        rotate(body.q, c[0] * body.invInertia[0], c[1] * body.invInertia[1], c[2] * body.invInertia[2], c);
        const [qx, qy, qz, qw] = body.q;
        body.q[0] += 0.5 * (c[0] * qw + c[1] * qz - c[2] * qy);
        body.q[1] += 0.5 * (c[1] * qw + c[2] * qx - c[0] * qz);
        body.q[2] += 0.5 * (c[2] * qw + c[0] * qy - c[1] * qx);
        body.q[3] += 0.5 * (-c[0] * qx - c[1] * qy - c[2] * qz);
        normalise(body.q);
    }

    /**
     * A rigid body against the table and the blocks: the points of its surface against both, and
     * the corners and faces of the blocks against the body. A push at one place moves the others,
     * so the places are gone over several times, there and back; friction at a place is judged
     * against all the push it got in this substep.
     */
    private touchRigid(body: RigidState): void {
        const r = this.a, at = this.b;
        const surface = body.surface;
        const points = surface.length / 3;
        const slots = 1 + this.boxes.length;
        const size = points * slots + this.boxes.length * SAMPLES.length;
        if (body.pushSum.length !== size) {
            body.pushSum = new Float64Array(size);
            body.holdSum = new Float64Array(size);
            body.normal = new Float64Array(3 * size);
            body.local = new Float64Array(3 * size);
        }
        body.pushSum.fill(0);
        body.holdSum.fill(0);
        // The blocks that are close enough to touch it.
        const near = this.near;
        near.length = 0;
        for (const box of this.boxes) {
            // The ball around the body against the block itself.
            const f = box.frame;
            const dx = body.x[0] - f[9], dy = body.x[1] - f[10], dz = body.x[2] - f[11];
            const reach = body.reach + NEAR;
            if (Math.abs(dx * f[0] + dy * f[1] + dz * f[2]) <= box.half[0] + reach
                && Math.abs(dx * f[3] + dy * f[4] + dz * f[5]) <= box.half[1] + reach
                && Math.abs(dx * f[6] + dy * f[7] + dz * f[8]) <= box.half[2] + reach) {
                near.push(box);
            }
        }
        // The places that are close to touching, and how many touch each linkage now: those
        // share the linkage's soft face.
        const places = this.places;
        places.length = 0;
        const touches = this.touches;
        touches.length = this.linkages.length;
        touches.fill(0);
        for (let point = 0; point < points; point++) {
            const k = 3 * point;
            rotate(body.q, surface[k], surface[k + 1], surface[k + 2], r);
            const x = body.x[0] + r[0], y = body.x[1] + r[1], z = body.x[2] + r[2];
            if (y < CLOSE) {
                places.push(point * slots, -1, k, -1);
            }
            for (const box of near) {
                if (this.inBox(box, x, y, z, CLOSE)) {
                    places.push(point * slots + 1 + box.index, box.index, k, -1);
                    touches[box.linkage.index] += this.hit.depth > CLOSE ? 1 : 0;
                }
            }
        }
        for (const box of near) {
            for (let sample = 0; sample < SAMPLES.length; sample++) {
                this.sample(box, sample, at);
                if (this.inBody(body, at[0], at[1], at[2], CLOSE)) {
                    places.push(points * slots + box.index * SAMPLES.length + sample, box.index, -1, sample);
                    touches[box.linkage.index] += this.hit.depth > 0 ? 1 : 0;
                }
            }
        }
        for (const linkage of this.linkages) {
            if (touches[linkage.index] > 0) {
                linkage.touched = touches[linkage.index];
                linkage.touching = touches[linkage.index];
            }
        }
        // First the body is pushed out of everything, then friction holds it where it touches:
        // done the other way round, the small turns of the pushing out would be held as if they
        // were sliding, and a body at rest would creep.
        const count = places.length / 4;
        for (let sweep = 0; sweep < RIGID_SWEEPS + HOLD_SWEEPS; sweep++) {
            const holding = sweep >= RIGID_SWEEPS;
            for (let n = 0; n < count; n++) {
                // Each substep starts at another place: the place that is gone over first carries
                // most, and always the same one would turn the body.
                const turn = (n + this.substepCount * 7) % count;
                const place = 4 * (sweep % 2 === 1 ? count - 1 - turn : turn);
                this.rigidPlace(body, places[place], holding, places[place + 1] < 0 ? null : this.boxes[places[place + 1]], places[place + 2], places[place + 3]);
            }
        }
    }

    /** Where a point of a block is (see SAMPLES). */
    private sample(box: BoxState, sample: number, out: number[]): void {
        const f = box.frame;
        const lx = SAMPLES[sample][0] * box.half[0], ly = SAMPLES[sample][1] * box.half[1], lz = SAMPLES[sample][2] * box.half[2];
        out[0] = f[9] + lx * f[0] + ly * f[3] + lz * f[6];
        out[1] = f[10] + lx * f[1] + ly * f[4] + lz * f[7];
        out[2] = f[11] + lx * f[2] + ly * f[5] + lz * f[8];
    }

    /**
     * One place where a rigid body can touch: a point of its surface (`k`) against the table (no
     * block) or a block, or a point of a block (`sample`) against the body. `at` is where its
     * sums are kept.
     */
    private rigidPlace(body: RigidState, at: number, holding: boolean, box: BoxState | null, k: number, sample: number): void {
        if (holding) {
            if (body.pushSum[at] > 0) {
                const friction = Math.min(body.friction, box ? box.linkage.friction : this.tableFriction);
                const room = friction * body.pushSum[at] - body.holdSum[at];
                body.holdSum[at] += this.rigidFriction(body, at, room, box);
            }
            return;
        }
        const r = this.a;
        const surface = body.surface;
        let depth = 0;
        if (sample < 0) {
            rotate(body.q, surface[k], surface[k + 1], surface[k + 2], r);
            if (!box) {
                depth = -(body.x[1] + r[1]);
                body.normal[3 * at] = 0;
                body.normal[3 * at + 1] = 1;
                body.normal[3 * at + 2] = 0;
            } else if (this.inBox(box, body.x[0] + r[0], body.x[1] + r[1], body.x[2] + r[2], 0)) {
                depth = this.hit.depth;
                body.normal[3 * at] = this.hit.nx;
                body.normal[3 * at + 1] = this.hit.ny;
                body.normal[3 * at + 2] = this.hit.nz;
            }
            if (depth > 0) {
                body.local[3 * at] = surface[k];
                body.local[3 * at + 1] = surface[k + 1];
                body.local[3 * at + 2] = surface[k + 2];
            }
        } else if (box) {
            const p = this.b;
            this.sample(box, sample, p);
            if (this.inBody(body, p[0], p[1], p[2], 0)) {
                depth = this.hit.depth;
                body.normal[3 * at] = this.hit.nx;
                body.normal[3 * at + 1] = this.hit.ny;
                body.normal[3 * at + 2] = this.hit.nz;
                r[0] = p[0] - body.x[0];
                r[1] = p[1] - body.x[1];
                r[2] = p[2] - body.x[2];
                const local = this.d;
                rotateBack(body.q, r[0], r[1], r[2], local);
                body.local[3 * at] = local[0];
                body.local[3 * at + 1] = local[1];
                body.local[3 * at + 2] = local[2];
            }
        }
        if (depth > 0) {
            // The normal points out of the table or the block: the way the body is pushed.
            const nx = body.normal[3 * at], ny = body.normal[3 * at + 1], nz = body.normal[3 * at + 2];
            const give = this.rigidGive(body, r, nx, ny, nz);
            // A block's face gives: the push is that of a spring, counted over the sweeps.
            const soft = box ? (box.linkage.softness * box.linkage.touched) / (this.h * this.h) : 0;
            const push = Math.max(-body.pushSum[at], (depth - soft * body.pushSum[at]) / (give + soft));
            if (box) {
                this.pushBack(box, body.x[0] + r[0], body.x[1] + r[1], body.x[2] + r[2], nx, ny, nz, push, 1);
            }
            this.rigidPush(body, r, nx * push, ny * push, nz * push);
            body.pushSum[at] += push;
        }
    }

    /**
     * Friction at a place of a rigid body: it is held where it touches, as far as `room` allows
     * (what friction can still hold in this substep); past that it slides. Returns what it held.
     */
    private rigidFriction(body: RigidState, at: number, room: number, box: BoxState | null): number {
        const r = this.a, old = this.b;
        const lx = body.local[3 * at], ly = body.local[3 * at + 1], lz = body.local[3 * at + 2];
        const nx = body.normal[3 * at], ny = body.normal[3 * at + 1], nz = body.normal[3 * at + 2];
        rotate(body.q, lx, ly, lz, r);
        rotate(body.qPrev, lx, ly, lz, old);
        const px = body.x[0] + r[0], py = body.x[1] + r[1], pz = body.x[2] + r[2];
        let sx = px - body.xPrev[0] - old[0];
        let sy = py - body.xPrev[1] - old[1];
        let sz = pz - body.xPrev[2] - old[2];
        if (box) {
            // Less how far the block's face moved there itself.
            const was = this.d;
            this.carried(box, box.prev, px, py, pz, was);
            sx -= px - was[0];
            sy -= py - was[1];
            sz -= pz - was[2];
        }
        const into = sx * nx + sy * ny + sz * nz;
        sx -= into * nx;
        sy -= into * ny;
        sz -= into * nz;
        const slide = Math.sqrt(sx * sx + sy * sy + sz * sz);
        if (slide < 1e-14 || room <= 0) {
            return 0;
        }
        sx /= slide;
        sy /= slide;
        sz /= slide;
        let hold = slide / this.rigidGive(body, r, sx, sy, sz);
        // A rigid body slides with the friction that holds it: its points share one push.
        hold = Math.min(hold, room);
        if (box) {
            this.pushBack(box, px, py, pz, -sx, -sy, -sz, hold, 0);
        }
        this.rigidPush(body, r, -sx * hold, -sy * hold, -sz * hold);
        return hold;
    }

    /** Once per step: which points of a thin object are near each other without being neighbours. */
    private findPairs(): void {
        this.pairs.length = 0;
        this.soft.forEach((body) => {
            if (body.touchBeyond <= 0) {
                return;
            }
            const { pos, radius } = this;
            for (let i = body.first; i < body.first + body.count; i++) {
                const reach = 3 * radius[i];
                for (let j = i + 1; j < body.first + body.count; j++) {
                    const dx = pos[3 * i] - pos[3 * j], dy = pos[3 * i + 1] - pos[3 * j + 1], dz = pos[3 * i + 2] - pos[3 * j + 2];
                    if (dx * dx + dy * dy + dz * dz > reach * reach) {
                        continue;
                    }
                    // Near neighbours in the first shape are held apart by their group.
                    const a = 3 * (i - body.first), b = 3 * (j - body.first);
                    const first = (body.shape[a] - body.shape[b]) ** 2 + (body.shape[a + 1] - body.shape[b + 1]) ** 2 + (body.shape[a + 2] - body.shape[b + 2]) ** 2;
                    if (first > body.touchBeyond ** 2) {
                        this.pairs.push(i, j);
                    }
                }
            }
        });
    }

    private solvePairs(): void {
        const { pos, radius, invMass, pairs } = this;
        for (let k = 0; k < pairs.length; k += 2) {
            const i = pairs[k], j = pairs[k + 1];
            const dx = pos[3 * i] - pos[3 * j], dy = pos[3 * i + 1] - pos[3 * j + 1], dz = pos[3 * i + 2] - pos[3 * j + 2];
            const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
            const least = radius[i] + radius[j];
            if (distance >= least || distance < 1e-12) {
                continue;
            }
            const move = (least - distance) / (invMass[i] + invMass[j]) / distance;
            pos[3 * i] += invMass[i] * move * dx;
            pos[3 * i + 1] += invMass[i] * move * dy;
            pos[3 * i + 2] += invMass[i] * move * dz;
            pos[3 * j] -= invMass[j] * move * dx;
            pos[3 * j + 1] -= invMass[j] * move * dy;
            pos[3 * j + 2] -= invMass[j] * move * dz;
        }
    }

    /** For records: where each block is (its centre and half its sizes), and the pose of each rigid body. */
    snapshot(): { pushers: number[][]; rigid: number[][] } {
        return {
            pushers: this.boxes.map((box) => [box.frame[9], box.frame[10], box.frame[11], ...box.half]),
            rigid: this.rigid.map((body) => [...body.x, ...body.q]),
        };
    }
}
