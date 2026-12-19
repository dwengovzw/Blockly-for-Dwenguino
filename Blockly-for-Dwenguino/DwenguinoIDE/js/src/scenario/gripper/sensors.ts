/**
 * The sensor module of a fingertip (REFACTORING_PLAN.md A17.5): what its pressure sensor and its
 * distance sensor give, from what the physics knows. Without the DOM. The numbers in `SENSOR` are
 * placeholders until a real module is measured.
 */
import type { Quat, Vec3 } from "./physics/physics_world.ts";

export const SENSOR = {
    /** The pressure sensor gives its largest value (4095, as readPressureRaw of HalberdGripperSensor) at this force on the cap (newton). */
    fullForce: 20,
    most: 4095,
    /** The distance sensor (VL53L4CD) sees this far (millimetres); with nothing in front of it, it gives this. */
    farthest: 1300,
};

/** What the pressure sensor gives for this force on the cap (newton): a whole number from 0 to 4095. */
export function pressureRaw(force: number): number {
    if (!(force > 0)) {
        return 0;
    }
    return Math.min(SENSOR.most, Math.round((force / SENSOR.fullForce) * SENSOR.most));
}

/** A box somewhere in space: its middle, half its sizes, and its three axes (each of length 1). */
export interface SeenBox {
    centre: readonly number[];
    half: readonly number[];
    axes: readonly (readonly number[])[];
}

/** The axes of a box that is turned by this quaternion. */
export function axesOf(q: Quat): number[][] {
    const [x, y, z, w] = q;
    return [
        [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
        [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
        [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)],
    ];
}

/**
 * How far along a line of sight a box is: from `from`, in the direction `along` (length 1). Null
 * when the line misses the box or the box is behind. From inside a box it is 0.
 */
export function sightTo(from: Vec3, along: Vec3, box: SeenBox): number | null {
    let near = 0, far = Infinity;
    const dx = box.centre[0] - from[0], dy = box.centre[1] - from[1], dz = box.centre[2] - from[2];
    for (let axis = 0; axis < 3; axis++) {
        const a = box.axes[axis];
        const offset = dx * a[0] + dy * a[1] + dz * a[2];
        const speed = along[0] * a[0] + along[1] * a[1] + along[2] * a[2];
        if (Math.abs(speed) < 1e-12) {
            if (Math.abs(offset) > box.half[axis]) {
                return null;
            }
            continue;
        }
        const one = (offset - box.half[axis]) / speed, other = (offset + box.half[axis]) / speed;
        near = Math.max(near, Math.min(one, other));
        far = Math.min(far, Math.max(one, other));
        if (near > far) {
            return null;
        }
    }
    return near;
}

/** What the distance sensor gives: the nearest of these boxes along its line of sight, in whole millimetres. */
export function distanceSeen(from: Vec3, along: Vec3, boxes: readonly SeenBox[]): number {
    let nearest = SENSOR.farthest / 1000;
    for (const box of boxes) {
        const at = sightTo(from, along, box);
        if (at !== null && at < nearest) {
            nearest = at;
        }
    }
    return Math.round(nearest * 1000);
}
