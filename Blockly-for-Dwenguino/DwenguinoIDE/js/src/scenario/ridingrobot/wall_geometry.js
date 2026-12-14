/**
 * Where the riding robot is in the field with walls, and what its sonar measures.
 *
 * The robot is a rectangle: `width` along the direction it drives in, `height` across. It is
 * drawn at (x, y), the top left corner of the rectangle before it is turned, and turned around
 * its centre. An angle of 0 degrees points to the right, 90 degrees points down. The field goes
 * from (0, 0) to (field.width, field.height). All sizes are in the same unit.
 */

/** Half the width and half the height of the space the turned robot takes. */
function halfExtents(angle, robot) {
    const radians = angle * Math.PI / 180;
    const cos = Math.abs(Math.cos(radians));
    const sin = Math.abs(Math.sin(radians));
    return {
        x: (robot.width * cos + robot.height * sin) / 2,
        y: (robot.width * sin + robot.height * cos) / 2,
    };
}

function clamp(value, min, max) {
    // A field smaller than the robot: the robot stays in the middle.
    return min > max ? (min + max) / 2 : Math.min(Math.max(value, min), max);
}

/**
 * Keeps the turned robot inside the walls.
 * @returns {{x: number, y: number}} the place to draw the robot at
 */
export function keepInField(x, y, angle, robot, field) {
    const half = halfExtents(angle, robot);
    const centreX = clamp(x + robot.width / 2, half.x, field.width - half.x);
    const centreY = clamp(y + robot.height / 2, half.y, field.height - half.y);
    return { x: centreX - robot.width / 2, y: centreY - robot.height / 2 };
}

/**
 * The distance from the middle of the robot's front to the wall it looks at.
 * @returns {number} the distance, 0 when the front touches the wall
 */
export function distanceToWall(x, y, angle, robot, field) {
    const radians = angle * Math.PI / 180;
    const directionX = Math.cos(radians);
    const directionY = Math.sin(radians);
    const frontX = x + robot.width / 2 + directionX * robot.width / 2;
    const frontY = y + robot.height / 2 + directionY * robot.width / 2;

    // How far along the direction until each of the two walls the robot can look at.
    const tiny = 1e-9;
    let distance = Infinity;
    if (directionX > tiny) {
        distance = Math.min(distance, (field.width - frontX) / directionX);
    } else if (directionX < -tiny) {
        distance = Math.min(distance, (0 - frontX) / directionX);
    }
    if (directionY > tiny) {
        distance = Math.min(distance, (field.height - frontY) / directionY);
    } else if (directionY < -tiny) {
        distance = Math.min(distance, (0 - frontY) / directionY);
    }
    return Number.isFinite(distance) ? Math.max(0, distance) : 0;
}
