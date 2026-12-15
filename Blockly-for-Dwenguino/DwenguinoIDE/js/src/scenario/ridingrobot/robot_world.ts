/**
 * The world of the riding robot (REFACTORING_PLAN.md A12.6): a field and a robot in centimetres,
 * moved by the time that passed. It knows nothing of the screen, so a program drives the same
 * path whatever the size of the simulator.
 *
 * A place is the middle of the robot. The field goes from (0, 0), its top left corner, to
 * (FIELD.width, FIELD.height); y grows downwards, as on a screen. A heading of 0 degrees looks
 * to the right and 90 degrees looks down, so a growing heading turns the robot to its right.
 */

/** The field, in cm: a table top. */
export const FIELD = { width: 150, height: 100 } as const;

/** The robot, in cm and cm/s. Its shape is that of its picture (img/board/robot.png). */
export const ROBOT = {
    /** From its back to its front. */
    length: 15,
    /** Over the two wheels. */
    width: 19,
    /** Between the middles of the two wheels. */
    wheelDistance: 15,
    /** In a straight line with both motors at the highest value. */
    topSpeed: 50,
} as const;

/** The highest value of a motor. */
export const MOTOR_MAX = 255;

export interface Pose {
    /** The middle of the robot, in cm. */
    x: number;
    y: number;
    /** In degrees, from 0 up to 360. */
    heading: number;
}

/** What the two motors of the board are set to (-255 to 255). */
export interface Motors {
    /** Motor 1 drives the right wheel. */
    motor1: number;
    /** Motor 2 drives the left wheel. */
    motor2: number;
}

/** Where the robot stands when the scenario opens and after Stop. */
export const START: Readonly<Pose> = { x: 30, y: 30, heading: 0 };

const toRadians = (degrees: number): number => degrees * Math.PI / 180;

function normalise(heading: number): number {
    return ((heading % 360) + 360) % 360;
}

/** The speed of a wheel over the ground, in cm/s. */
function wheelSpeed(motor: number): number {
    const value = Math.max(-MOTOR_MAX, Math.min(MOTOR_MAX, Number(motor) || 0));
    return value / MOTOR_MAX * ROBOT.topSpeed;
}

/**
 * Where the robot is after dtMs with these motor values, with nothing in its way. It drives the
 * arc of a robot on two wheels, so the result does not depend on how the time is cut in steps.
 */
export function drive(pose: Pose, motors: Motors, dtMs: number): Pose {
    const seconds = dtMs / 1000;
    const right = wheelSpeed(motors.motor1);
    const left = wheelSpeed(motors.motor2);
    const speed = (left + right) / 2;                   // cm/s, forwards
    const turn = (left - right) / ROBOT.wheelDistance;  // radians/s, to the robot's right
    const from = toRadians(pose.heading);
    const to = from + turn * seconds;
    if (Math.abs(turn) < 1e-9) {
        return {
            x: pose.x + speed * seconds * Math.cos(from),
            y: pose.y + speed * seconds * Math.sin(from),
            heading: normalise(pose.heading),
        };
    }
    const radius = speed / turn;
    return {
        x: pose.x + radius * (Math.sin(to) - Math.sin(from)),
        y: pose.y - radius * (Math.cos(to) - Math.cos(from)),
        heading: normalise(to * 180 / Math.PI),
    };
}

/** The open field: a robot that leaves on one side comes back in on the other. */
export function wrapAround(pose: Pose): Pose {
    const wrap = (value: number, size: number): number => ((value % size) + size) % size;
    return { x: wrap(pose.x, FIELD.width), y: wrap(pose.y, FIELD.height), heading: pose.heading };
}

/** Half the width and half the height of the room the turned robot takes. */
function halfExtents(heading: number): { x: number; y: number } {
    const cos = Math.abs(Math.cos(toRadians(heading)));
    const sin = Math.abs(Math.sin(toRadians(heading)));
    return {
        x: (ROBOT.length * cos + ROBOT.width * sin) / 2,
        y: (ROBOT.length * sin + ROBOT.width * cos) / 2,
    };
}

/** The field with walls: the walls stop the robot. */
export function keepInside(pose: Pose): Pose {
    const half = halfExtents(pose.heading);
    const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max);
    return {
        x: clamp(pose.x, half.x, FIELD.width - half.x),
        y: clamp(pose.y, half.y, FIELD.height - half.y),
        heading: pose.heading,
    };
}

/**
 * What the sonar on the middle of the robot's front measures in the field with walls: the
 * distance in cm to the wall it looks at, 0 when the front touches it.
 */
export function distanceToWall(pose: Pose): number {
    const directionX = Math.cos(toRadians(pose.heading));
    const directionY = Math.sin(toRadians(pose.heading));
    const frontX = pose.x + directionX * ROBOT.length / 2;
    const frontY = pose.y + directionY * ROBOT.length / 2;

    // How far along the heading until each of the two walls the robot can look at.
    const tiny = 1e-9;
    let distance = Infinity;
    if (directionX > tiny) {
        distance = Math.min(distance, (FIELD.width - frontX) / directionX);
    } else if (directionX < -tiny) {
        distance = Math.min(distance, (0 - frontX) / directionX);
    }
    if (directionY > tiny) {
        distance = Math.min(distance, (FIELD.height - frontY) / directionY);
    } else if (directionY < -tiny) {
        distance = Math.min(distance, (0 - frontY) / directionY);
    }
    return Number.isFinite(distance) ? Math.max(0, distance) : 0;
}

/** One step of the world: the robot drives for dtMs, and the edge of the field does its work. */
export function step(pose: Pose, motors: Motors, dtMs: number, walls: boolean): Pose {
    const next = drive(pose, motors, dtMs);
    return walls ? keepInside(next) : wrapAround(next);
}
