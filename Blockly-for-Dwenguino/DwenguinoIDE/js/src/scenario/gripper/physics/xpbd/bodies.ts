/**
 * Soft objects as points (REFACTORING_PLAN.md A17.1). What keeps an object in shape is its
 * groups: a group is a handful of neighbouring points that are pulled back to the shape they
 * had together, wherever that shape has moved or turned to. How hard they are pulled is the
 * stiffness; a group that is pushed too far out of shape keeps part of the new shape (a dent),
 * and one pushed further still falls apart (a tear).
 *
 * Springs between the points were tried first and cannot do this for a light object: at 20
 * substeps a spring is at most as stiff as the mass of a point over the square of the substep,
 * which let a paper cup of 8 g go oval under 0.3 N. A group does not hinge at a point.
 */
import type { ObjectDescription } from "../physics_world.ts";
import { detCos, detSin, DET_PI } from "./det_math.ts";

export interface Group {
    points: number[];
    /** How hard each point is pulled to its place in the group (newton per metre). */
    stiffness: number;
}

export interface PointBody {
    /** x y z of each point, around the object's centre at the origin (a cup: its bottom on y = 0). */
    points: number[];
    /** The radius of every point: half the distance between neighbours. */
    radius: number;
    groups: Group[];
    /**
     * Points that were further apart than this in the first shape cannot pass through each other:
     * a thin wall that folds onto itself, a foam whose cells are pressed shut.
     */
    touchBeyond: number;
    /** The size the damage is told against. */
    size: number;
    /** The outside as triangles between points, for the view. */
    skin: number[];
}

/** How many times stiffer the rolled rim and the bottom of a cup are than its wall. */
const RIM = 3;

/** The four corners of each of the six faces of a cell (as the corners of a group are counted), seen from outside. */
const FACES = [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]];
/** The neighbour cell behind each of those faces. */
const BEHIND = [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]];

/**
 * A solid block as a grid of points; every cell of the grid is a group of its eight corners. A
 * rounded solid is the same grid without the cells whose middle lies outside its egg shape.
 */
export function solidBlock(description: ObjectDescription): PointBody {
    const shape = description.shape;
    if (shape.type !== "box" && shape.type !== "ellipsoid") {
        throw new Error("solidBlock needs a box or a rounded solid");
    }
    const size = shape.size;
    const longest = Math.max(size[0], size[1], size[2]);
    const spacing = longest / (description.resolution ?? 7);
    const radius = spacing / 2;
    // The points lie inside the block by their radius, so that their balls fill it exactly.
    const count = size.map((side) => Math.max(2, Math.round((side - spacing) / spacing) + 1));
    const step = size.map((side, axis) => (side - spacing) / (count[axis] - 1));
    const index = (x: number, y: number, z: number) => (x * count[1] + y) * count[2] + z;
    const points: number[] = [];
    for (let x = 0; x < count[0]; x++) {
        for (let y = 0; y < count[1]; y++) {
            for (let z = 0; z < count[2]; z++) {
                points.push((x - (count[0] - 1) / 2) * step[0], (y - (count[1] - 1) / 2) * step[1], (z - (count[2] - 1) / 2) * step[2]);
            }
        }
    }
    // A cell squeezed along an axis by a share e moves each corner e * step / 2 from its place;
    // its four corners on a side then carry the stress on the cell's share of the block's side:
    // stiffness = modulus * area / (2 * step). One number for a cell: the mean of the three axes.
    const modulus = description.material.stiffness ?? 30000;
    const cell = size.map((side, axis) => side / (count[axis] - 1));
    const stiffness = (modulus * ((cell[1] * cell[2]) / step[0] + (cell[0] * cell[2]) / step[1] + (cell[0] * cell[1]) / step[2])) / 6;
    // The cells that are part of the object.
    const kept = (x: number, y: number, z: number): boolean => {
        if (x < 0 || y < 0 || z < 0 || x + 1 >= count[0] || y + 1 >= count[1] || z + 1 >= count[2]) {
            return false;
        }
        if (shape.type === "box") {
            return true;
        }
        // The middle of the cell, as a share of half the grid: inside the egg shape (a little
        // generous, so that a coarse grid keeps its outer cells).
        const at = [x, y, z].map((value, axis) => (2 * (value + 0.5)) / (count[axis] - 1) - 1);
        return at[0] * at[0] + at[1] * at[1] + at[2] * at[2] <= 1.05;
    };
    const cornerOf = (x: number, y: number, z: number, corner: number) => index(x + (corner & 1), y + ((corner >> 1) & 1), z + ((corner >> 2) & 1));
    const groups: Group[] = [];
    const skin: number[] = [];
    const used = new Set<number>();
    for (let x = 0; x + 1 < count[0]; x++) {
        for (let y = 0; y + 1 < count[1]; y++) {
            for (let z = 0; z + 1 < count[2]; z++) {
                if (!kept(x, y, z)) {
                    continue;
                }
                const corners: number[] = [];
                for (let corner = 0; corner < 8; corner++) {
                    corners.push(cornerOf(x, y, z, corner));
                    used.add(cornerOf(x, y, z, corner));
                }
                groups.push({ points: corners, stiffness });
                // A face with no cell behind it is outside.
                FACES.forEach((face, side) => {
                    if (!kept(x + BEHIND[side][0], y + BEHIND[side][1], z + BEHIND[side][2])) {
                        const [a, b, c, d] = face.map((corner) => corners[corner]);
                        skin.push(a, b, c, a, c, d);
                    }
                });
            }
        }
    }
    // Neighbours are kept apart by their cell; the ones after them stop the cells from folding through.
    const body: PointBody = { points, radius, groups, touchBeyond: 1.8 * Math.max(step[0], step[1], step[2]), size: longest, skin };
    return used.size === points.length / 3 ? body : withoutLoosePoints(body, used);
}

