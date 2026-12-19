// Grasping a rigid cube with the kit's grippers (A17.3): the fingers as bodies in the physics, with
// the speed and the torque of their servo, tried on a gripper that hangs over the cube and is lifted.
import { describe, expect, test } from "@jest/globals";
import { CLOSED_AT, KIT, contactBoxes, transform } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/gripper_kit.ts";
import GripperBody from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/gripper_body.ts";
import { CUBE, plateHeight } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/gripper_scene.ts";
import { XpbdWorld } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/physics/xpbd/world.ts";

const gripper = (mechanism = "parallel", fingers = 2, fingertip = "sensor") => ({ mechanism, fingers, fingertip });
const cube = (mass, friction = 0.5) => ({ ...CUBE, material: { ...CUBE.material, mass, friction } });
const LIFT = { height: 0.05, speed: 0.05 };
/**
 * A gripper that hangs with its fingers just off the table, over a cube: without the arm's task
 * (pick_place.test.js has that). `objectAt`: where the cube stands (x, z).
 */
class GripperBench {
    constructor(config, { object = CUBE, objectAt = [0, 0], servoTorque } = {}) {
        this.config = config;
        this.world = new XpbdWorld();
        this.size = object.shape.size;
        this.object = this.world.addObject(object, [objectAt[0], this.size[1] / 2, objectAt[1]]);
        this.gripper = new GripperBody(this.world, config, [0, plateHeight(config), 0], { servoTorque });
    }

    /** This many seconds with every servo asked this angle, the gripper carried up or down at this speed. */
    advance(seconds, angle, speed = 0) {
        for (let finger = 0; finger < this.config.fingers; finger++) {
            this.gripper.setServo(finger, Array.isArray(angle) ? angle[finger] : angle);
        }
        this.gripper.setCarrySpeed([0, speed, 0]);
        for (let step = 0; step < Math.round(seconds * 60); step++) {
            this.world.step(1 / 60);
        }
        return this.state();
    }

    state() {
        const centre = this.object.centre();
        return {
            angles: this.gripper.angles(), bends: this.gripper.bends(), lifted: this.gripper.carried()[1],
            object: { centre, rotation: this.object.rotation() },
            held: centre[1] - this.size[1] / 2 > 0.003,
        };
    }
}
const run = (bench, seconds, angle) => bench.advance(seconds, angle);
/** Closes the fingers, lifts the gripper 5 cm and holds it there for a second. */
const grasp = (bench, angle = FULL) => {
    bench.advance(2, angle);
    bench.advance(LIFT.height / LIFT.speed, angle, LIFT.speed);
    return bench.advance(1, angle);
};
/** Opens the fingers and brings the gripper down again. */
const putBack = (bench) => {
    bench.advance(1, 0);
    return bench.advance(LIFT.height / LIFT.speed, 0, -LIFT.speed);
};
/** How far the cube is tilted (degrees). */
const tilt = (state) => 2 * Math.asin(Math.min(1, Math.hypot(state.object.rotation[0], state.object.rotation[2]))) * 180 / Math.PI;
const FULL = 180;

describe("a finger's servo", () => {
    test("turns at 600 degrees per second to the angle that is asked, and back", () => {
        const scene = new GripperBench(gripper(), { objectAt: [0, 0.2] });
        expect(run(scene, 0.05, 60).angles[0]).toBeCloseTo(30, 1);
        expect(run(scene, 0.5, 60).angles).toEqual([expect.closeTo(60, 3), expect.closeTo(60, 3)]);
        expect(run(scene, 0.05, 0).angles[0]).toBeCloseTo(30, 1);
        expect(run(scene, 0.5, 0).angles[0]).toBeCloseTo(0, 3);
    });

    test.each(["parallel", "rotating", "flexible"])("with nothing in the way a %s finger closes as far as its mechanism goes", (mechanism) => {
        const scene = new GripperBench(gripper(mechanism), { objectAt: [0, 0.2] });
        const state = run(scene, 1, FULL);
        expect(state.angles[0]).toBeCloseTo(CLOSED_AT[mechanism], 2);
        expect(scene.gripper.torques()[0]).toBe(0);
    });

    test("each finger has its own servo", () => {
        const scene = new GripperBench(gripper("parallel", 3), { objectAt: [0, 0.2] });
        expect(scene.advance(0.5, [10, 20, 30]).angles).toEqual([expect.closeTo(10, 3), expect.closeTo(20, 3), expect.closeTo(30, 3)]);
    });
});

