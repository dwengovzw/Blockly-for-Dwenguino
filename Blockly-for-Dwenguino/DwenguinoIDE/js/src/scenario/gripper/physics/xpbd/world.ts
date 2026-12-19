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
 * - A pusher is a block on one line with a motor as a servo has. Its face gives a little (a
 *   fingertip has a soft cap), so the force on it grows as it presses on; it goes on until that
 *   force is its largest force, and it gives way to a force that is clearly larger.
 * - Friction holds a point where it touches as long as the force along the surface stays under
 *   the friction coefficient times the force into it.
 *
 * Only +, -, *, / and the square root are used while stepping, so a run gives the same numbers
 * in every browser.
 */
import type { Damage, ObjectDescription, PhysicsObject, PhysicsWorld, Pusher, PusherDescription, Quat, Vec3 } from "../physics_world.ts";
import { pointBody } from "./bodies.ts";
import { detCos, detSin } from "./det_math.ts";

const GRAVITY = 9.81;
/** Sliding friction as a share of the friction that holds. */
const SLIDING = 0.8;
/** The share a pusher moves per substep of the way to where the force on it is its largest force. */
const PUSHER_EASE = 0.5;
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

interface PusherState {
    half: Vec3;
    axis: Vec3;
    base: [number, number, number];
    basePrev: [number, number, number];
    carry: [number, number, number];
    travel: number;
    travelPrev: number;
    target: number;
    maxForce: number;
    maxSpeed: number;
    friction: number;
    /** How much its face gives (metre per newton). */
    softness: number;
    /** How many points touch it in this substep and touched it in the last: they share its face. */
    touching: number;
    touched: number;
    /** The push on the object along the pusher's line in this substep, and summed over a step. */
    pushed: number;
    pushedInStep: number;
    /** The force of the object on it along its line, in the last substep (newton, signed). */
    reaction: number;
    force: number;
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
    /** Per point and per thing it can touch (the table, each pusher): the push and the hold of this substep, and the way out. */
    pushSum: Float64Array;
    holdSum: Float64Array;
    normal: Float64Array;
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
    private pushers: PusherState[] = [];
    /** Pairs of points of a thin object that are close and are not neighbours: they may touch. */
    private pairs: number[] = [];
    private substepCount = 0;
    /** The length of a substep. */
    private h = 0;

