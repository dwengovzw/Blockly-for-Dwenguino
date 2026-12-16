import { Schema, model, Types } from "mongoose"
import { randomUUID } from "crypto"

/**
 * What a pupil handed in for an assignment (REFACTORING_PLAN.md A15.10): a fixed copy of the
 * pupil's project at that moment. One per pupil and assignment; handing in again replaces it.
 */
interface IHandIn {
    uuid?: string,
    assignment: Types.ObjectId,
    student: Types.ObjectId,
    /** The pupil's project the copy was made of. */
    project: Types.ObjectId,
    handedInAt: Date,
    /** Whether the assignment's deadline had passed. */
    late: boolean,
    /** The copy: the fields of a saved program, see utils/project_copy.ts. */
    content: Record<string, unknown>,
    /** The teacher's note on it (A15.12); none until the teacher writes one. */
    feedback?: IFeedback | null,
}

interface IFeedback {
    text: string,
    /** The teacher asks to improve and hand in again. */
    improve: boolean,
    givenAt: Date,
    /** The handedInAt of the copy the note was written on: a later hand-in makes it an older note. */
    onHandInAt: Date,
    /** When the pupil opened it; null: not yet. */
    readAt?: Date | null,
}

/** The note as it is shown, to the pupil and to the teacher. */
function feedbackShown(handIn: Pick<IHandIn, "handedInAt" | "feedback"> | null | undefined) {
    const feedback = handIn?.feedback
    if (!handIn || !feedback) {
        return null
    }
    return {
        text: feedback.text,
        improve: feedback.improve === true,
        givenAt: feedback.givenAt,
        read: !!feedback.readAt,
        current: new Date(feedback.onHandInAt).getTime() === new Date(handIn.handedInAt).getTime(),
    }
}

const HandInSchema = new Schema<IHandIn>({
    uuid: { type: String, required: true, default: () => randomUUID() },
    assignment: { type: Schema.Types.ObjectId, ref: "AssignmentGroup", required: true },
    student: { type: Schema.Types.ObjectId, ref: "User", required: true },
    project: { type: Schema.Types.ObjectId, ref: "SavedState", required: true },
    handedInAt: { type: Date, required: true },
    late: { type: Boolean, required: true, default: false },
    content: { type: Schema.Types.Mixed, required: true },
    feedback: {
        type: new Schema<IFeedback>({
            text: { type: String, default: "" },
            improve: { type: Boolean, default: false },
            givenAt: { type: Date, required: true },
            onHandInAt: { type: Date, required: true },
            readAt: Date,
        }, { _id: false }),
        default: undefined,
    },
})
HandInSchema.index({ assignment: 1, student: 1 }, { unique: true })
HandInSchema.index({ student: 1 })

const HandIn = model<IHandIn>("HandIn", HandInSchema)

export { type IHandIn, type IFeedback, HandIn, feedbackShown }
