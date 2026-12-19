/**
 * Runs the automatic checks of a project (REFACTORING_PLAN.md A15.16): the program runs in the
 * simulator's interpreter on a board of its own, in simulated time and as fast as the computer
 * goes, while the pins, the LCD, the buzzer and the servos are watched. Nothing of the page is
 * touched: the simulator the user sees goes on as it was.
 *
 * Only the board is simulated, not a scenario: a check looks at what the program does with the
 * board's pins and parts. The one exception is the gripper's task (A17.8), which has a run of
 * its own with its physics (scenario/gripper/gripper_check.ts): `gripper` of the input, which
 * the caller loads only when a project has such a check. Without the DOM and without Blockly,
 * so that it is tested as it is.
 */
import { ProgramRunner, SCENARIO_STEP_MS } from "../simulation/program_runner.ts";
import BoardState from "../simulation/board_state.ts";
import SimulationSandbox from "../simulation/simulation_sandbox.js";
import ButtonMap from "../simulation/button_map.js";
import type { BoardKey } from "../../../../../shared/types/boards";
import { RUN_KINDS, type CheckButton, type CheckResult, type CheckSeen, type ProjectCheck } from "../../../../../shared/types/project_checks";

export interface CheckInput {
    /** The JavaScript of the blocks (simulation/program_code.ts); null for a project of code. */
    code: string | null;
    board: BoardKey;
    /** The types of the blocks in the program that are switched on. */
    blocks: string[];
    /** The types of the parts on the breadboard. */
    parts: string[];
    /** Runs the gripper checks (runGripperChecks, with the project's gripper settings). Without it they do not hold. */
    gripper?: (checks: ProjectCheck[], code: string | null, board: BoardKey) => CheckResult[];
}

/** A blink is measured over this many periods. */
const PERIODS_WATCHED = 4.5;
/** How far the measured time of a blink may be from the stated one. */
export const BLINK_TOLERANCE = 0.25;
/** How far a servo may be from the stated angle, in degrees. */
export const ANGLE_TOLERANCE = 5;
/** A run for checks without a time of their own (the LCD, the buzzer, a servo). */
const DEFAULT_RUN_MS = 5000;
const MIN_RUN_MS = 3000;
const MAX_RUN_MS = 90000;

/** What one run of the program showed. */
interface Watched {
    /** Per watched pin: whether it was on at the start, and the moments it changed, in ms. */
    pins: Map<string, { first: boolean | null; on: boolean; changes: { at: number; on: boolean }[] }>;
    /** Every text an LCD row held, and the rows at the end. */
    lcdTexts: Set<string>;
    lcdRows: string[];
    sounded: boolean;
    /** Per servo: the angles it was put at; empty when the program never used it. */
    servoAngles: Map<number, number[]>;
    error: string | null;
}

function runMs(checks: ProjectCheck[]): number {
    const needed = checks.map((check) =>
        check.kind === "blinks" ? (check.seconds ?? 1) * 1000 * PERIODS_WATCHED
            : check.kind === "on" || check.kind === "off" ? (check.seconds ?? 0) * 1000 + 4 * SCENARIO_STEP_MS
                : DEFAULT_RUN_MS);
    return Math.min(MAX_RUN_MS, Math.max(MIN_RUN_MS, ...needed));
}

/** Runs the program once, with a button held or not, and watches what the checks look at. */
function watchRun(code: string, boardKey: BoardKey, checks: ProjectCheck[], button: CheckButton | undefined): Watched {
    const board = new BoardState(boardKey);
    const watched: Watched = { pins: new Map(), lcdTexts: new Set(), lcdRows: [], sounded: false, servoAngles: new Map(), error: null };
    for (const check of checks) {
        if (check.pin) {
            watched.pins.set(check.pin, { first: null, on: false, changes: [] });
        }
        if (check.servo) {
            watched.servoAngles.set(check.servo, []);
        }
    }
    let runner: ProgramRunner;
    const look = () => {
        for (const [name, pin] of watched.pins) {
            const on = board.brightness(name) >= 0.5;
            if (pin.first === null) {
                pin.first = on;
            } else if (on !== pin.on) {
                pin.changes.push({ at: runner.simTime, on });
            }
            pin.on = on;
        }
        watched.lcdRows = Array.from({ length: board.lcdRows }, (_, row) => board.getLcdContent(row));
        watched.lcdRows.forEach((row) => watched.lcdTexts.add(row));
        watched.sounded = watched.sounded || board.getTonePlaying() > 0;
        for (const [servo, angles] of watched.servoAngles) {
            if (board.isUsedAs(board.definition.parts.servos[servo - 1], "servo")) {
                angles.push(board.getServoAngle(servo));
            }
        }
    };
    runner = new ProgramRunner({
        functions: new SimulationSandbox(board).programFunctions(),
        constants: BoardState.pinConstants(),
        scenarioStep: () => {
            board.tick();
            look();
        },
        // The clock of the computing budget stands still: a frame is never cut short.
        now: () => 0,
    });
    board.setClock(() => runner.simTime);
    try {
        runner.load(code);
        if (button) {
            board.setButtonState(ButtonMap.mapButtonPinNameToIndex(`SW_${button}`), 0);
        }
        const until = runMs(checks);
        while (runner.simTime < until && !runner.ended) {
            runner.frame(100, "realtime");
        }
        // What the program left when it ended or when the time was up.
        board.settle();
        look();
        watched.error = runner.error ? runner.error.message : null;
    } catch (error) {
        watched.error = error instanceof Error ? error.message : String(error);
    }
    return watched;
}

