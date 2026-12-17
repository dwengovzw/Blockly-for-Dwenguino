/**
 * An assignment as a pupil sees it (REFACTORING_PLAN.md A15.10), shared by the backend, the
 * dashboard and the IDE. Dates travel as ISO strings.
 */
import type { ProjectCheck } from "./project_checks.js";

/**
 * The teacher's note on what a pupil handed in (A15.12), as the pupil and the teacher see it.
 * The dates are for telling what is new: the pupil has not read it, or handed in again since.
 */
export interface FeedbackShown {
    text: string;
    /** The teacher asks to improve the project and hand in again. */
    improve: boolean;
    givenAt: string | Date;
    /** The pupil opened it. */
    read: boolean;
    /** It is about what is handed in now; false: the pupil handed in again since. */
    current: boolean;
}

/** The limits of a feedback note. */
export const FEEDBACK_MAX_LENGTH = 5000;

export interface AssignmentForPupil {
    uuid: string;
    name: string;
    /** The teacher's instructions: plain text. */
    description: string;
    /** Until when the pupils hand in; null: no deadline. */
    deadline: string | Date | null;
    /** When the pupil last handed in; null: not yet. */
    handedInAt: string | Date | null;
    /** Whether that was after the deadline. */
    late: boolean;
    /** The teacher's note on what was handed in; none yet: null or missing. */
    feedback?: FeedbackShown | null;
}

/** A pupil in the teacher's overview of an assignment (A15.11). */
export interface PupilInOverview {
    uuid: string;
    firstname: string;
    lastname: string;
    /** When the pupil's project was last saved; null: not started. */
    savedAt: string | Date | null;
    handedInAt: string | Date | null;
    late: boolean;
    /** The uuid of what was handed in, to open it; null: nothing yet. */
    handIn: string | null;
    /** The pupil saved the project after handing in: the teacher has an older version. */
    changedSince: boolean;
    /** The pupil handed in and is no longer in the class. */
    left: boolean;
    /** The teacher's note, without its text: that is with the work. */
    feedback: Omit<FeedbackShown, "text"> | null;
    /**
     * The breadboard of what was handed in (A15.13), for the report of its circuit: the board it
     * is on and the breadboard's document. null: nothing handed in, or no breadboard in it.
     */
    circuit: { board: string; version: number; data: unknown } | null;
}

export interface AssignmentOverview {
    uuid: string;
    name: string;
    deadline: string | Date | null;
    /** The automatic checks of the assignment's starter project (A15.16); empty without any. */
    checks: ProjectCheck[];
    pupils: PupilInOverview[];
}

/** All that was handed in for an assignment (A15.14): each copy with the id the overview names it by. */
export interface HandedInWork {
    handIns: { uuid: string; content: Record<string, unknown> }[];
}

/** The state of a pupil in the overview. */
export type PupilState = "notStarted" | "started" | "handedIn" | "handedInLate";

export function pupilState(pupil: Pick<PupilInOverview, "savedAt" | "handedInAt" | "late">): PupilState {
    if (pupil.handedInAt) {
        return pupil.late ? "handedInLate" : "handedIn";
    }
    return pupil.savedAt ? "started" : "notStarted";
}

/** What the IDE shows of a handed-in copy that a teacher opens. */
export interface HandInShown {
    /** The uuid of the handed-in copy. */
    uuid: string;
    feedback: FeedbackShown | null;
    student: string;
    assignment: string;
    handedInAt: string | Date;
    late: boolean;
}

/** Where a pupil stands with an assignment. */
export type HandInState = "open" | "overdue" | "handedIn" | "handedInLate" | "toImprove";

export function handInState(assignment: Pick<AssignmentForPupil, "deadline" | "handedInAt" | "late" | "feedback">, now: Date = new Date()): HandInState {
    if (assignment.handedInAt) {
        // Until the pupil hands in again, the teacher's request stands.
        if (assignment.feedback?.improve && assignment.feedback.current) {
            return "toImprove";
        }
        return assignment.late ? "handedInLate" : "handedIn";
    }
    const deadline = assignment.deadline ? new Date(assignment.deadline).getTime() : NaN;
    return Number.isFinite(deadline) && now.getTime() > deadline ? "overdue" : "open";
}

/**
 * A deadline as the field of a form holds it (the value of <input type="datetime-local">, local
 * time) and back as the ISO string the server takes; "" and null: no deadline.
 */
export function deadlineToField(deadline: string | Date | null | undefined): string {
    const date = deadline ? new Date(deadline) : null;
    if (!date || Number.isNaN(date.getTime())) {
        return "";
    }
    const two = (n: number) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}T${two(date.getHours())}:${two(date.getMinutes())}`;
}

export function deadlineFromField(value: string): string | null {
    const date = value ? new Date(value) : null;
    return date && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
}
