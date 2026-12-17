import type { Request, Response } from "express"
import { Types } from "mongoose"
import { AssignmentGroup } from "../models/assignment_group.model.js"
import { ClassGroup } from "../models/class_group.model.js"
import { Portfolio } from "../models/portfolio.model.js"
import { StudentTeam } from "../models/student_team.model.js"
import { User } from "../models/user.model.js"
import { SavedState } from "../models/saved_state.model.js"
import { HandIn, feedbackShown } from "../models/hand_in.model.js"
import { renderIdePage } from "../utils/ide_page.js"
import { validChecks, type ProjectChecks } from "../../shared/types/project_checks.js"
import { ProjectVersion } from "../models/project_version.model.js"
import { versionsOf } from "../utils/project_versions.js"
import type { VersionList, VersionShown } from "../../shared/types/project_version.js"
import { DEFAULT_BOARD } from "../../shared/types/boards.js"
import { languageOrDefault } from "../../shared/constants/languages.js"
import type { AssignmentOverview, HandedInWork, HandInShown, PupilInOverview } from "../../shared/types/assignment.js"
import { badRequest, notFound, HttpError } from "../middleware/errors.js"
import type { Body } from "../validation/validate.js"
import type { assignmentBody, favoriteBody, feedbackBody } from "../validation/schemas.js"

// The fields of a student that a teacher sees in an assignment.
const STUDENT_FIELDS = "firstname lastname uuid acceptedTerms"

/** The class group with this uuid, if the logged-in user owns it; 404 otherwise. */
async function ownedClassGroup(req: Request, uuid: unknown) {
    const classGroup = await ClassGroup.findOne({uuid: String(uuid), ownedBy: req.user._id})
    if (!classGroup) {
        throw notFound("Class group not found")
    }
    return classGroup
}

/** The assignment with this uuid, if it is in a class group the logged-in user owns; 404 otherwise. */
async function ownedAssignment(req: Request, uuid: unknown) {
    const classGroups = await ClassGroup.find({ownedBy: req.user._id}, {_id: 1}).lean()
    const assignment = await AssignmentGroup.findOne({uuid: String(uuid), inClassGroup: {$in: classGroups.map(cg => cg._id)}})
    if (!assignment) {
        throw notFound("Assignment not found")
    }
    return assignment
}

/** What a pupil handed in, with its assignment, if the logged-in user owns the class; 404 otherwise. */
async function ownedHandIn(req: Request, uuid: unknown) {
    const handIn = await HandIn.findOne({uuid: String(uuid)}).lean()
    const assignment = handIn ? await AssignmentGroup.findById(handIn.assignment).lean() : null
    if (!handIn || !assignment || !await ClassGroup.exists({_id: assignment.inClassGroup, ownedBy: req.user._id})) {
        throw notFound("Handed-in work not found")
    }
    return { handIn, assignment }
}

/** The automatic checks of an assignment (A15.16): those of its starter project, as given checks; null without any. */
async function starterChecks(assignment: {starter?: unknown}): Promise<ProjectChecks | null> {
    const starter = assignment.starter ? await SavedState.findById(assignment.starter, {checks: 1}).lean() : null
    const checks = validChecks(starter?.checks)
    return checks ? {...checks, given: true} : null
}

/** The breadboard in a handed-in copy, for the report of its circuit (A15.13); null when it has none. */
function breadboardOf(content: Record<string, unknown> | undefined): PupilInOverview["circuit"] {
    const documents = content?.scenarioDocuments as Record<string, {version?: unknown, data?: unknown}> | undefined
    const document = documents?.breadboard
    if (!document || typeof document.version !== "number" || document.data === null || typeof document.data !== "object") {
        return null
    }
    return {board: typeof content?.board === "string" ? content.board : DEFAULT_BOARD, version: document.version, data: document.data}
}

/** A note for the overview: its text stays with the work. */
function withoutText<T extends {text: string}>(feedback: T | null): Omit<T, "text"> | null {
    if (!feedback) {
        return null
    }
    const { text: _text, ...rest } = feedback
    return rest
}

interface TeamInput {
    uuid?: string,
    students?: ({uuid?: string} | string)[],
}