    private readonly a = [0, 0, 0];
    private readonly b = [0, 0, 0];
    private readonly c = [0, 0, 0];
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
            pushSum: new Float64Array(0), holdSum: new Float64Array(0), normal: new Float64Array(0),
        };
        this.rigid.push(state);
        return {
            description,
            centre: () => [state.x[0], state.x[1], state.x[2]],
            rotation: () => [state.q[0], state.q[1], state.q[2], state.q[3]] as Quat,
            points: () => new Float64Array(0),
            damage: () => ({ deformed: 0, yielded: 0, torn: 0 }),
        };
    }

    addPusher(description: PusherDescription): Pusher {
        const length = Math.sqrt(description.axis[0] ** 2 + description.axis[1] ** 2 + description.axis[2] ** 2);
        const state: PusherState = {
            half: description.halfSize,
            axis: [description.axis[0] / length, description.axis[1] / length, description.axis[2] / length],
            base: [description.position[0], description.position[1], description.position[2]],
            basePrev: [description.position[0], description.position[1], description.position[2]],
            carry: [0, 0, 0],
            travel: 0, travelPrev: 0, target: 0,
            maxForce: description.maxForce, maxSpeed: description.maxSpeed, friction: description.friction, softness: description.softness,
            touching: 0, touched: 1, pushed: 0, pushedInStep: 0, reaction: 0, force: 0,
        };
        this.pushers.push(state);
        return {
            setTarget: (travel) => { state.target = travel; },
            setCarrySpeed: (velocity) => { state.carry = [velocity[0], velocity[1], velocity[2]]; },
            travel: () => state.travel,
            centre: () => [state.base[0] + state.axis[0] * state.travel, state.base[1] + state.axis[1] * state.travel, state.base[2] + state.axis[2] * state.travel],
            force: () => state.force,
        };
    }

    step(dt: number): void {
        const h = dt / this.substeps;
        this.findPairs();
        for (const pusher of this.pushers) {
            pusher.pushedInStep = 0;
        }
        for (let sub = 0; sub < this.substeps; sub++) {
            this.substep(h);
        }
        for (const pusher of this.pushers) {
            pusher.force = Math.abs(pusher.pushedInStep) / (h * h) / this.substeps;
        }
        this.time += dt;
    }

    private substep(h: number): void {
        this.substepCount++;
        this.h = h;
        const { pos, prev, vel } = this;
        // 1. Everything moves freely.
        for (const pusher of this.pushers) {
            // Towards its target at its speed, but only as far as the force on it allows: half
            // of the way to where its soft face would carry its largest force. Never back.
            let move = Math.max(-pusher.maxSpeed * h, Math.min(pusher.maxSpeed * h, pusher.target - pusher.travel));
            const against = move > 0 ? -pusher.reaction : pusher.reaction;
            if (against > 0) {
                const room = Math.max(0, pusher.maxForce - against) * pusher.softness * PUSHER_EASE;
                move = move > 0 ? Math.min(move, room) : Math.max(move, -room);
            }
            // Its gears hold against more than it can push with, but not against everything.
            const over = Math.abs(pusher.reaction) - BACK_DRIVE * pusher.maxForce;
            if (over > 0) {
                move = (pusher.reaction > 0 ? 1 : -1) * Math.min(pusher.maxSpeed * h, over * pusher.softness * PUSHER_EASE);
            }
            pusher.travelPrev = pusher.travel;
            pusher.travel += move;
            pusher.pushed = 0;
            pusher.touched = Math.max(1, pusher.touching);
            pusher.touching = 0;
            for (let axis = 0; axis < 3; axis++) {
                pusher.basePrev[axis] = pusher.base[axis];
                pusher.base[axis] += pusher.carry[axis] * h;
            }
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
        for (const pusher of this.pushers) {
            pusher.reaction = -pusher.pushed / (h * h);
            pusher.pushedInStep += pusher.pushed;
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

    /** How deep the point is in the pusher (with this margin around the point), and which way is out. */
    private inPusher(pusher: PusherState, x: number, y: number, z: number, margin: number): boolean {
        const hit = this.hit;
        const lx = x - (pusher.base[0] + pusher.axis[0] * pusher.travel);
        const ly = y - (pusher.base[1] + pusher.axis[1] * pusher.travel);
        const lz = z - (pusher.base[2] + pusher.axis[2] * pusher.travel);
        const ox = Math.abs(lx) - pusher.half[0], oy = Math.abs(ly) - pusher.half[1], oz = Math.abs(lz) - pusher.half[2];
        if (ox > margin || oy > margin || oz > margin) {
            return false;
        }
        if (ox <= 0 && oy <= 0 && oz <= 0) {
            // Inside: out through the nearest face.
            hit.nx = hit.ny = hit.nz = 0;
            if (ox >= oy && ox >= oz) {
                hit.nx = lx >= 0 ? 1 : -1;
                hit.depth = margin - ox;
            } else if (oy >= oz) {
                hit.ny = ly >= 0 ? 1 : -1;
                hit.depth = margin - oy;
            } else {
                hit.nz = lz >= 0 ? 1 : -1;
                hit.depth = margin - oz;
            }
            return true;
        }
        const px = Math.max(ox, 0), py = Math.max(oy, 0), pz = Math.max(oz, 0);
        const distance = Math.sqrt(px * px + py * py + pz * pz);
        if (distance >= margin) {
            return false;
        }
        hit.nx = (lx >= 0 ? px : -px) / distance;
        hit.ny = (ly >= 0 ? py : -py) / distance;
        hit.nz = (lz >= 0 ? pz : -pz) / distance;
        hit.depth = margin - distance;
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
        for (const pusher of this.pushers) {
            if (!this.inPusher(pusher, pos[p], pos[p + 1], pos[p + 2], r)) {
                continue;
            }
            const { nx, ny, nz, depth } = this.hit;
            const along = nx * pusher.axis[0] + ny * pusher.axis[1] + nz * pusher.axis[2];
            // The face gives as one spring: each point that touches it is a share of that spring.
            const push = depth / (w + (pusher.softness * pusher.touched) / (this.h * this.h));
            pusher.touching++;
            pusher.pushed += along * push;
            pos[p] += nx * push * w;
            pos[p + 1] += ny * push * w;
            pos[p + 2] += nz * push * w;
            // Friction: how far the point slid along the pusher's face in this substep.
            const moved = pusher.travel - pusher.travelPrev;
            let sx = pos[p] - prev[p] - (pusher.axis[0] * moved + pusher.base[0] - pusher.basePrev[0]);
            let sy = pos[p + 1] - prev[p + 1] - (pusher.axis[1] * moved + pusher.base[1] - pusher.basePrev[1]);
            let sz = pos[p + 2] - prev[p + 2] - (pusher.axis[2] * moved + pusher.base[2] - pusher.basePrev[2]);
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
                const most = Math.min(friction, pusher.friction) * push;
                if (hold > most) {
                    hold = SLIDING * most;
                }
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
     * The points of a rigid body's surface against the table and the pushers. A push at one point
     * moves the others, so the points are gone over several times, there and back; friction at a
     * point is judged against all the push it got in this substep.
     */
    private touchRigid(body: RigidState): void {
        const r = this.a;
        const surface = body.surface;
        const points = surface.length / 3;
        const slots = 1 + this.pushers.length;
        if (body.pushSum.length !== points * slots) {
            body.pushSum = new Float64Array(points * slots);
            body.holdSum = new Float64Array(points * slots);
            body.normal = new Float64Array(3 * points * slots);
        }
        body.pushSum.fill(0);
        body.holdSum.fill(0);
        // How many of its points touch each pusher now: they share the pusher's soft face.
        for (const pusher of this.pushers) {
            let touching = 0;
            for (let k = 0; k < surface.length; k += 3) {
                rotate(body.q, surface[k], surface[k + 1], surface[k + 2], r);
                touching += this.inPusher(pusher, body.x[0] + r[0], body.x[1] + r[1], body.x[2] + r[2], 0) ? 1 : 0;
            }
            if (touching > 0) {
                pusher.touched = touching;
                pusher.touching = touching;
            }
        }
        // First the body is pushed out of everything, then friction holds it where it touches:
        // done the other way round, the small turns of the pushing out would be held as if they
        // were sliding, and a body at rest would creep.
        for (let sweep = 0; sweep < RIGID_SWEEPS + HOLD_SWEEPS; sweep++) {
            const holding = sweep >= RIGID_SWEEPS;
            for (let n = 0; n < points; n++) {
                // Each substep starts at another point: the point that is gone over first carries
                // most, and always the same one would turn the body.
                const turn = (n + this.substepCount * 7) % points;
                const point = sweep % 2 === 1 ? points - 1 - turn : turn;
                const k = 3 * point;
                for (let slot = 0; slot < slots; slot++) {
                    const at = point * slots + slot;
                    const pusher = slot === 0 ? null : this.pushers[slot - 1];
                    if (holding) {
                        if (body.pushSum[at] > 0) {
                            const friction = Math.min(body.friction, pusher ? pusher.friction : this.tableFriction);
                            const room = friction * body.pushSum[at] - body.holdSum[at];
                            body.holdSum[at] += this.rigidFriction(body, k, body.normal[3 * at], body.normal[3 * at + 1], body.normal[3 * at + 2], room, pusher);
                        }
                        continue;
                    }
                    rotate(body.q, surface[k], surface[k + 1], surface[k + 2], r);
                    let depth = 0;
                    if (!pusher) {
                        depth = -(body.x[1] + r[1]);
                        body.normal[3 * at + 1] = 1;
                    } else if (this.inPusher(pusher, body.x[0] + r[0], body.x[1] + r[1], body.x[2] + r[2], 0)) {
                        depth = this.hit.depth;
                        body.normal[3 * at] = this.hit.nx;
                        body.normal[3 * at + 1] = this.hit.ny;
                        body.normal[3 * at + 2] = this.hit.nz;
                    }
                    if (depth > 0) {
                        // The normal points out of the table or the pusher: the way the body is pushed.
                        const nx = body.normal[3 * at], ny = body.normal[3 * at + 1], nz = body.normal[3 * at + 2];
                        const give = this.rigidGive(body, r, nx, ny, nz);
                        // A pusher's face gives: the push is that of a spring, counted over the sweeps.
                        const soft = pusher ? (pusher.softness * pusher.touched) / (this.h * this.h) : 0;
                        const push = Math.max(-body.pushSum[at], (depth - soft * body.pushSum[at]) / (give + soft));
                        if (pusher) {
                            pusher.pushed += (nx * pusher.axis[0] + ny * pusher.axis[1] + nz * pusher.axis[2]) * push;
                        }
                        this.rigidPush(body, r, nx * push, ny * push, nz * push);
                        body.pushSum[at] += push;
                    }
                }
            }
        }
    }

    /**
     * Friction at a point of a rigid body: it is held where it touches, as far as `room` allows
     * (what friction can still hold in this substep); past that it slides. Returns what it held.
     */
    private rigidFriction(body: RigidState, k: number, nx: number, ny: number, nz: number, room: number, pusher: PusherState | null): number {
        const r = this.a, old = this.b;
        const surface = body.surface;
        rotate(body.q, surface[k], surface[k + 1], surface[k + 2], r);
        rotate(body.qPrev, surface[k], surface[k + 1], surface[k + 2], old);
        let sx = body.x[0] + r[0] - body.xPrev[0] - old[0];
        let sy = body.x[1] + r[1] - body.xPrev[1] - old[1];
        let sz = body.x[2] + r[2] - body.xPrev[2] - old[2];
        if (pusher) {
            const moved = pusher.travel - pusher.travelPrev;
            sx -= pusher.axis[0] * moved + pusher.base[0] - pusher.basePrev[0];
            sy -= pusher.axis[1] * moved + pusher.base[1] - pusher.basePrev[1];
            sz -= pusher.axis[2] * moved + pusher.base[2] - pusher.basePrev[2];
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

    /** For the trial's records: where each pusher is, and the pose of each rigid body. */
    snapshot(): { pushers: number[][]; rigid: number[][] } {
        return {
            pushers: this.pushers.map((p) => [p.base[0] + p.axis[0] * p.travel, p.base[1] + p.axis[1] * p.travel, p.base[2] + p.axis[2] * p.travel, ...p.half]),
            rigid: this.rigid.map((body) => [...body.x, ...body.q]),
        };
    }
}
