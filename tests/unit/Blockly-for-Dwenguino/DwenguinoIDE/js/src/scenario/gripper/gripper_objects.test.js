// The objects of the task (A17.6): a sponge, a strawberry and a paper cup next to the cube, and
// what a run does to each. The "program" closes the gripper to one servo angle when the arm asks
// (the arm sends close and open itself here), so that each test is about how hard the grasp is.
import { describe, expect, test } from "@jest/globals";
import GripperScene from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/gripper_scene.ts";
import { OBJECTS, OBJECT_NAMES, damageOf, objectFrom, sizeOf } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/objects.ts";
import { XpbdWorld } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/physics/xpbd/world.ts";

const STEP = 1 / 60;
const PARALLEL = { mechanism: "parallel", fingers: 2, fingertip: "sensor" };

/** A whole run with this object, the gripper closing to this servo angle. */
const run = (object, angle, config = PARALLEL) => {
    const scene = new GripperScene(config, { object, signal: "bluetooth" });
    let worst = scene.state().damage, held = false;
    for (let time = 0; time < 20; time += STEP) {
        scene.setServos(new Array(config.fingers).fill(scene.closeAsked() ? angle : 0));
        scene.advance(STEP);
        const state = scene.state();
        held = held || state.held;
        if (state.damage.millimetres > worst.millimetres) {
            worst = state.damage;
        }
        if (state.result) {
            return { ...state.result, held, worst, state };
        }
    }
    throw new Error("the run did not end");
};

describe("the objects", () => {
    test("there are four, and what is no name of one is the cube", () => {
        expect(OBJECT_NAMES).toEqual(["cube", "sponge", "strawberry", "cup"]);
        expect(objectFrom("cup")).toBe("cup");
        expect(objectFrom("paper")).toBe("cube");
        expect(objectFrom(undefined)).toBe("cube");
    });

    test("each is a small everyday object of less than 300 g that fits between the open fingers", () => {
        for (const name of OBJECT_NAMES) {
            const { description } = OBJECTS[name];
            expect(description.material.mass).toBeLessThan(0.3);
            expect(sizeOf(description)[0]).toBeLessThan(0.079);
        }
        expect(sizeOf(OBJECTS.cup.description)).toEqual([0.072, 0.09, 0.072]);
    });

    test("damage is a word and a number: whole, dented from a lasting change of shape, broken from torn material", () => {
        const strawberry = OBJECTS.strawberry;
        expect(damageOf(strawberry, { deformed: 0, torn: 0 })).toEqual({ state: "whole", millimetres: 0 });
        // A share of the longest side (38 mm): 1 % is 0.38 mm, 5 % is 1.9 mm.
        expect(damageOf(strawberry, { deformed: 0.01, torn: 0 })).toEqual({ state: "whole", millimetres: 0.4 });
        expect(damageOf(strawberry, { deformed: 0.05, torn: 0 })).toEqual({ state: "dented", millimetres: 1.9 });
        expect(damageOf(strawberry, { deformed: 0.05, torn: 0.1 })).toEqual({ state: "broken", millimetres: 1.9 });
        // Never more than its own size, however far the pieces of a broken one lie apart.
        expect(damageOf(strawberry, { deformed: 9, torn: 0.5 })).toEqual({ state: "broken", millimetres: 38 });
        // A cube and a sponge are never damaged.
        expect(damageOf(OBJECTS.cube, { deformed: 0.5, torn: 0.5 }).state).toBe("whole");
        expect(damageOf(OBJECTS.sponge, { deformed: 0.5, torn: 0.5 }).state).toBe("whole");
    });

    test("a rounded object is made of points in and just around its egg shape, with a closed surface of triangles for the picture", () => {
        const world = new XpbdWorld();
        const strawberry = world.addObject(OBJECTS.strawberry.description, [0, 0.019, 0]);
        const points = strawberry.points(), skin = strawberry.skin();
        const [sx, sy, sz] = OBJECTS.strawberry.description.shape.size;
        expect(points.length / 3).toBeGreaterThan(50);
        for (let k = 0; k < points.length; k += 3) {
            const x = points[k] / (sx / 2), y = (points[k + 1] - 0.019) / (sy / 2), z = points[k + 2] / (sz / 2);
            // The corners of a cell whose middle is inside can lie a little outside.
            expect(x * x + y * y + z * z).toBeLessThan(1.3);
        }
        expect(skin.radius).toBeGreaterThan(0);
        expect(skin.triangles.length % 3).toBe(0);
        // Closed: every edge is in two triangles.
        const edges = new Map();
        for (let k = 0; k < skin.triangles.length; k += 3) {
            for (let e = 0; e < 3; e++) {
                const a = skin.triangles[k + e], b = skin.triangles[k + ((e + 1) % 3)];
                expect(a).toBeLessThan(points.length / 3);
                const key = a < b ? `${a} ${b}` : `${b} ${a}`;
                edges.set(key, (edges.get(key) ?? 0) + 1);
            }
        }
        expect([...new Set(edges.values())]).toEqual([2]);
        // A rigid object has no such surface.
        expect(world.addObject(OBJECTS.cube.description, [0.2, 0.02, 0]).skin()).toBeNull();
    });

    test("each stands still and whole on the table", () => {
        for (const name of ["sponge", "strawberry", "cup"]) {
            const scene = new GripperScene(PARALLEL, { object: name });
            const before = scene.state().object.centre;
            for (let step = 0; step < 60; step++) {
                scene.advance(STEP);
            }
            const state = scene.state();
            expect(state.object.name).toBe(name);
            expect(state.object.points.length).toBeGreaterThan(0);
            // It sags a little under its own weight.
            expect(state.damage.state).toBe("whole");
            expect(state.damage.millimetres).toBeLessThan(0.3);
            expect(state.held).toBe(false);
            for (let axis = 0; axis < 3; axis++) {
                expect(Math.abs(state.object.centre[axis] - before[axis])).toBeLessThan(0.001);
            }
        }
    });
});