/**
 * Brings the teams of an assignment in line with the teams the teacher sent. A team the request
 * names by uuid must already be a team of this assignment; the others are new and get a portfolio
 * of their own. Every student must be a student of the class group (400 otherwise).
 */
async function updateStudentTeams(currentTeamIds: Types.ObjectId[], newTeams: TeamInput[], classStudents: Types.ObjectId[],
                                  teacherId: Types.ObjectId, assignmentName: string): Promise<Types.ObjectId[]> {
    const currentTeams = await StudentTeam.find({_id: {$in: currentTeamIds}})
    const allowedStudents = new Set(classStudents.map(String))
    // Check everything first, so a bad request changes nothing.
    const resolved: {team?: (typeof currentTeams)[number], students: Types.ObjectId[]}[] = []
    for (const newTeam of newTeams) {
        const studentUuids = (newTeam?.students ?? []).map(s => String(typeof s === "string" ? s : s?.uuid))
        const students = await User.find({uuid: {$in: studentUuids}}, {_id: 1}).lean()
        if (students.length !== studentUuids.length || students.some(s => !allowedStudents.has(String(s._id)))) {
            throw badRequest("Every student in a team must be a student of the class group")
        }
        const team = newTeam.uuid ? currentTeams.find(t => t.uuid === newTeam.uuid) : undefined
        resolved.push({team, students: students.map(s => s._id)})
    }
    // Teams that are no longer there. Their deleteOne hook keeps a portfolio with items for the students.
    const kept = new Set(resolved.filter(r => r.team).map(r => r.team.uuid))
    for (const team of currentTeams.filter(t => !kept.has(t.uuid))) {
        await team.deleteOne()
    }
    const teamIds: Types.ObjectId[] = []
    for (const {team, students} of resolved) {
        let teamToSave = team
        if (!teamToSave) {
            const portfolio = await new Portfolio({name: `${assignmentName}`, sharedWith: [teacherId]}).save()
            teamToSave = new StudentTeam({portfolio: portfolio._id})
        }
        teamToSave.students = students
        teamIds.push((await teamToSave.save())._id)
    }
    return teamIds
}

class AssignmentGroupController {

    /** The assignments of a class group the teacher owns, with their teams. */
    static async all(req: Request, res: Response){
        const classGroup = await ownedClassGroup(req, req.params.classGroupUUID)
        const assignments = await AssignmentGroup.find({inClassGroup: classGroup._id}, {__v: 0})
            .populate({path: "studentTeams", populate: {path: "students", model: "User", select: STUDENT_FIELDS}})
            .populate({path: "starter", select: "uuid name -_id"})
        // How many pupils handed in (A15.10); the work itself is for the overview (A15.11).
        const counts = await HandIn.aggregate<{_id: Types.ObjectId, n: number}>([
            {$match: {assignment: {$in: assignments.map((a) => a._id)}}},
            {$group: {_id: "$assignment", n: {$sum: 1}}}])
        res.status(200).json(assignments.map((assignment) => ({
            ...assignment.toObject(),
            handedIn: counts.find((c) => String(c._id) === String(assignment._id))?.n ?? 0,
            pupils: classGroup.students.length,
        })))
    }

    /** Creates an assignment in a class group the teacher owns, or changes one of its assignments. */
    static async createForClassGroup(req: Request, res: Response) {
        const classGroup = await ownedClassGroup(req, req.params.classGroupUUID)
        const body: Body<typeof assignmentBody> = req.body
        let assignment
        if (body.uuid){
            // Only an assignment of this class group can be changed here.
            assignment = await AssignmentGroup.findOne({uuid: body.uuid, inClassGroup: classGroup._id})
            if (!assignment) {
                throw notFound("Assignment not found")
            }
        } else {
            assignment = new AssignmentGroup({inClassGroup: classGroup._id})
        }
        // Checked before anything changes.
        let starterId: Types.ObjectId | null | undefined
        if (body.starter !== undefined) {
            // Only a project of the teacher's own: its content goes to every pupil.
            const starter = body.starter ? await SavedState.findOne({uuid: body.starter, user: req.user._id}, {_id: 1}).lean() : null
            if (body.starter && !starter) {
                throw badRequest("The starter project must be a saved project of your own")
            }
            starterId = starter?._id ?? null
        }
        assignment.studentTeams = await updateStudentTeams(
            assignment.studentTeams as Types.ObjectId[], body.studentTeams, classGroup.students as Types.ObjectId[],
            req.user._id, body.name)
        assignment.name = body.name
        assignment.description = body.description ?? ""
        assignment.starred = body.starred === true
        if (starterId !== undefined) {
            assignment.starter = starterId
        }
        if (body.deadline !== undefined) {
            assignment.deadline = body.deadline ? new Date(body.deadline) : null
        }
        const savedAssignment = await assignment.save()
        res.status(200).json({message: "Assignment successfuly created", uuid: savedAssignment.uuid})
    }

