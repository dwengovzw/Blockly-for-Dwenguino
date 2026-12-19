/**
 * The gripper's task as an automatic check of a project (REFACTORING_PLAN.md A15.16 and A17.8):
 * the program runs on a board of its own with the gripper the project built, on the arm above
 * the object the check names, in simulated time and as fast as the computer goes. Nobody is
 * there to press the gripper's button, so the check presses it as soon as the arm waits; the
 * program still has to read it and move the fingers. Without the DOM and without the picture.
 *
 * Loaded only when a project has such a check: the physics stays out of the IDE's first load.
 */
import { ProgramRunner, SCENARIO_STEP_MS } from "../../simulation/program_runner.ts";
import BoardState from "../../simulation/board_state.ts";
import SimulationSandbox from "../../simulation/simulation_sandbox.js";
import type { BoardKey } from "../../../../../../shared/types/boards";
import type { CheckResult, CheckSeen, GripperObject, ProjectCheck } from "../../../../../../shared/types/project_checks";
import GripperScene from "./gripper_scene.ts";
import type { TaskResult } from "./pick_place.ts";
import { BUTTON, sceneOptionsOf, taskFrom } from "./task_settings.ts";

/** The longest a run is followed (simulated seconds): the arm's task takes about 10. */
export const MOST_SECONDS = 40;

export interface GripperRun {
    /** Null when the arm was not done in time. */
    result: TaskResult | null;
    /** The program stopped with an error. */
    error: string | null;
}

/** Runs the program once with the project's gripper on this object. */
export function runTask(code: string, boardKey: BoardKey, settings: Record<string, unknown> | null | undefined, object: GripperObject): GripperRun {
    const task = { ...taskFrom(settings), object };
    const scene = new GripperScene(task.config, sceneOptionsOf(task));
    const board = new BoardState(boardKey);
    const servos = Math.max(1, board.definition.parts.servos.length);
    const step = () => {
        // As the scenario does it: finger 1 on the first servo connector, shared when there are fewer.
        scene.setServos(Array.from({ length: task.config.fingers }, (_, finger) => board.getServoAngle((finger % servos) + 1)));
        scene.press();
        scene.advance(SCENARIO_STEP_MS / 1000);
        board.setInput(BUTTON.pin, scene.buttonDown() ? BUTTON.pressed : BUTTON.released);
    };
    let runner: ProgramRunner;
    runner = new ProgramRunner({
        functions: {
            ...new SimulationSandbox(board).programFunctions(),
            gripperCloseAsked: () => scene.closeAsked(),
            gripperPressure: () => scene.pressure(),
            gripperDistance: () => scene.distance(),
        },
        constants: BoardState.pinConstants(),
        scenarioStep: () => {
            board.tick();
            step();
        },
        // The clock of the computing budget stands still: a frame is never cut short.
        now: () => 0,
    });
    board.setClock(() => runner.simTime);
    board.setInput(BUTTON.pin, BUTTON.released);
    let error: string | null = null;
    try {
        runner.load(code);
        while (runner.simTime < MOST_SECONDS * 1000 && !runner.ended && !scene.state().result) {
            runner.frame(100, "realtime");
        }
        error = runner.error ? runner.error.message : null;
    } catch (thrown) {
        error = thrown instanceof Error ? thrown.message : String(thrown);
    }
    // A program that ended leaves the servos where they are; the arm finishes its task.
    for (let time = runner.simTime; time < MOST_SECONDS * 1000 && !scene.state().result; time += SCENARIO_STEP_MS) {
        step();
    }
    return { result: scene.state().result ?? null, error };
}

function judge(check: ProjectCheck, run: GripperRun): CheckSeen | null {
    const result = run.result;
    const damage = result?.damage;
    if (result?.outcome === "placed" && (!check.whole || !damage || damage.state === "whole")) {
        return null;
    }
    if (run.error !== null) {
        return { kind: "error", message: run.error };
    }
    return {
        kind: "gripper",
        outcome: result ? result.outcome : "unfinished",
        // What became of a soft object; a cube stays what it is.
        ...(damage && check.object !== "cube" ? { damage: damage.state, ...(damage.state === "whole" ? {} : { millimetres: damage.millimetres }) } : {}),
    };
}

/**
 * Says of each gripper check whether it holds: one run per object that is named.
 * @param code - the JavaScript of the blocks; null for a project of code
 * @param settings - the gripper's settings in the project; a project without them has the gripper of a new one
 */
export function runGripperChecks(checks: ProjectCheck[], code: string | null, board: BoardKey, settings: Record<string, unknown> | null | undefined): CheckResult[] {
    const runs = new Map<GripperObject, GripperRun>();
    return checks.filter((check) => check.kind === "gripper").map((check) => {
        if (code === null) {
            return { id: check.id, passed: false, seen: { kind: "code" } };
        }
        const object = check.object!;
        if (!runs.has(object)) {
            runs.set(object, runTask(code, board, settings, object));
        }
        const seen = judge(check, runs.get(object)!);
        return { id: check.id, passed: seen === null, seen };
    });
}
