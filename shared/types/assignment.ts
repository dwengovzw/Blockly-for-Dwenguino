/**
 * An assignment as a pupil sees it (REFACTORING_PLAN.md A15.10), shared by the backend, the
 * dashboard and the IDE. Dates travel as ISO strings.
 */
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
}

/** Where a pupil stands with an assignment. */
export type HandInState = "open" | "overdue" | "handedIn" | "handedInLate";

export function handInState(assignment: Pick<AssignmentForPupil, "deadline" | "handedInAt" | "late">, now: Date = new Date()): HandInState {
    if (assignment.handedInAt) {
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
