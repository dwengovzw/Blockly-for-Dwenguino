/**
 * The words for where a pupil stands with an assignment (REFACTORING_PLAN.md A15.10), the same
 * in the pupil's list, the IDE's header and the hand-in dialog.
 */
import { msg, str } from "@lit/localize";
import { getLocale } from "../../localization/localization";
import { handInState, type AssignmentForPupil } from "../../../../../../shared/types/assignment";

type Dated = Pick<AssignmentForPupil, "deadline" | "handedInAt" | "late" | "feedback">;

/** A moment as the reader's language writes it: "12 May 2031, 10:00". */
export function moment(value: string | Date | null | undefined): string {
    const date = value ? new Date(value) : null;
    if (!date || Number.isNaN(date.getTime())) {
        return "";
    }
    return date.toLocaleString(getLocale(), { dateStyle: "medium", timeStyle: "short" });
}

/** "Hand in by …", or "" when there is no deadline. */
export function deadlineText(assignment: Dated): string {
    const when = moment(assignment.deadline);
    return when ? msg(str`Hand in by ${when}`) : "";
}

/** One short line: handed in and when, or what is still to do. */
export function stateText(assignment: Dated, now: Date = new Date()): string {
    const handed = moment(assignment.handedInAt);
    switch (handInState(assignment, now)) {
        case "handedIn":
            return msg(str`Handed in on ${handed}`);
        case "handedInLate":
            return msg(str`Handed in late, on ${handed}`);
        case "toImprove":
            return msg("To improve: your teacher asks you to hand in again");
        case "overdue":
            return msg(str`Not handed in. The deadline was ${moment(assignment.deadline)}; you can still hand in.`);
        default:
            return deadlineText(assignment) || msg("Not handed in yet");
    }
}
