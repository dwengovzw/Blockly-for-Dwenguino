/**
 * The arm's side of the pick-and-place task (REFACTORING_PLAN.md A17.4): the fixed motion of the
 * wrist that carries the gripper, and what a run came to (A17.5: or the arm sends "close" and
 * "open" itself and does not wait). Without the DOM and without the physics:
 * gripper_scene.ts joins it to both.
 *
 * The motion: the wrist starts above the object, goes straight down and waits for the button of
 * the gripper to be pressed; it gives the gripper time to grasp, goes up, across to above the
 * target, down, waits for the button again, gives the gripper time to let go, and goes up. The
 * pupil chooses three numbers: where the wrist starts, sideways and forwards of the point above
 * the object, and how far it goes down.
 */
import type { ObjectDamage } from "./objects.ts";
import type { Vec3 } from "./physics/physics_world.ts";

/**
 * The arm and the table of the competition: placeholders until the Fairino FR3 and the table have
 * been tried in practice. Metres, seconds.
 */
export const ARM = {
    /** How high the gripper's plate is above the table at the start, and while it goes across. */
    startHeight: 0.25,
    /** The speed down and up, and across; and how fast the arm gets up to speed and stops. */
    downSpeed: 0.08,
    acrossSpeed: 0.12,
    acceleration: 0.4,
    /** Where the object has to go: from the point it starts at, along the table (x, z). */
    target: [0.15, 0] as [number, number],
    /** Within this distance of the target an object counts as placed. */
    targetRadius: 0.02,
    /** How long the arm stands still at the start. */
    pause: 0.5,
    /** How long it gives the gripper to grasp and to let go, after the button was pressed. */
    graspTime: 1.5,
    releaseTime: 1,
    /** How long a press of the button lasts for the program. */
    press: 0.3,
    /** The arm stops when something pushes the gripper up with more than this force (newton), as a robot arm that works among people does. */
    stopForce: 30,
};

/** The three numbers a pupil chooses (metres). */
export interface TaskNumbers {
    /** Where the wrist starts, from the point above the object: sideways (x) and forwards (z). */
    offsetX: number;
    offsetY: number;
    /** How far the wrist goes down. */
    down: number;
}

/** What the numbers may be. */
export const NUMBER_LIMITS = { offset: 0.04, down: [0, 0.2] as [number, number] };

const clamp = (value: unknown, low: number, high: number, otherwise: number) =>
    typeof value === "number" && Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : otherwise;

/** The numbers from values that come from a project file or a field: within their limits; what is no number becomes the default. */
export function numbersFrom(offsetX: unknown, offsetY: unknown, down: unknown, defaultDown: number): TaskNumbers {
    return {
        offsetX: clamp(offsetX, -NUMBER_LIMITS.offset, NUMBER_LIMITS.offset, 0),
        offsetY: clamp(offsetY, -NUMBER_LIMITS.offset, NUMBER_LIMITS.offset, 0),
        down: clamp(down, NUMBER_LIMITS.down[0], NUMBER_LIMITS.down[1], defaultDown),
    };
}

export type Phase = "start" | "down" | "waitGrasp" | "grasp" | "up" | "across" | "downToPlace" | "waitRelease" | "release" | "upToEnd" | "done" | "stopped";

/** After each phase: the next one. */
const NEXT: Record<Phase, Phase> = {
    start: "down", down: "waitGrasp", waitGrasp: "grasp", grasp: "up", up: "across", across: "downToPlace",
    downToPlace: "waitRelease", waitRelease: "release", release: "upToEnd", upToEnd: "done", done: "done", stopped: "stopped",
};

/** The wrist on its way through the task. */
export class ArmMotion {
    readonly numbers: TaskNumbers;
    phase: Phase = "start";
    /** Where the middle of the gripper's plate is. */
    readonly position: [number, number, number];
    private speed = 0;
    /** How long the present phase has lasted. */
    private time = 0;

    /** Whether it waits for the button; an arm that sends "close" and "open" itself goes on at once. */
    private readonly waits: boolean;

    constructor(numbers: TaskNumbers, waits = true) {
        this.numbers = numbers;
        this.waits = waits;
        this.position = [numbers.offsetX, ARM.startHeight, numbers.offsetY];
    }

    /** What the arm waits for: a press of the button, to grasp or to let go. */
    waiting(): "grasp" | "release" | null {
        return !this.waits ? null : this.phase === "waitGrasp" ? "grasp" : this.phase === "waitRelease" ? "release" : null;
    }

    /** Between its "close" and its "open": the arm wants the gripper closed. */
    wantsClosed(): boolean {
        return this.phase === "grasp" || this.phase === "up" || this.phase === "across" || this.phase === "downToPlace" || this.phase === "waitRelease";
    }

