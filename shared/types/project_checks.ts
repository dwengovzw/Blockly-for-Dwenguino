/**
 * Automatic checks of a project (REFACTORING_PLAN.md A15.16): what its maker expects of the
 * program, stated as a short list of ready-made sentences. They are kept with the project and
 * go along with every copy of it (an assignment, a share link). The simulator runs the program
 * and says per check whether it holds (DwenguinoIDE/js/src/checks/check_run.ts).
 *
 * A project comes from anywhere (a request, a file): validChecks keeps only what a check can be.
 */

/** The most checks a project has. */
export const MAX_CHECKS = 12;

/**
 * - blinks: the pin goes on and off, about every `seconds`
 * - on, off: the pin is on (off) `seconds` after the start
 * - lcd: the LCD shows `text` at some moment
 * - sound: the buzzer sounds at some moment
 * - servo: servo `servo` reaches `angle` degrees at some moment
 * - block: the program has a block of type `block`
 * - part: the breadboard holds a part of type `part`
 * - gripper: the gripper of the project puts `object` on the target of the pick and place task
 *   (A17), and with `whole` leaves it whole
 */
export const CHECK_KINDS = ["blinks", "on", "off", "lcd", "sound", "servo", "block", "part", "gripper"] as const;
export type CheckKind = (typeof CHECK_KINDS)[number];

/** The buttons of the board a check can hold while the program runs. */
export const CHECK_BUTTONS = ["N", "E", "S", "W", "C"] as const;
export type CheckButton = (typeof CHECK_BUTTONS)[number];

/** The objects a gripper check can name: the names of scenario/gripper/objects.ts (a test compares them). */
export const GRIPPER_OBJECTS = ["cube", "sponge", "strawberry", "cup"] as const;
export type GripperObject = (typeof GRIPPER_OBJECTS)[number];

/**
 * The kinds that watch the program run on the board; "block" and "part" look at what the project
 * holds, and "gripper" has a run of its own with the gripper's task.
 */
export const RUN_KINDS: readonly CheckKind[] = ["blinks", "on", "off", "lcd", "sound", "servo"];

export const CHECK_LIMITS = {
    /** A blink slower than this is not waited for, one faster is not seen. */
    period: { min: 0.1, max: 20 },
    after: { min: 0, max: 60 },
    angle: { min: 0, max: 180 },
    text: 32,
    label: 80,
} as const;

export interface ProjectCheck {
    id: string;
    kind: CheckKind;
    /** blinks, on, off: the name of a pin of the board ("LED13", "D9"). */
    pin?: string;
    /** blinks: the time of one on and off; on, off: the moment after the start. In seconds. */
    seconds?: number;
    /** lcd: the text the screen shows, in any row; capitals do not matter. */
    text?: string;
    servo?: 1 | 2;
    angle?: number;
    block?: string;
    part?: string;
    /** block, part: its name as its maker read it, for the sentence of the check. */
    label?: string;
    /** gripper: the object of the task, and whether it has to stay whole. */
    object?: GripperObject;
    whole?: boolean;
    /** Held from the start of the run; only for the kinds that watch the program run. */
    button?: CheckButton;
}

export interface ProjectChecks {
    items: ProjectCheck[];
    /** The checks came with a copy of someone's project: they are run here, not changed. */
    given?: boolean;
}

/** What the simulator saw where a check did not hold. */
export type CheckSeen =
    | { kind: "stayedOn" } | { kind: "stayedOff" } | { kind: "changedOnce" }
    | { kind: "blinks"; seconds: number }
    | { kind: "wasOn" } | { kind: "wasOff" }
    | { kind: "lcd"; rows: string[] }
    | { kind: "silent" }
    | { kind: "servoAt"; angle: number } | { kind: "servoUnused" }
    | { kind: "noBlock" } | { kind: "noPart" }
    /**
     * What the gripper's task came to: an outcome of scenario/gripper/pick_place.ts ("missed",
     * "dropped", …), or "unfinished" when the arm was not done in time; for a soft object what
     * became of it, with how far its shape stays off in millimetres.
     */
    | { kind: "gripper"; outcome: string; damage?: "whole" | "dented" | "broken"; millimetres?: number }
    /** The program stopped with an error. */
    | { kind: "error"; message: string }
    /** A project of code: the simulator does not run it. */
    | { kind: "code" };