describe("a run with a soft object", () => {
    test("the sponge: too loose a grasp leaves it, a firmer one places it whole", () => {
        const loose = run("sponge", 45);
        expect(loose.outcome).toBe("missed");
        const right = run("sponge", 75);
        expect(right.outcome).toBe("placed");
        expect(right.damage.state).toBe("whole");
        // It was squeezed on the way, and sprang back.
        expect(right.worst.millimetres).toBeGreaterThan(0.5);
        expect(right.damage.millimetres).toBeLessThan(0.2);
    });

    test("the sponge at the servo's full force stays between the fingers and comes back whole", () => {
        const hard = run("sponge", 180);
        expect(hard.held).toBe(true);
        expect(hard.outcome).toBe("placed");
        expect(hard.damage.state).toBe("whole");
    });

    test("the strawberry: placed whole by a gentle grasp, dented by a firm one, broken by the full force", () => {
        const gentle = run("strawberry", 88);
        expect(gentle.outcome).toBe("placed");
        expect(gentle.damage.state).toBe("whole");
        const firm = run("strawberry", 100);
        expect(firm.outcome).toBe("placed");
        expect(firm.damage.state).toBe("dented");
        expect(firm.damage.millimetres).toBeGreaterThan(0.5);
        const hard = run("strawberry", 180);
        expect(hard.damage.state).toBe("broken");
    });

    test("the paper cup: placed whole by a gentle grasp, and it keeps the dent of a firmer one", () => {
        const gentle = run("cup", 30);
        expect(gentle.outcome).toBe("placed");
        expect(gentle.damage.state).toBe("whole");
        const firm = run("cup", 70);
        expect(firm.outcome).toBe("placed");
        expect(firm.damage.state).toBe("dented");
        expect(firm.damage.millimetres).toBeGreaterThan(1);
        const hard = run("cup", 180);
        expect(hard.damage.state).toBe("dented");
        expect(hard.damage.millimetres).toBeGreaterThan(firm.damage.millimetres);
    });

    test("the other two mechanisms take the sponge along as well", () => {
        for (const mechanism of ["rotating", "flexible"]) {
            const result = run("sponge", 180, { mechanism, fingers: 2, fingertip: "sensor" });
            expect(result.outcome).toBe("placed");
        }
    });

    test("the same run twice gives the same result, to the last digit", () => {
        const first = run("strawberry", 100), second = run("strawberry", 100);
        expect(second.outcome).toBe(first.outcome);
        expect(second.distance).toBe(first.distance);
        expect(second.damage).toEqual(first.damage);
        expect([...second.state.object.centre]).toEqual([...first.state.object.centre]);
    });

    test("the cube's result says it is whole", () => {
        const result = run("cube", 180);
        expect(result.outcome).toBe("placed");
        expect(result.damage).toEqual({ state: "whole", millimetres: 0 });
    });
});