    /** The arm stops where it is, for good (it hit something). */
    stop(): void {
        if (this.phase === "done") {
            return;
        }
        this.phase = "stopped";
        this.speed = 0;
    }

    /**
     * One step of the motion: how fast the wrist moves in it (metres per second). `pressed`: the
     * button was pressed since the last step.
     */
    step(dt: number, pressed: boolean): Vec3 {
        this.time += dt;
        const { offsetX, offsetY, down } = this.numbers;
        const low = ARM.startHeight - down;
        switch (this.phase) {
            case "start": return this.wait(ARM.pause);
            case "down": return this.go([offsetX, low, offsetY], ARM.downSpeed, dt);
            case "waitGrasp": case "waitRelease":
                if (pressed || !this.waits) {
                    this.next();
                }
                return [0, 0, 0];
            case "grasp": return this.wait(ARM.graspTime);
            case "up": return this.go([offsetX, ARM.startHeight, offsetY], ARM.downSpeed, dt);
            case "across": return this.go([offsetX + ARM.target[0], ARM.startHeight, offsetY + ARM.target[1]], ARM.acrossSpeed, dt);
            case "downToPlace": return this.go([offsetX + ARM.target[0], low, offsetY + ARM.target[1]], ARM.downSpeed, dt);
            case "release": return this.wait(ARM.releaseTime);
            case "upToEnd": return this.go([offsetX + ARM.target[0], ARM.startHeight, offsetY + ARM.target[1]], ARM.downSpeed, dt);
            default: return [0, 0, 0];
        }
    }

    private next(): void {
        this.phase = NEXT[this.phase];
        this.time = 0;
        this.speed = 0;
    }

    private wait(seconds: number): Vec3 {
        if (this.time >= seconds) {
            this.next();
        }
        return [0, 0, 0];
    }

    /** Towards a point in a straight line: up to speed, and slower in time to stop on it. */
    private go(to: number[], most: number, dt: number): Vec3 {
        const dx = to[0] - this.position[0], dy = to[1] - this.position[1], dz = to[2] - this.position[2];
        const left = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (left < 1e-9) {
            this.next();
            return [0, 0, 0];
        }
        let speed = Math.min(most, this.speed + ARM.acceleration * dt, Math.sqrt(2 * ARM.acceleration * left));
        // The last bit in one step, so that it stands on the point exactly.
        if (speed * dt >= left || left < 1e-5) {
            speed = left / dt;
        }
        this.speed = speed;
        const velocity: [number, number, number] = [(dx / left) * speed, (dy / left) * speed, (dz / left) * speed];
        for (let axis = 0; axis < 3; axis++) {
            this.position[axis] += velocity[axis] * dt;
        }
        return velocity;
    }
}

export type Outcome =
    /** The object lies on the target. */
    | "placed"
    /** It was put down, but not on the target. */
    | "beside"
    /** It fell out of the gripper on the way. */
    | "dropped"
    /** The gripper did not take it along. */
    | "missed"
    /** The gripper still holds it at the end. */
    | "notReleased"
    /** The gripper hit the table and the arm stopped. */
    | "hitTable"
    /** The gripper came down on the object and the arm stopped. */
    | "hitObject";

export interface TaskResult {
    outcome: Outcome;
    /** What the run did to the object for good (the scene fills it in). */
    damage?: ObjectDamage;
    /** How far the object's middle is from the middle of the target, along the table (metres). */
    distance: number;
}

/** What is seen of the object during a run, from which the result follows. */
export class TaskWatch {
    private everHeld = false;
    private dropped = false;

    /** After each step: is the object off the table, and where the arm is in its task. */
    see(offTable: boolean, phase: Phase): void {
        const carrying = phase === "up" || phase === "across";
        if (offTable && (carrying || phase === "downToPlace")) {
            this.everHeld = true;
        }
        // Back on the table while the arm still carries: it fell.
        if (this.everHeld && !offTable && carrying) {
            this.dropped = true;
        }
    }

    /** The result, once the arm is done (or was stopped by what it `hit`). `at`: the object's middle along the table, from where it started. */
    result(phase: Phase, offTable: boolean, at: [number, number], hit: "table" | "object" | null = null): TaskResult | null {
        if (phase !== "done" && phase !== "stopped") {
            return null;
        }
        const dx = at[0] - ARM.target[0], dz = at[1] - ARM.target[1];
        const distance = Math.sqrt(dx * dx + dz * dz);
        let outcome: Outcome;
        if (this.dropped) {
            // Also when the arm then came down on the object it had dropped.
            outcome = "dropped";
        } else if (phase === "stopped") {
            outcome = hit === "object" ? "hitObject" : "hitTable";
        } else if (!this.everHeld) {
            outcome = "missed";
        } else if (offTable) {
            outcome = "notReleased";
        } else {
            outcome = distance <= ARM.targetRadius ? "placed" : "beside";
        }
        return { outcome, distance };
    }
}