    /**
     * The overview of an assignment for its teacher (A15.11): every pupil of the class with where
     * they stand. Of a pupil's project only the time of the last save; the work itself is what was
     * handed in.
     */
    static async overview(req: Request, res: Response) {
        const assignment = await ownedAssignment(req, req.params.uuid)
        const classGroup = await ClassGroup.findById(assignment.inClassGroup, {students: 1}).lean()
        const inClass = new Set((classGroup?.students ?? []).map(String))
        const handIns = await HandIn.find({assignment: assignment._id}, {uuid: 1, student: 1, handedInAt: 1, late: 1, feedback: 1, "content.board": 1, "content.scenarioDocuments.breadboard": 1}).lean()
        const projects = await SavedState.find({assignment: assignment._id}, {user: 1, savedAt: 1}).lean()
        // The pupils of the class, and who handed in and left it since.
        const ids = [...new Set([...inClass, ...handIns.map((handIn) => String(handIn.student))])]
        const users = await User.find({_id: {$in: ids}}, {firstname: 1, lastname: 1, uuid: 1}).lean()
        const pupils: PupilInOverview[] = users.map((user) => {
            const handIn = handIns.find((h) => String(h.student) === String(user._id))
            const project = projects.find((p) => String(p.user) === String(user._id))
            return {
                uuid: user.uuid,
                firstname: user.firstname ?? "",
                lastname: user.lastname ?? "",
                savedAt: project?.savedAt ?? null,
                handedInAt: handIn?.handedInAt ?? null,
                late: handIn?.late === true,
                handIn: handIn?.uuid ?? null,
                changedSince: !!handIn && !!project && new Date(project.savedAt).getTime() > new Date(handIn.handedInAt).getTime(),
                left: !inClass.has(String(user._id)),
                feedback: withoutText(feedbackShown(handIn)),
                circuit: breadboardOf(handIn?.content),
            }
        }).sort((a, b) => a.lastname.localeCompare(b.lastname) || a.firstname.localeCompare(b.firstname))
        const overview: AssignmentOverview = {uuid: assignment.uuid, name: assignment.name, deadline: assignment.deadline ?? null, checks: (await starterChecks(assignment))?.items ?? [], pupils}
        res.status(200).json(overview)
    }

    /**
     * Everything that was handed in for an assignment, for the teacher of its class (A15.14): the
     * copies as they are, from which the teacher's browser makes one file to download.
     */
    static async allHandIns(req: Request, res: Response) {
        const assignment = await ownedAssignment(req, req.params.uuid)
        const handIns = await HandIn.find({assignment: assignment._id}, {uuid: 1, content: 1}).lean()
        const work: HandedInWork = {handIns: handIns.map((handIn) => ({uuid: handIn.uuid, content: handIn.content}))}
        res.set("Cache-Control", "no-store") // pupils' work: not kept by the browser
        res.status(200).json(work)
    }