/** The same body without the points that no group uses. */
function withoutLoosePoints(body: PointBody, used: Set<number>): PointBody {
    const renumbered = new Map<number, number>();
    const points: number[] = [];
    for (let point = 0; point < body.points.length / 3; point++) {
        if (used.has(point)) {
            renumbered.set(point, points.length / 3);
            points.push(body.points[3 * point], body.points[3 * point + 1], body.points[3 * point + 2]);
        }
    }
    return {
        ...body,
        points,
        groups: body.groups.map((group) => ({ ...group, points: group.points.map((point) => renumbered.get(point)!) })),
        skin: body.skin.map((point) => renumbered.get(point)!),
    };
}

/**
 * A cup as a thin wall of points in rings. Every two rings next to each other are a group: that keeps the wall round and straight, and
 * is where a dent stays. The rolled rim and the bottom are stiffer than the wall.
 */
export function cup(description: ObjectDescription): PointBody {
    const shape = description.shape;
    if (shape.type !== "cup") {
        throw new Error("cup needs a cup");
    }
    const around = description.resolution ?? 16;
    // A point's ball is half the smallest distance between neighbours: at the bottom ring.
    const radius = (DET_PI * shape.bottomRadius) / around;
    const slant = Math.sqrt(shape.height * shape.height + (shape.topRadius - shape.bottomRadius) ** 2);
    const meanRing = (2 * DET_PI * (shape.topRadius + shape.bottomRadius)) / 2 / around;
    const rings = Math.max(3, Math.round(slant / meanRing)) + 1;
    const index = (ring: number, at: number) => ring * around + (((at % around) + around) % around);
    const points: number[] = [];
    for (let ring = 0; ring < rings; ring++) {
        const share = ring / (rings - 1);
        const ringRadius = shape.bottomRadius + share * (shape.topRadius - shape.bottomRadius) - radius;
        const y = radius + share * (shape.height - 2 * radius);
        for (let at = 0; at < around; at++) {
            const angle = (2 * DET_PI * at) / around;
            points.push(ringRadius * detCos(angle), y, ringRadius * detSin(angle));
        }
    }
    const centre = points.length / 3;
    points.push(0, radius, 0);

    const stiffness = description.material.bendStiffness ?? 150;
    const groups: Group[] = [];
    for (let ring = 0; ring < rings; ring++) {
        if (ring + 1 < rings) {
            const members: number[] = ring === 0 ? [centre] : [];
            for (let at = 0; at < around; at++) {
                members.push(index(ring, at), index(ring + 1, at));
            }
            groups.push({ points: members, stiffness: ring === 0 || ring + 2 === rings ? RIM * stiffness : stiffness });
        }
    }
    // The wall between the rings, seen from outside, and the bottom.
    const skin: number[] = [];
    for (let at = 0; at < around; at++) {
        for (let ring = 0; ring + 1 < rings; ring++) {
            const a = index(ring, at), b = index(ring, at + 1), c = index(ring + 1, at + 1), d = index(ring + 1, at);
            skin.push(a, d, c, a, c, b);
        }
        skin.push(centre, index(0, at), index(0, at + 1));
    }
    return { points, radius, groups, touchBeyond: 2.5 * meanRing, size: shape.height, skin };
}

export function pointBody(description: ObjectDescription): PointBody {
    return description.shape.type === "cup" ? cup(description) : solidBlock(description);
}
