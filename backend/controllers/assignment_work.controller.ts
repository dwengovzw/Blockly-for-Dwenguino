import type { Request, Response } from "express"
import { Types } from "mongoose"
import { AssignmentGroup } from "../models/assignment_group.model.js"
import { ClassGroup } from "../models/class_group.model.js"
import { HandIn, feedbackShown, type IHandIn } from "../models/hand_in.model.js"
import { ISavedStateDoc, SavedState } from "../models/saved_state.model.js"
import { notFound, badRequest } from "../middleware/errors.js"
import { contentOfProject, starterCopyOfProject } from "../utils/project_copy.js"
import { keepVersion } from "../utils/project_versions.js"
import { emptyProgramXml } from "../../shared/types/saved_state.types.js"
import type { AssignmentForPupil } from "../../shared/types/assignment.js"

/**
 * The pupil's side of an assignment (REFACTORING_PLAN.md A15.10): every pupil of the class group
 * gets a project of their own from the teacher's starter project and hands it in. What is handed
 * in is a fixed copy; handing in again replaces it, and after the deadline it is marked late.
 */

/** The assignment with this uuid, if the logged-in user is a pupil of its class group; 404 otherwise. */
async function assignmentOfPupil(req: Request, uuid: unknown) {
    const classGroups = await ClassGroup.find({students: req.user._id}, {_id: 1}).lean()
    const assignment = await AssignmentGroup.findOne({uuid: String(uuid), inClassGroup: {$in: classGroups.map((cg) => cg._id)}})
    if (!assignment) {
        throw notFound("Assignment not found")
    }
    return assignment
}

function forPupil(assignment: {uuid?: string, name: string, description?: string, deadline?: Date | null},
                  handIn: Pick<IHandIn, "handedInAt" | "late" | "feedback"> | null | undefined): AssignmentForPupil {
    return {
        uuid: assignment.uuid ?? "",
        name: assignment.name,
        description: assignment.description ?? "",
        deadline: assignment.deadline ?? null,
        handedInAt: handIn?.handedInAt ?? null,
        late: handIn?.late === true,
        feedback: feedbackShown(handIn),
    }
}

/**
 * The assignment a project was started for, as its owner sees it in the IDE; null for a project
 * that is of no assignment, or of one that is gone or that the owner is no longer a pupil of.
 */
export async function assignmentOfProject(savedState: ISavedStateDoc): Promise<AssignmentForPupil | null> {
    if (!savedState.assignment) {
        return null
    }
    const owner = savedState.user as Types.ObjectId // not populated here
    const assignment = await AssignmentGroup.findById(savedState.assignment).lean()
    if (!assignment || !await ClassGroup.exists({_id: assignment.inClassGroup, students: owner})) {
        return null
    }
    const handIn = await HandIn.findOne({assignment: assignment._id, student: owner}, {handedInAt: 1, late: 1, feedback: 1}).lean()
    return forPupil(assignment, handIn)
}

class AssignmentWorkController {

    /** The assignments of the class groups the pupil is in, with the pupil's own state in each. */
    static async mine(req: Request, res: Response) {
        const classGroups = await ClassGroup.find({students: req.user._id}, {name: 1}).lean()
        const assignments = await AssignmentGroup.find({inClassGroup: {$in: classGroups.map((cg) => cg._id)}}).lean()
        const ids = assignments.map((a) => a._id)
        const handIns = await HandIn.find({assignment: {$in: ids}, student: req.user._id}, {assignment: 1, handedInAt: 1, late: 1, feedback: 1}).lean()
        const projects = await SavedState.find({assignment: {$in: ids}, user: req.user._id}, {assignment: 1, uuid: 1}).lean()
        const of = <T extends {assignment?: unknown}>(list: T[], id: Types.ObjectId) => list.find((item) => String(item.assignment) === String(id))
        res.status(200).json(assignments.map((assignment) => ({
            ...forPupil(assignment, of(handIns, assignment._id)),
            classGroup: classGroups.find((cg) => String(cg._id) === String(assignment.inClassGroup))?.name ?? "",
            // The pupil's project for it, once started.
            project: of(projects, assignment._id)?.uuid ?? null,
        })))
    }

    /**
     * Gives the pupil a project for the assignment: a copy of the teacher's starter project as it
     * is now (with what the teacher fixed in it, A15.6), or an empty project. A pupil who has one
     * gets that one: starting twice makes no second project.
     */
    static async start(req: Request, res: Response) {
        const assignment = await assignmentOfPupil(req, req.params.uuid)
        const existing = await SavedState.findOne({assignment: assignment._id, user: req.user._id}, {uuid: 1}).lean()
        if (existing) {
            return res.status(200).json({project: existing.uuid, started: false})
        }
        const starter = assignment.starter ? await SavedState.findById(assignment.starter).lean() : null
        const content = starter ? starterCopyOfProject(starter) : {blocklyXml: emptyProgramXml, cppCode: [] as {filename: string, cppCode: string}[]}
        const project = await new SavedState({
            ...content,
            name: assignment.name,
            user: req.user._id,
            assignment: assignment._id,
            savedAt: new Date(),
            inPortfolio: false,
            inSavedItemList: true,
        }).save()
        res.status(200).json({project: project.uuid, started: true})
    }

    /**
     * Hands in: stores a copy of the pupil's project as it is saved now. The IDE saves first.
     * Handing in again replaces the copy.
     */
    static async handIn(req: Request, res: Response) {
        const assignment = await assignmentOfPupil(req, req.params.uuid)
        const project = await SavedState.findOne({assignment: assignment._id, user: req.user._id}).lean()
        if (!project) {
            throw badRequest("Start the assignment first")
        }
        const handedInAt = new Date()
        const late = !!assignment.deadline && handedInAt.getTime() > new Date(assignment.deadline).getTime()
        await HandIn.findOneAndUpdate(
            {assignment: assignment._id, student: req.user._id},
            {project: project._id, handedInAt, late, content: {...contentOfProject(project), savedAt: project.savedAt}},
            {upsert: true, setDefaultsOnInsert: true})
        // What is handed in is also a version of the project (A15.15): the teacher sees the versions up to it.
        await keepVersion(project, {always: true, handedIn: true})
        res.status(200).json({handedInAt, late})
    }

    /** The pupil opened the teacher's note (A15.12): the teacher sees that it was read. */
    static async readFeedback(req: Request, res: Response) {
        const assignment = await assignmentOfPupil(req, req.params.uuid)
        await HandIn.updateOne(
            {assignment: assignment._id, student: req.user._id, feedback: {$exists: true, $ne: null}, "feedback.readAt": null},
            {$set: {"feedback.readAt": new Date()}})
        res.status(200).json({message: "Read"})
    }
}

export { AssignmentWorkController }