describe("the parallelogram gripper and a cube", () => {
    test("closing on the cube, the fingers stop against it with the servo's torque", () => {
        const scene = new GripperBench(gripper());
        const state = run(scene, 0.9, FULL);
        // The pads are 4 cm apart: well before the fingers are closed.
        for (const angle of state.angles) {
            expect(angle).toBeGreaterThan(60);
            expect(angle).toBeLessThan(90);
        }
        for (const torque of scene.gripper.torques()) {
            expect(torque).toBeGreaterThan(0.9 * KIT.servoTorque);
            expect(torque).toBeLessThan(1.2 * KIT.servoTorque);
        }
        expect(state.lifted).toBe(0);
        expect(state.held).toBe(false);
    });

    test("when the gripper rises 5 cm, the cube comes along", () => {
        const scene = new GripperBench(gripper());
        const state = grasp(scene);
        expect(state.lifted).toBeCloseTo(LIFT.height, 3);
        expect(state.held).toBe(true);
        // It did not slip in the fingers, and hangs straight.
        expect(state.object.centre[1]).toBeCloseTo(0.02 + LIFT.height, 3);
        expect(tilt(state)).toBeLessThan(2);
    });

    test("it holds the cube for ten seconds without creeping", () => {
        const scene = new GripperBench(gripper("parallel", 2, "plain"), { object: cube(0.3) });
        const early = grasp(scene), late = run(scene, 10, FULL);
        expect(late.held).toBe(true);
        late.object.centre.forEach((value, axis) => expect(Math.abs(value - early.object.centre[axis])).toBeLessThan(0.0003));
        late.angles.forEach((angle, finger) => expect(Math.abs(angle - early.angles[finger])).toBeLessThan(0.3));
    });

    test("when the fingers open the cube falls back on the table and the gripper comes down", () => {
        const scene = new GripperBench(gripper());
        grasp(scene);
        const state = putBack(scene);
        expect(state.held).toBe(false);
        expect(state.object.centre[1]).toBeCloseTo(0.02, 3);
        expect(state.lifted).toBeCloseTo(0, 3);
        expect(state.angles).toEqual([expect.closeTo(0, 3), expect.closeTo(0, 3)]);
    });

    test("with too little force a heavy cube slips out of the fingers", () => {
        const weak = new GripperBench(gripper(), { object: cube(0.3), servoTorque: 0.03 });
        const state = grasp(weak);
        expect(state.lifted).toBeCloseTo(LIFT.height, 3);
        expect(state.held).toBe(false);
        // The same cube with the kit's servo is held.
        expect(grasp(new GripperBench(gripper(), { object: cube(0.3) })).held).toBe(true);
    });

    test("a cube that stands beside the fingers is missed", () => {
        const scene = new GripperBench(gripper(), { objectAt: [0, 0.03] });
        const state = grasp(scene);
        expect(state.held).toBe(false);
        expect(state.object.centre[2]).toBeCloseTo(0.03, 3);
        expect(state.angles[0]).toBeCloseTo(CLOSED_AT.parallel, 1);
    });

    test("a cube that stands off the middle is pushed there and held", () => {
        const scene = new GripperBench(gripper(), { objectAt: [0.012, 0] });
        const state = grasp(scene);
        expect(state.held).toBe(true);
        expect(Math.abs(state.object.centre[0])).toBeLessThan(0.004);
    });

    test.each([3, 4])("%i fingers hold it too", (fingers) => {
        const state = grasp(new GripperBench(gripper("parallel", fingers)));
        expect(state.held).toBe(true);
        expect(tilt(state)).toBeLessThan(5);
    });
});

describe("the rotating arm and a cube", () => {
    test("its long arm presses with little force: it holds the light cube, and a heavier one slips", () => {
        expect(grasp(new GripperBench(gripper("rotating"))).held).toBe(true);
        expect(grasp(new GripperBench(gripper("rotating"), { object: cube(0.1) })).held).toBe(false);
    });

    test("a cube that does not slide as easily is held", () => {
        expect(grasp(new GripperBench(gripper("rotating"), { object: cube(0.1, 0.9) })).held).toBe(true);
    });
});

describe("the flexible rotating arm and a cube", () => {
    test("bends where it presses on the cube, holds it, and is straight again when it opens", () => {
        const scene = new GripperBench(gripper("flexible"));
        const state = grasp(scene);
        expect(state.held).toBe(true);
        for (const bend of state.bends) {
            // Pushed outwards, at both places.
            expect(bend[0]).toBeGreaterThan(0.02);
            expect(bend[1]).toBeGreaterThan(0.005);
            expect(bend[0]).toBeLessThan(0.3);
        }
        const open = run(scene, 2, 0);
        open.bends.forEach((bend) => bend.forEach((angle) => expect(Math.abs(angle)).toBeLessThan(0.001)));
        expect(open.held).toBe(false);
    });

    test("a stiffer finger bends less", () => {
        const bendOf = (stiffness) => {
            const kept = KIT.flexible.stiffness;
            KIT.flexible.stiffness = stiffness;
            try {
                return run(new GripperBench(gripper("flexible")), 1, FULL).bends[0][0];
            } finally {
                KIT.flexible.stiffness = kept;
            }
        };
        expect(bendOf(10)).toBeLessThan(0.6 * bendOf(2.5));
    });
});

