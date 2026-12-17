import { Schema, model, Types } from "mongoose"
import { randomUUID } from "crypto"
import type { VersionSize } from "../../shared/types/project_version.js"

/**
 * An earlier version of a project in an account (REFACTORING_PLAN.md A15.15): a copy of its
 * content at a moment. Kept by utils/project_versions.ts, which also limits how many there are.
 * A version belongs to the project's owner and goes with the project and with the account.
 */
interface IProjectVersion {
    uuid?: string,
    project: Types.ObjectId,
    /** The project's owner. */
    user: Types.ObjectId,
    /** When the project was saved with this content. */
    savedAt: Date,
    /** The copy: the fields of a saved program, see utils/project_copy.ts. */
    content: Record<string, unknown>,
    size: VersionSize,
    /** This version was handed in for an assignment. */
    handedIn: boolean,
}

const ProjectVersionSchema = new Schema<IProjectVersion>({
    uuid: { type: String, required: true, default: () => randomUUID() },
    project: { type: Schema.Types.ObjectId, ref: "SavedState", required: true },
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    savedAt: { type: Date, required: true },
    content: { type: Schema.Types.Mixed, required: true },
    size: { type: Schema.Types.Mixed, required: true },
    handedIn: { type: Boolean, required: true, default: false },
})
ProjectVersionSchema.index({ project: 1, savedAt: 1 })
ProjectVersionSchema.index({ uuid: 1 }, { unique: true })
ProjectVersionSchema.index({ user: 1 })

const ProjectVersion = model<IProjectVersion>("ProjectVersion", ProjectVersionSchema)

export { ProjectVersion }
export type { IProjectVersion }
