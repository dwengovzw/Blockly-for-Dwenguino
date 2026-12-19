// The physics of the pick-and-place scene (A17.1): the own solver behind `PhysicsWorld`, tried with
// an object that is squeezed between two plates, lifted, held and put down again.
import { describe, expect, test } from "@jest/globals";
import { XpbdWorld } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/physics/xpbd/world.ts";
import { detCos, detSin, DET_PI } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/physics/xpbd/det_math.ts";
import { pointBody } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/physics/xpbd/bodies.ts";
import { squeezeAndLift, TRIAL_OBJECTS } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/physics/squeeze_trial.ts";

const trial = (name, force, more = {}) => squeezeAndLift(new XpbdWorld(), TRIAL_OBJECTS[name], { force, hold: 0.5, ...more });

describe("sine and cosine that give the same digits everywhere", () => {
    test("they are the sine and the cosine", () => {
        for (let angle = -2 * DET_PI; angle <= 2 * DET_PI; angle += 0.137) {
            expect(detSin(angle)).toBeCloseTo(Math.sin(angle), 10);
            expect(detCos(angle)).toBeCloseTo(Math.cos(angle), 10);
        }
    });
});

describe("an object on the table", () => {
    test.each(["cube", "sponge", "cup"])("a %s stays where it is and keeps its shape", (name) => {
        const world = new XpbdWorld();
        const description = TRIAL_OBJECTS[name];
        const height = description.shape.type === "box" ? description.shape.size[1] : description.shape.height;
        const object = world.addObject(description, [0, height / 2, 0]);
        for (let step = 0; step < 30; step++) {
            world.step(1 / 60);
        }
        const before = object.centre();
        for (let step = 0; step < 120; step++) {
            world.step(1 / 60);
        }
        const after = object.centre();
        for (let axis = 0; axis < 3; axis++) {
            expect(Math.abs(after[axis] - before[axis])).toBeLessThan(0.00005);
        }
        expect(object.damage().deformed).toBeLessThan(0.002);
        expect(object.damage().yielded).toBe(0);
    });

    test("a soft object is made of points in groups, and every point is in one", () => {
        for (const name of ["sponge", "cup"]) {
            const body = pointBody(TRIAL_OBJECTS[name]);
            const grouped = new Set(body.groups.flatMap((group) => group.points));
            expect(grouped.size).toBe(body.points.length / 3);
        }
    });
});

describe("a hard cube of 300 g between two plates", () => {
    // Friction 0.5 on two sides carries 0.3 kg from 2.9 N per plate, and a little more while the arm speeds up.
    test("with too little force it stays on the table", () => {
        expect(trial("cube", 2).lifted).toBe(false);
    });

    test("with enough force it is lifted, held without slipping and put back", () => {
        const result = trial("cube", 6);
        expect(result.lifted).toBe(true);
        expect(Math.abs(result.slipped)).toBeLessThan(0.0001);
        expect(Math.abs(result.restHeight)).toBeLessThan(0.0001);
        expect(result.sound).toBe(true);
    });

    test("the plates press with their largest force and not with more", () => {
        for (const force of [4, 6]) {
            const result = trial("cube", force);
            expect(result.holdForce).toBeGreaterThan(0.95 * force);
            expect(result.holdForce).toBeLessThan(1.1 * force);
        }
    });

    test("it does not creep out of the plates while it is held", () => {
        const result = trial("cube", 4, { hold: 3 });
        expect(result.lifted).toBe(true);
        expect(Math.abs(result.slipped)).toBeLessThan(0.0002);
    });
});

describe("a sponge between two plates", () => {
    test("it is squeezed as far as its stiffness says, and comes back", () => {
        const { shape, material } = TRIAL_OBJECTS.sponge;
        for (const force of [1, 3]) {
            const result = trial("sponge", force);
            // Stress over stiffness: the force on the side of 3 by 9 cm.
            const strain = force / (material.stiffness * shape.size[1] * shape.size[2]);
            expect(result.lifted).toBe(true);
            expect(1 - result.squeezedTo).toBeGreaterThan(0.7 * strain);
            expect(1 - result.squeezedTo).toBeLessThan(1.4 * strain);
            expect(result.holdForce).toBeCloseTo(force, 1);
            expect(result.damage.deformed).toBeLessThan(0.002);
        }
    });

    test("more force squeezes it further", () => {
        expect(trial("sponge", 6).squeezedTo).toBeLessThan(trial("sponge", 3).squeezedTo - 0.05);
    });

    test("the squeeze does not depend on how small the substeps are", () => {
        const fine = squeezeAndLift(new XpbdWorld({ substeps: 40 }), TRIAL_OBJECTS.sponge, { force: 3, hold: 0.5 });
        expect(Math.abs(fine.squeezedTo - trial("sponge", 3).squeezedTo)).toBeLessThan(0.02);
    });
});

describe("a paper cup between two plates", () => {
    test("held lightly it keeps its shape", () => {
        const result = trial("cup", 0.3);
        expect(result.lifted).toBe(true);
        expect(result.damage.deformed).toBeLessThan(0.002);
        expect(result.damage.yielded).toBeLessThan(0.03);
    });

    test("squeezed hard it is dented for good", () => {
        const result = trial("cup", 6);
        expect(result.lifted).toBe(true);
        expect(result.damage.deformed).toBeGreaterThan(0.01);
        expect(result.damage.yielded).toBeGreaterThan(0.2);
        expect(result.damage.torn).toBe(0);
        expect(result.sound).toBe(true);
    });
});

describe("a soft object that can fall apart", () => {
    const berry = (force) => {
        const description = JSON.parse(JSON.stringify(TRIAL_OBJECTS.sponge));
        Object.assign(description.material, { yieldStrain: 0.15, plasticLimit: 0.5, breakStrain: 0.6 });
        return squeezeAndLift(new XpbdWorld(), description, { force, hold: 0.5 });
    };

    test("it is whole after a light squeeze, dented after a firm one and torn after a hard one", () => {
        const light = berry(1), firm = berry(5), hard = berry(10);
        expect(light.damage.yielded).toBe(0);
        expect(firm.damage.yielded).toBeGreaterThan(0.1);
        expect(firm.damage.torn).toBe(0);
        expect(hard.damage.torn).toBeGreaterThan(0.5);
        expect(hard.sound).toBe(true);
    });
});

describe("the same run twice", () => {
    test.each(["cube", "sponge", "cup"])("a %s ends at exactly the same numbers", (name) => {
        const run = () => {
            const world = new XpbdWorld();
            const result = squeezeAndLift(world, TRIAL_OBJECTS[name], { force: 4, hold: 0.2 });
            return JSON.stringify([result, world.snapshot()]);
        };
        expect(run()).toBe(run());
    });
});
