/**
 * The gripper task as a project keeps it (REFACTORING_PLAN.md A17): which gripper is built, the
 * object, the three numbers in millimetres and what gives the arm's signal. From the settings of
 * a project, which can hold anything, to what the scene is made of. Read by the scenario and by
 * the automatic check (gripper_check.ts). Without the DOM.
 */
import { gripperFrom, type GripperConfig } from "./gripper_kit.ts";
import { NUMBER_LIMITS, type TaskNumbers } from "./pick_place.ts";
import { objectFrom, type ObjectName } from "./objects.ts";
import type { SceneOptions, Signal } from "./gripper_scene.ts";

/**
 * The button of the gripper: a push button between this pin and ground, read with a pull-up as
 * the other buttons, so a program reads 0 while it is pressed. The pin is a placeholder until the
 * kit's wiring for the competition is known; the text "gripper.button_pin" names it too.
 */
export const BUTTON = { pin: "D4", pressed: 0, released: 1 };

/** The three numbers as the user sets them, in millimetres; `down` only when the user chose it. */
export type Chosen = { offsetX: number; offsetY: number; down?: number };

export interface TaskSettings {
    config: GripperConfig;
    chosen: Chosen;
    signal: Signal;
    object: ObjectName;
}

/** A whole number within its limits, or nothing when it is no number. */
export const whole = (value: unknown, low: number, high: number): number | undefined =>
    typeof value === "number" && Number.isFinite(value) ? Math.round(Math.min(high, Math.max(low, value))) : undefined;
/** The limits of the three numbers, in millimetres. */
export const MOST_OFFSET = NUMBER_LIMITS.offset * 1000, DOWN_FROM = NUMBER_LIMITS.down[0] * 1000, DOWN_TO = NUMBER_LIMITS.down[1] * 1000;

/** The task in settings from anywhere: what is missing or wrong is as a new project has it. */
export function taskFrom(values: Record<string, unknown> | null | undefined): TaskSettings {
    const from = values ?? {};
    const down = whole(from.down, DOWN_FROM, DOWN_TO);
    return {
        config: gripperFrom(from.mechanism, from.fingers, from.fingertip),
        chosen: {
            offsetX: whole(from.offsetX, -MOST_OFFSET, MOST_OFFSET) ?? 0,
            offsetY: whole(from.offsetY, -MOST_OFFSET, MOST_OFFSET) ?? 0,
            ...(down === undefined ? {} : { down }),
        },
        signal: from.signal === "bluetooth" ? "bluetooth" : "button",
        object: objectFrom(from.object),
    };
}

/** The three numbers of the task, in metres. */
export function numbersOf(chosen: Chosen): Partial<TaskNumbers> {
    const { offsetX, offsetY, down } = chosen;
    return { offsetX: offsetX / 1000, offsetY: offsetY / 1000, ...(down === undefined ? {} : { down: down / 1000 }) };
}

/** What the scene of this task is made with. */
export function sceneOptionsOf(task: TaskSettings): SceneOptions {
    return { object: task.object, numbers: numbersOf(task.chosen), signal: task.signal };
}