    /**
     * Opens what a pupil handed in, for the teacher of the assignment (A15.11): the IDE with the
     * copy, as a project of someone else. Nothing the teacher does there changes the copy or the
     * pupil's project.
     */
    static async openHandIn(req: Request, res: Response) {
        const { handIn, assignment } = await ownedHandIn(req, req.params.uuid)
        const student = await User.findById(handIn.student, {firstname: 1, lastname: 1}).lean()
        const shown: HandInShown = {
            uuid: handIn.uuid,
            feedback: feedbackShown(handIn),
            student: [student?.firstname, student?.lastname].filter(Boolean).join(" "),
            assignment: assignment.name,
            handedInAt: handIn.handedInAt,
            late: handIn.late,
        }
        res.set("Cache-Control", "no-store") // a pupil's work: not kept by the browser
        renderIdePage({
            startblock_xml: "",
            res,
            // Not a saved program of its own: the id only tells the IDE that this is someone else's.
            savedProgramUUID: `handin-${handIn.uuid}`,
            ownProgram: false,
            // The checks are the teacher's own, as the starter project has them now (A15.16): not
            // what the pupil's copy says they are.
            editorState: {...handIn.content, checks: await starterChecks(assignment), name: `${assignment.name} – ${shown.student}`, handIn: shown},
            includeEmptyProgram: false,
            loggedIn: true,
            userKey: res.locals.userKey,
            lang: languageOrDefault(req.query.lang),
        })
    }

    /**
     * The versions of handed-in work, for the teacher of the assignment (A15.15): those of the
     * pupil's project up to the moment of handing in. Nothing of what the pupil did since.
     */
    static async handInVersions(req: Request, res: Response) {
        const { handIn } = await ownedHandIn(req, req.params.uuid)
        const list: VersionList = {versions: await versionsOf(handIn.project, handIn.handedInAt)}
        res.set("Cache-Control", "no-store")
        res.status(200).json(list)
    }

    /** Opens one of those versions in the IDE, as handed-in work is opened. */
    static async openHandInVersion(req: Request, res: Response) {
        const { handIn, assignment } = await ownedHandIn(req, req.params.uuid)
        const version = await ProjectVersion.findOne({uuid: String(req.params.version), project: handIn.project, savedAt: {$lte: handIn.handedInAt}}).lean()
        if (!version) {
            throw notFound("Version not found")
        }
        const student = await User.findById(handIn.student, {firstname: 1, lastname: 1}).lean()
        const shown: VersionShown = {uuid: version.uuid as string, savedAt: version.savedAt, own: false}
        res.set("Cache-Control", "no-store")
        renderIdePage({
            startblock_xml: "",
            res,
            savedProgramUUID: `version-${version.uuid}`,
            ownProgram: false,
            editorState: {...version.content, name: `${assignment.name} – ${[student?.firstname, student?.lastname].filter(Boolean).join(" ")}`, version: shown},
            includeEmptyProgram: false,
            loggedIn: true,
            userKey: res.locals.userKey,
            lang: languageOrDefault(req.query.lang),
        })
    }

    /**
     * Writes or changes the teacher's note on what a pupil handed in (A15.12). The pupil has not
     * read a changed note. Without text and without the request to improve, the note is taken away.
     */
    static async giveFeedback(req: Request, res: Response) {
        const { handIn } = await ownedHandIn(req, req.params.uuid)
        const body: Body<typeof feedbackBody> = req.body
        const text = body.text.trim()
        if (!text && !body.improve) {
            await HandIn.updateOne({_id: handIn._id}, {$unset: {feedback: 1}})
            return res.status(200).json({feedback: null})
        }
        const feedback = {text, improve: body.improve, givenAt: new Date(), onHandInAt: handIn.handedInAt, readAt: null as Date | null}
        // Only on the copy the teacher looked at: a pupil who handed in again in between gets no
        // note on work the teacher has not seen.
        const result = await HandIn.updateOne({_id: handIn._id, handedInAt: handIn.handedInAt}, {$set: {feedback}})
        if (result.matchedCount === 0) {
            throw new HttpError(409, "The pupil handed in again in the meantime")
        }
        res.status(200).json({feedback: feedbackShown({handedInAt: handIn.handedInAt, feedback})})
    }

    static async delete(req: Request, res: Response){
        const assignment = await ownedAssignment(req, req.params.uuid)
        await assignment.deleteOne()
        res.status(200).json({message: "Assignment succesfully deleted."})
    }

    static async favorite(req: Request, res: Response){
        const assignment = await ownedAssignment(req, req.params.uuid)
        assignment.starred = (req.body as Body<typeof favoriteBody>).favorite
        await assignment.save()
        res.status(200).json({message: "Assignment succesfully favorited."})
    }
}

export { AssignmentGroupController }