/** The middle one of the times between two moments the pin went on. */
function blinkSeconds(changes: { at: number; on: boolean }[]): number | null {
    const rises = changes.filter((change) => change.on).map((change) => change.at);
    const periods = rises.slice(1).map((at, index) => at - rises[index]).sort((a, b) => a - b);
    return periods.length >= 2 ? periods[Math.floor(periods.length / 2)] / 1000 : null;
}

function judge(check: ProjectCheck, watched: Watched): CheckSeen | null {
    const pin = check.pin ? watched.pins.get(check.pin) : undefined;
    switch (check.kind) {
        case "blinks": {
            const seconds = pin ? blinkSeconds(pin.changes) : null;
            if (seconds !== null && Math.abs(seconds - check.seconds!) <= check.seconds! * BLINK_TOLERANCE) {
                return null;
            }
            if (seconds !== null) {
                return { kind: "blinks", seconds: Math.round(seconds * 100) / 100 };
            }
            return !pin || pin.changes.length === 0 ? { kind: pin?.on ? "stayedOn" : "stayedOff" } : { kind: "changedOnce" };
        }
        case "on":
        case "off": {
            const at = check.seconds! * 1000;
            // The state at that moment: the start, with every change up to then.
            const on = (pin?.changes ?? []).filter((change) => change.at <= at + SCENARIO_STEP_MS).reduce((_state, change) => change.on, pin?.first === true);
            return on === (check.kind === "on") ? null : { kind: on ? "wasOn" : "wasOff" };
        }
        case "lcd": {
            const wanted = check.text!.trim().toLowerCase();
            const shown = [...watched.lcdTexts].some((row) => row.toLowerCase().includes(wanted));
            return shown ? null : { kind: "lcd", rows: watched.lcdRows.map((row) => row.trim()).filter((row) => row !== "") };
        }
        case "sound":
            return watched.sounded ? null : { kind: "silent" };
        case "servo": {
            const angles = watched.servoAngles.get(check.servo!) ?? [];
            if (angles.some((angle) => Math.abs(angle - check.angle!) <= ANGLE_TOLERANCE)) {
                return null;
            }
            return angles.length === 0 ? { kind: "servoUnused" } : { kind: "servoAt", angle: Math.round(angles[angles.length - 1]) };
        }
        default:
            return null;
    }
}

/**
 * Says of each check whether it holds. The program runs once for every button that a check
 * holds, and once with no button; a check that only looks at what the project holds needs no run.
 */
export function runChecks(checks: ProjectCheck[], input: CheckInput): CheckResult[] {
    const results = new Map<string, CheckResult>();
    const done = (check: ProjectCheck, seen: CheckSeen | null) => results.set(check.id, { id: check.id, passed: seen === null, seen });
    const running: ProjectCheck[] = [];
    for (const check of checks) {
        if (check.kind === "block") {
            done(check, input.blocks.includes(check.block!) ? null : { kind: "noBlock" });
        } else if (check.kind === "part") {
            done(check, input.parts.includes(check.part!) ? null : { kind: "noPart" });
        } else if (RUN_KINDS.includes(check.kind)) {
            running.push(check);
        }
    }
    const gripper = checks.filter((check) => check.kind === "gripper");
    if (gripper.length > 0) {
        const told = input.gripper ? input.gripper(gripper, input.code, input.board) : [];
        gripper.forEach((check) => results.set(check.id, told.find((result) => result.id === check.id) ?? { id: check.id, passed: false, seen: { kind: "gripper", outcome: "unfinished" } }));
    }
    for (const button of new Set(running.map((check) => check.button))) {
        const group = running.filter((check) => check.button === button);
        if (input.code === null) {
            group.forEach((check) => done(check, { kind: "code" }));
            continue;
        }
        const watched = watchRun(input.code, input.board, group, button);
        for (const check of group) {
            const seen = judge(check, watched);
            // A program that stopped with an error did not do what was asked, whatever it did before.
            done(check, watched.error !== null && seen !== null ? { kind: "error", message: watched.error } : seen);
        }
    }
    return checks.map((check) => results.get(check.id)!);
}
