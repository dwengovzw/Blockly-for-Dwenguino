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
}

const HandInSchema = new Schema<IHandIn>({
    uuid: { type: String, required: true, default: () => randomUUID() },
    assignment: { type: Schema.Types.ObjectId, ref: "AssignmentGroup", required: true },
    student: { type: Schema.Types.ObjectId, ref: "User", required: true },
    project: { type: Schema.Types.ObjectId, ref: "SavedState", required: true },
    handedInAt: { type: Date, required: true },
    late: { type: Boolean, required: true, default: false },
    content: { type: Schema.Types.Mixed, required: true },
})
HandInSchema.index({ assignment: 1, student: 1 }, { unique: true })
HandInSchema.index({ student: 1 })

const HandIn = model<IHandIn>("HandIn", HandInSchema)

export { type IHandIn, HandIn }