export interface CheckResult {
    id: string;
    passed: boolean;
    /** Null when the check holds. */
    seen: CheckSeen | null;
}

const ID = /^[a-z0-9]{1,12}$/;
const NAME = /^[A-Za-z][A-Za-z0-9_]{0,49}$/;

const between = (value: unknown, range: { min: number; max: number }): value is number =>
    typeof value === "number" && Number.isFinite(value) && value >= range.min && value <= range.max;

function validCheck(value: unknown): ProjectCheck | null {
    if (typeof value !== "object" || value === null) {
        return null;
    }
    const raw = value as Record<string, unknown>;
    const kind = raw.kind as CheckKind;
    if (typeof raw.id !== "string" || !ID.test(raw.id) || !CHECK_KINDS.includes(kind)) {
        return null;
    }
    const check: ProjectCheck = { id: raw.id, kind };
    switch (kind) {
        case "blinks":
        case "on":
        case "off":
            if (typeof raw.pin !== "string" || !NAME.test(raw.pin) || !between(raw.seconds, kind === "blinks" ? CHECK_LIMITS.period : CHECK_LIMITS.after)) {
                return null;
            }
            check.pin = raw.pin;
            check.seconds = raw.seconds;
            break;
        case "lcd":
            if (typeof raw.text !== "string" || raw.text.trim() === "" || raw.text.length > CHECK_LIMITS.text) {
                return null;
            }
            check.text = raw.text;
            break;
        case "servo":
            if ((raw.servo !== 1 && raw.servo !== 2) || !between(raw.angle, CHECK_LIMITS.angle)) {
                return null;
            }
            check.servo = raw.servo;
            check.angle = raw.angle;
            break;
        case "block":
        case "part": {
            const name = raw[kind];
            if (typeof name !== "string" || !NAME.test(name)) {
                return null;
            }
            check[kind] = name;
            if (raw.label !== undefined) {
                if (typeof raw.label !== "string" || raw.label.length > CHECK_LIMITS.label) {
                    return null;
                }
                check.label = raw.label;
            }
            break;
        }
        case "gripper":
            if (!GRIPPER_OBJECTS.includes(raw.object as GripperObject) || (raw.whole !== undefined && typeof raw.whole !== "boolean")) {
                return null;
            }
            check.object = raw.object as GripperObject;
            if (raw.whole === true) {
                check.whole = true;
            }
            break;
        default:
            break;
    }
    if (raw.button !== undefined && raw.button !== null && raw.button !== "") {
        if (!RUN_KINDS.includes(kind) || !CHECK_BUTTONS.includes(raw.button as CheckButton)) {
            return null;
        }
        check.button = raw.button as CheckButton;
    }
    return check;
}

/**
 * The checks in a value from anywhere: null when there are none, or when the value is not a list
 * of checks (one wrong check makes the whole list wrong: a check is never silently dropped).
 */
export function validChecks(value: unknown): ProjectChecks | null {
    if (typeof value !== "object" || value === null) {
        return null;
    }
    const raw = value as Record<string, unknown>;
    if (!Array.isArray(raw.items) || raw.items.length === 0 || raw.items.length > MAX_CHECKS) {
        return null;
    }
    const items = raw.items.map(validCheck);
    if (items.some((item) => item === null) || new Set(items.map((item) => item!.id)).size !== items.length) {
        return null;
    }
    return { items: items as ProjectCheck[], ...(raw.given === true ? { given: true } : {}) };
}

/** For a request: null (no checks) or a valid list. */
export function isProjectChecks(value: unknown): boolean {
    return value === null || validChecks(value) !== null;
}