describe("the height of the gripper", () => {
    test.each(["parallel", "rotating", "flexible"])("with the %s gripper as far down as is usual, its fingers stay just off the table at every angle", (mechanism) => {
        const config = gripper(mechanism);
        const height = plateHeight(config);
        let lowest = Infinity;
        for (let angle = 0; angle <= CLOSED_AT[mechanism]; angle += 3) {
            for (const box of contactBoxes(config, [angle, angle])) {
                for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
                    lowest = Math.min(lowest, height + transform(box.matrix, [x * box.half[0], y * box.half[1], z * box.half[2]])[1]);
                }
            }
        }
        expect(lowest).toBeGreaterThan(0.003);
        expect(lowest).toBeLessThan(0.008);
    });
});

describe("a linkage in the physics", () => {
    const block = (centre) => ({ half: [0.005, 0.02, 0.02], matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...centre, 1] });

    test("a block that turns about an axis pushes a cube with its motor's torque over its arm", () => {
        const world = new XpbdWorld();
        const object = world.addObject({ name: "cube", shape: { type: "box", size: [0.04, 0.04, 0.04] }, material: { mass: 0.3, friction: 0.5, rigid: true } }, [0, 0.02, 0]);
        // An arm of 10 cm that hangs from (0.03, 0.12) and swings towards the cube; a wall behind the cube.
        const arm = 0.1, torque = 0.2;
        const swing = world.addLinkage({
            boxes: (q) => {
                const c = 1 - q[0] * q[0] / 2, s = q[0];
                return [{ half: [0.005, 0.02, 0.02], matrix: [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0.03 - arm * s, 0.12 - arm * c, 0, 1] }];
            },
            softness: 5e-5, friction: 0.5, maxForce: torque, maxSpeed: 2,
        });
        const wall = world.addLinkage({ boxes: () => [block([-0.025, 0.02, 0])], softness: 5e-5, friction: 0.5, maxForce: 0, maxSpeed: 0 });
        swing.setTarget(0.5);
        for (let step = 0; step < 90; step++) {
            world.step(1 / 60);
        }
        // It stopped against the cube, and holds it with its torque: 2 N at 10 cm.
        expect(swing.coordinates()[0]).toBeGreaterThan(0.02);
        expect(swing.coordinates()[0]).toBeLessThan(0.12);
        expect(swing.force()).toBeGreaterThan(0.9 * torque);
        expect(swing.force()).toBeLessThan(1.2 * torque);
        expect(wall.touching()).toBe(false);
        expect(Math.abs(object.centre()[0])).toBeLessThan(0.002);
    });

    test("a place that gives like a spring gives as far as the force on it asks", () => {
        const world = new XpbdWorld();
        world.addObject({ name: "cube", shape: { type: "box", size: [0.04, 0.04, 0.04] }, material: { mass: 0.3, friction: 0.5, rigid: true } }, [0, 0.02, 0]);
        // A block that the motor moves along x, on a spring of 500 N/m along the same line.
        const force = 3, stiffness = 500;
        const pusher = world.addLinkage({
            boxes: (q) => [block([0.035 - q[0] + q[1], 0.02, 0])],
            springs: [{ stiffness }],
            softness: 5e-5, friction: 0.5, maxForce: force, maxSpeed: 0.05,
        });
        world.addLinkage({ boxes: () => [block([-0.025, 0.02, 0])], softness: 5e-5, friction: 0.5, maxForce: 0, maxSpeed: 0 });
        pusher.setTarget(0.05);
        for (let step = 0; step < 120; step++) {
            world.step(1 / 60);
        }
        expect(pusher.force()).toBeGreaterThan(0.9 * force);
        expect(pusher.coordinates()[1]).toBeGreaterThan((0.8 * force) / stiffness);
        expect(pusher.coordinates()[1]).toBeLessThan((1.25 * force) / stiffness);
        // Free again, the spring is straight.
        pusher.setTarget(0);
        for (let step = 0; step < 60; step++) {
            world.step(1 / 60);
        }
        expect(Math.abs(pusher.coordinates()[1])).toBeLessThan(1e-6);
    });
});
