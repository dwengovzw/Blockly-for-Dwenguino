/**
 * The objects of the pick-and-place task (REFACTORING_PLAN.md A17.6): a rigid cube and three soft
 * things, and what a run did to one of them. Without the DOM.
 *
 * Every number of the soft objects is a guess (typical sizes and weights; materials chosen so
 * that they behave plausibly), until the competition's objects are measured and a grasp of each
 * is filmed. The physics is in metres, kilograms and newtons.
 */
import type { Damage, ObjectDescription } from "./physics/physics_world.ts";

export type ObjectName = "cube" | "sponge" | "strawberry" | "cup";
export const OBJECT_NAMES: ObjectName[] = ["cube", "sponge", "strawberry", "cup"];

export interface TaskObject {
    description: ObjectDescription;
    /** Deformed for good by more than this (metres, the mean over its points), it counts as dented. */
    dentedFrom: number;
    /** With more than this share of its material torn, it counts as broken. */
    brokenFrom: number;
}

export const OBJECTS: Record<ObjectName, TaskObject> = {
    // A wooden cube of 4 cm, 40 g.
    cube: {
        description: { name: "cube", shape: { type: "box", size: [0.04, 0.04, 0.04] }, material: { mass: 0.04, friction: 0.5, rigid: true } },
        dentedFrom: Infinity,
        brokenFrom: Infinity,
    },
    // A dry kitchen sponge, standing on its long side: it springs back, slowly.
    sponge: {
        description: {
            name: "sponge",
            shape: { type: "box", size: [0.05, 0.06, 0.08] },
            material: { mass: 0.01, friction: 0.8, stiffness: 10000, damping: 0.01 },
            resolution: 7,
        },
        dentedFrom: Infinity,
        brokenFrom: Infinity,
    },
    // A strawberry of 20 g: firm, bruised by a firm squeeze and crushed by a hard one.
    strawberry: {
        description: {
            name: "strawberry",
            shape: { type: "ellipsoid", size: [0.034, 0.038, 0.034] },
            material: { mass: 0.02, friction: 0.6, stiffness: 60000, damping: 0.01, yieldStrain: 0.15, plasticLimit: 0.5, breakStrain: 0.6 },
            resolution: 6,
        },
        dentedFrom: 0.0005,
        brokenFrom: 0.02,
    },
    // A paper cup of 2 dl, 8 g: a thin wall that keeps the dents it gets.
    cup: {
        description: {
            name: "cup",
            shape: { type: "cup", bottomRadius: 0.025, topRadius: 0.036, height: 0.09 },
            material: { mass: 0.008, friction: 0.4, bendStiffness: 150, yieldStrain: 0.05, plasticLimit: 0.5 },
            resolution: 16,
        },
        dentedFrom: 0.001,
        brokenFrom: Infinity,
    },
};

/** The object with this name; what is no name of one is the cube. */
export function objectFrom(name: unknown): ObjectName {
    return OBJECT_NAMES.includes(name as ObjectName) ? (name as ObjectName) : "cube";
}

/** The box an object fits in: its three sizes. */
export function sizeOf(description: ObjectDescription): [number, number, number] {
    const shape = description.shape;
    return shape.type === "cup" ? [2 * shape.topRadius, shape.height, 2 * shape.topRadius] : [shape.size[0], shape.size[1], shape.size[2]];
}

export type ObjectState = "whole" | "dented" | "broken";

/** What a run did to the object for good: a fact, not a mark. */
export interface ObjectDamage {
    state: ObjectState;
    /** How far its shape stays from what it was: the mean over its points, in tenths of a millimetre exact. */
    millimetres: number;
}

export function damageOf(object: TaskObject, damage: Damage): ObjectDamage {
    const [sx, sy, sz] = sizeOf(object.description);
    // The physics tells the deformation as a share of the size it measures against: the longest side of a solid, the height of a cup.
    const against = object.description.shape.type === "cup" ? sy : Math.max(sx, sy, sz);
    // Not more than its own size: the pieces of a broken object can end far apart, which says nothing more.
    const deformed = Math.min(damage.deformed, 1) * against;
    return {
        state: damage.torn > object.brokenFrom ? "broken" : deformed > object.dentedFrom ? "dented" : "whole",
        millimetres: Math.round(deformed * 10000) / 10,
    };
}
