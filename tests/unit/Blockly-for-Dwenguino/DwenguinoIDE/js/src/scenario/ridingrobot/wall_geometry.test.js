import { describe, expect, test } from "@jest/globals";
import { keepInField, distanceToWall } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/ridingrobot/wall_geometry.js";

const robot = { width: 65, height: 83 };
const field = { width: 400, height: 300 };
/** The place of a robot that drove against a wall in the direction it looks at. */
const against = (angle) => {
    const far = { 0: [1000, 100], 90: [100, 1000], 180: [-1000, 100], 270: [100, -1000] }[angle];
    return keepInField(far[0], far[1], angle, robot, field);
};

describe("the distance the sonar measures", () => {
    test.each([0, 90, 180, 270])("is 0 when the robot stands against the wall it looks at (%i degrees)", (angle) => {
        const place = against(angle);
        expect(distanceToWall(place.x, place.y, angle, robot, field)).toBeCloseTo(0, 6);
    });

    test("is the distance from the front of the robot to the wall", () => {
        // centre at (100, 150), looking right: the front is at x = 132.5
        expect(distanceToWall(100 - 32.5, 150 - 41.5, 0, robot, field)).toBeCloseTo(400 - 132.5, 6);
        // looking left: the front is at x = 67.5
        expect(distanceToWall(100 - 32.5, 150 - 41.5, 180, robot, field)).toBeCloseTo(67.5, 6);
        // looking down: the front is at y = 182.5
        expect(distanceToWall(100 - 32.5, 150 - 41.5, 90, robot, field)).toBeCloseTo(300 - 182.5, 6);
        // looking up
        expect(distanceToWall(100 - 32.5, 150 - 41.5, 270, robot, field)).toBeCloseTo(150 - 32.5, 6);
    });

    test("looks along the robot's direction: at 45 degrees it is longer than straight ahead", () => {
        const straight = distanceToWall(100, 100, 0, robot, field);
        const turned = distanceToWall(100, 100, 45, robot, field);
        // from the same centre the bottom wall is hit first, at an angle
        const frontY = 100 + 41.5 + Math.sin(Math.PI / 4) * 32.5;
        expect(turned).toBeCloseTo((300 - frontY) / Math.sin(Math.PI / 4), 6);
        expect(turned).not.toBeCloseTo(straight, 0);
    });

    test("is never negative", () => {
        expect(distanceToWall(1000, 1000, 0, robot, field)).toBe(0);
    });
});

describe("the walls", () => {
    test("leave a robot inside the field where it is", () => {
        expect(keepInField(100, 100, 30, robot, field)).toEqual({ x: 100, y: 100 });
    });

    test("stop the robot with its side against the wall, whatever way it is turned", () => {
        // looking right, the robot is 65 wide and 83 high
        expect(keepInField(1000, 1000, 0, robot, field)).toEqual({ x: 400 - 65, y: 300 - 83 });
        // looking down, it takes 83 by 65: its drawing place sticks out of the field on paper
        const down = keepInField(-1000, 1000, 90, robot, field);
        expect(down.x + 32.5 - 41.5).toBeCloseTo(0, 6);
        expect(down.y + 41.5 + 32.5).toBeCloseTo(300, 6);
    });

    test("keep a robot in the middle of a field that is smaller than it", () => {
        const place = keepInField(0, 0, 0, robot, { width: 40, height: 40 });
        expect(place.x + 32.5).toBeCloseTo(20, 6);
        expect(place.y + 41.5).toBeCloseTo(20, 6);
    });
});
