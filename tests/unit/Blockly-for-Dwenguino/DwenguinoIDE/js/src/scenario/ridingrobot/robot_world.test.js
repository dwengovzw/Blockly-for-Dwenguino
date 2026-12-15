// The riding robot's world in centimetres (A12.6): what the motors do to the robot in a given
// time, the edge of the field, and what the sonar measures.
import { describe, expect, test } from "@jest/globals";
import { FIELD, ROBOT, START, distanceToWall, drive, keepInside, step, wrapAround }
    from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/ridingrobot/robot_world.ts";

const full = { motor1: 255, motor2: 255 };
const at = (x, y, heading = 0) => ({ x, y, heading });

describe("driving", () => {
    test("both motors at the highest value: 50 cm in a second, straight ahead", () => {
        const pose = drive(START, full, 1000);
        expect(pose.x).toBeCloseTo(START.x + 50, 6);
        expect(pose.y).toBeCloseTo(START.y, 6);
        expect(pose.heading).toBe(0);
    });

    test("the speed follows the motor value, also backwards", () => {
        expect(drive(at(50, 50), { motor1: 51, motor2: 51 }, 1000).x).toBeCloseTo(60, 6);
        expect(drive(at(50, 50), { motor1: -255, motor2: -255 }, 500).x).toBeCloseTo(25, 6);
        expect(drive(at(50, 50), { motor1: 0, motor2: 0 }, 5000)).toEqual(at(50, 50));
    });

    test("it drives along its heading: 90 degrees is down", () => {
        const pose = drive(at(50, 20, 90), full, 1000);
        expect(pose.x).toBeCloseTo(50, 6);
        expect(pose.y).toBeCloseTo(70, 6);
    });

    test("motor 2 faster than motor 1 turns it to its right, the other way round to its left", () => {
        expect(drive(at(50, 50), { motor1: 100, motor2: 200 }, 100).heading).toBeGreaterThan(0);
        expect(drive(at(50, 50), { motor1: 100, motor2: 200 }, 100).heading).toBeLessThan(90);
        expect(drive(at(50, 50), { motor1: 200, motor2: 100 }, 100).heading).toBeGreaterThan(270);
    });

    test("the motors against each other: it turns on the spot, once around in 2π·7.5/50 s", () => {
        const around = 2 * Math.PI * (ROBOT.wheelDistance / 2) / ROBOT.topSpeed * 1000;
        const quarter = drive(at(50, 50), { motor1: -255, motor2: 255 }, around / 4);
        expect(quarter.x).toBeCloseTo(50, 6);
        expect(quarter.y).toBeCloseTo(50, 6);
        expect(quarter.heading).toBeCloseTo(90, 6);
        expect(drive(at(50, 50), { motor1: 255, motor2: -255 }, around / 4).heading).toBeCloseTo(270, 6);
    });

    test("the path is the same however the time is cut in steps", () => {
        const motors = { motor1: 120, motor2: 230 };
        const once = drive(at(60, 40, 30), motors, 800);
        let fine = at(60, 40, 30);
        for (let i = 0; i < 800; i++) {
            fine = drive(fine, motors, 1);
        }
        let frames = at(60, 40, 30);
        for (let i = 0; i < 50; i++) {
            frames = drive(frames, motors, 16);
        }
        for (const pose of [fine, frames]) {
            expect(pose.x).toBeCloseTo(once.x, 6);
            expect(pose.y).toBeCloseTo(once.y, 6);
            expect(pose.heading).toBeCloseTo(once.heading, 6);
        }
    });

    test("a motor value outside its range counts as the highest, and no number as 0", () => {
        expect(drive(at(50, 50), { motor1: 900, motor2: 900 }, 1000).x).toBeCloseTo(100, 6);
        expect(drive(at(50, 50), { motor1: NaN, motor2: undefined }, 1000)).toEqual(at(50, 50));
    });
});

describe("the open field", () => {
    test("a robot that leaves on one side comes back in on the other", () => {
        expect(wrapAround(at(FIELD.width + 5, 40)).x).toBeCloseTo(5, 6);
        expect(wrapAround(at(-5, 40)).x).toBeCloseTo(FIELD.width - 5, 6);
        expect(wrapAround(at(40, FIELD.height + 2)).y).toBeCloseTo(2, 6);
        expect(wrapAround(at(40, -2)).y).toBeCloseTo(FIELD.height - 2, 6);
        expect(wrapAround(at(40, 40, 77))).toEqual(at(40, 40, 77));
    });

    test("a step drives and wraps: 4 seconds ahead is 200 cm further on a field of 150", () => {
        expect(step(at(30, 30), full, 4000, false).x).toBeCloseTo(80, 6);
    });
});

describe("the field with walls", () => {
    test("a wall stops the robot with its front against it", () => {
        const pose = step(at(30, 30), full, 10000, true);
        expect(pose.x).toBeCloseTo(FIELD.width - ROBOT.length / 2, 6);
        expect(pose.y).toBeCloseTo(30, 6);
        expect(distanceToWall(pose)).toBeCloseTo(0, 6);
    });

    test("the room the robot needs follows its heading", () => {
        expect(keepInside(at(0, 0, 0))).toEqual(at(ROBOT.length / 2, ROBOT.width / 2, 0));
        const turned = keepInside(at(0, 0, 90));
        expect(turned.x).toBeCloseTo(ROBOT.width / 2, 6);
        expect(turned.y).toBeCloseTo(ROBOT.length / 2, 6);
        const far = keepInside(at(999, 999, 180));
        expect(far.x).toBeCloseTo(FIELD.width - ROBOT.length / 2, 6);
        expect(far.y).toBeCloseTo(FIELD.height - ROBOT.width / 2, 6);
    });

    test("the sonar measures from the robot's front to the wall it looks at, in cm", () => {
        expect(distanceToWall(START)).toBeCloseTo(FIELD.width - START.x - ROBOT.length / 2, 6); // 112.5
        expect(distanceToWall(at(30, 30, 90))).toBeCloseTo(FIELD.height - 30 - ROBOT.length / 2, 6);
        expect(distanceToWall(at(30, 30, 180))).toBeCloseTo(30 - ROBOT.length / 2, 6);
        expect(distanceToWall(at(30, 30, 270))).toBeCloseTo(30 - ROBOT.length / 2, 6);
    });

    test("looking at a corner, the nearest of the two walls counts", () => {
        // From the middle, 45 degrees down to the right: the bottom wall is nearer than the right one.
        const front = ROBOT.length / 2;
        const expected = (FIELD.height - 50) / Math.sin(Math.PI / 4) - front;
        expect(distanceToWall(at(75, 50, 45))).toBeCloseTo(expected, 6);
    });

    test("the sonar never reads below 0, also for a robot pushed into a wall", () => {
        expect(distanceToWall(at(FIELD.width, 50, 0))).toBe(0);
    });
});
