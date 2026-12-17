import type { Types } from "mongoose"
import { ProjectVersion } from "../models/project_version.model.js"
import { contentOfProject } from "./project_copy.js"
import { MAX_VERSIONS, VERSION_INTERVAL_MS, versionSize, versionToThin, type VersionInfo } from "../../shared/types/project_version.js"

/** A saved program as the database gives it (lean or toObject). */
type Project = Parameters<typeof contentOfProject>[0] & { _id: Types.ObjectId | unknown, user: unknown, savedAt: Date }

/**
 * The content as one text that is the same for the same content: the database gives the fields
 * in its own order, and leaves out what is empty.
 */
function canonical(value: unknown): string {
    const tidy = (item: unknown): unknown => {
        if (Array.isArray(item)) {
            return item.map(tidy)
        }
        if (item && typeof item === "object" && !(item instanceof Date)) {
            const out: Record<string, unknown> = {}
            for (const key of Object.keys(item).sort()) {
                const inner = tidy((item as Record<string, unknown>)[key])
                const empty = inner === undefined || inner === null || (typeof inner === "object" && !Array.isArray(inner) && !(inner instanceof Date) && Object.keys(inner as object).length === 0)
                if (!empty && key !== "_id") {
                    out[key] = inner
                }
            }
            return out
        }
        return item
    }
    return JSON.stringify(tidy(JSON.parse(JSON.stringify(value))))
}

/**
 * Keeps the project as it is now as a version (A15.15), when that is due: the last version is
 * older than the interval, or `always` (before going back to a version, at a hand-in). Content
 * that is already the last version is not kept twice. `handedIn` marks the version as handed in.
 */
export async function keepVersion(project: Project, options: { always?: boolean, handedIn?: boolean } = {}): Promise<void> {
    const latest = await ProjectVersion.findOne({project: project._id}).sort({savedAt: -1}).lean()
    if (!options.always && latest && new Date(project.savedAt).getTime() - new Date(latest.savedAt).getTime() < VERSION_INTERVAL_MS) {
        return
    }
    const { name: _name, ...content } = contentOfProject(project)
    if (latest && canonical(latest.content) === canonical(content)) {
        if (options.handedIn && !latest.handedIn) {
            await ProjectVersion.updateOne({_id: latest._id}, {handedIn: true})
        }
        return
    }
    await new ProjectVersion({
        project: project._id,
        user: project.user,
        savedAt: project.savedAt,
        content,
        size: versionSize(content),
        handedIn: options.handedIn === true,
    }).save()
    // Too many: thin out, one at a time (there is seldom more than one too many).
    for (let guard = 0; guard < 5; guard++) {
        const all = await ProjectVersion.find({project: project._id}, {savedAt: 1, handedIn: 1}).sort({savedAt: 1}).lean()
        const index = all.length > MAX_VERSIONS ? versionToThin(all) : null
        if (index === null) {
            break
        }
        await ProjectVersion.deleteOne({_id: all[index]._id})
    }
}

/** The versions of a project for a list, newest first; with `until`, only those up to that moment. */
export async function versionsOf(project: unknown, until?: Date): Promise<VersionInfo[]> {
    const filter: Record<string, unknown> = {project}
    if (until) {
        filter.savedAt = {$lte: until}
    }
    const versions = await ProjectVersion.find(filter, {uuid: 1, savedAt: 1, size: 1, handedIn: 1}).sort({savedAt: -1}).lean()
    return versions.map((version) => ({uuid: version.uuid as string, savedAt: version.savedAt, size: version.size, handedIn: version.handedIn === true}))
}
