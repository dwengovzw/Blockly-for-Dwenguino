/**
 * The automatic checks of a project in words (REFACTORING_PLAN.md A15.16): the sentence of a
 * check, and what the simulator saw where it did not hold. Read by the editor's dialog and by
 * the teacher's overview.
 */
import { msg, str } from "@lit/localize";
import { IDE_MESSAGES } from "../../localization/ide_messages";
import type { CheckButton, CheckSeen, GripperObject, ProjectCheck } from "../../../../../../shared/types/project_checks";

/** A number as it is read: at most two decimals, none when it is whole. */
function number(value: number): string {
    return String(Math.round(value * 100) / 100);
}

/** A pin's name as it is read: "LED 13" for LED13, the name itself for another pin. */
export function pinLabel(pin: string): string {
    return pin.replace(/^LED(\d+)$/, "LED $1");
}

export function buttonLabel(button: CheckButton): string {
    switch (button) {
        case "N": return msg("north");
        case "E": return msg("east");
        case "S": return msg("south");
        case "W": return msg("west");
        default: return msg("centre");
    }
}

/** An object of the gripper's task as it stands in a sentence. */
export function gripperObjectLabel(object: GripperObject): string {
    switch (object) {
        case "sponge": return msg("the sponge");
        case "strawberry": return msg("the strawberry");
        case "cup": return msg("the paper cup");
        default: return msg("the wooden cube");
    }
}

/** What a check asks, as one sentence. */
export function checkSentence(check: ProjectCheck): string {
    const pin = pinLabel(check.pin ?? "");
    const sentence = (() => {
        switch (check.kind) {
            case "blinks": return msg(str`${pin} blinks about every ${number(check.seconds ?? 0)} s`);
            case "on": return msg(str`${pin} is on after ${number(check.seconds ?? 0)} s`);
            case "off": return msg(str`${pin} is off after ${number(check.seconds ?? 0)} s`);
            case "lcd": return msg(str`The LCD shows “${check.text ?? ""}”`);
            case "sound": return msg("The buzzer sounds");
            case "servo": return msg(str`Servo ${check.servo ?? 1} goes to ${number(check.angle ?? 0)}°`);
            case "block": return msg(str`The program uses the block “${check.label || check.block || ""}”`);
            case "gripper": return check.whole
                ? msg(str`The gripper puts ${gripperObjectLabel(check.object ?? "cube")} on the target and leaves it whole`)
                : msg(str`The gripper puts ${gripperObjectLabel(check.object ?? "cube")} on the target`);
            default: return msg(str`The breadboard holds: ${check.label || check.part || ""}`);
        }
    })();
    return check.button ? msg(str`${sentence}, while the ${buttonLabel(check.button)} button is held`) : sentence;
}

/** What was seen where a check did not hold. */
export function seenSentence(seen: CheckSeen): string {
    switch (seen.kind) {
        case "stayedOn": return msg("It stayed on.");
        case "stayedOff": return msg("It stayed off.");
        case "changedOnce": return msg("It changed, but did not keep blinking.");
        case "blinks": return msg(str`It blinks about every ${number(seen.seconds)} s.`);
        case "wasOn": return msg("It was on at that moment.");
        case "wasOff": return msg("It was off at that moment.");
        case "lcd": return seen.rows.length > 0 ? msg(str`The LCD shows “${seen.rows.join(" / ")}”.`) : msg("The LCD stayed empty.");
        case "silent": return msg("The buzzer stayed silent.");
        case "servoAt": return msg(str`The servo went to ${number(seen.angle)}°.`);
        case "servoUnused": return msg("The program did not move that servo.");
        case "noBlock": return msg("That block is not in the program.");
        case "noPart": return msg("That part is not on the breadboard.");
        case "gripper": {
            // The sentences of the gripper's own result line.
            const text = (id: string) => IDE_MESSAGES[id]?.() ?? "";
            const outcome = seen.outcome === "unfinished" ? msg("The arm was not done with its task in time.") : text(`gripper.result_${seen.outcome}`);
            const damage = seen.damage ? ` ${text(`gripper.damage_${seen.damage}`)}${seen.millimetres === undefined ? "" : ` (${number(seen.millimetres)} mm)`}.` : "";
            return outcome + damage;
        }
        case "error": return msg(str`The program stopped with an error: ${seen.message}`);
        default: return msg("A project of code cannot be run in the simulator, so this is not checked.");
    }
}
