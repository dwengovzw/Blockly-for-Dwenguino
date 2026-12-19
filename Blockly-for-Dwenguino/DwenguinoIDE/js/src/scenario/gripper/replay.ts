/**
 * The last run of the task, kept to look back at (REFACTORING_PLAN.md A17.7): what the scene was
 * like at moments a thirtieth of a second apart, up to the moment the run had its result.
 * Without the DOM.
 */
import type { SceneState } from "./gripper_scene.ts";

export const REPLAY = {
    /** The simulated time between two moments that are kept (seconds). */
    every: 1 / 30,
    /** The most moments that are kept: 40 seconds, four times the arm's motion. */
    most: 1200,
};

export interface Moment {
    /** Simulated seconds since the run started. */
    time: number;
    state: SceneState;
}

/** A copy that stays as it is: the scene gives some of its numbers as the physics holds them. */
function kept(state: SceneState): SceneState {
    const { object } = state;
    return {
        ...state,
        angles: [...state.angles],
        bends: state.bends.map((bend) => [...bend]),
        wrist: [...state.wrist],
        object: {
            ...object,
            centre: [...object.centre],
            rotation: [...object.rotation],
            // Single precision is enough for a picture, and half the memory.
            points: object.points ? new Float32Array(object.points) : null,
        },
        damage: { ...state.damage },
        result: state.result ? { ...state.result } : null,
    };
}

export class Recording {
    private readonly moments: Moment[] = [];
    private next = 0;
    private ended = false;

    /** Offers the scene as it is at this time of the run; it is kept when it is time for one, and the one with the result always. */
    add(time: number, state: SceneState): void {
        if (this.ended) {
            return;
        }
        const last = state.result !== null;
        if (!last && (time < this.next - 1e-9 || this.moments.length >= REPLAY.most - 1)) {
            return;
        }
        this.moments.push({ time, state: kept(state) });
        this.next = time + REPLAY.every;
        this.ended = last;
    }

    get length(): number {
        return this.moments.length;
    }

    /** The run has its result: nothing is added any more. */
    get complete(): boolean {
        return this.ended;
    }

    /** The moment with this number, or the nearest one there is; null when nothing is kept. */
    at(index: number): Moment | null {
        if (this.moments.length === 0) {
            return null;
        }
        return this.moments[Math.min(this.moments.length - 1, Math.max(0, Math.round(index) || 0))];
    }
}
