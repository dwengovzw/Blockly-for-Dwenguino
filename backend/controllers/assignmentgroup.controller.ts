import type { Request, Response } from "express"
import { Types } from "mongoose"
import { AssignmentGroup } from "../models/assignment_group.model.js"
import { ClassGroup } from "../models/class_group.model.js"
import { Portfolio } from "../models/portfolio.model.js"
import { StudentTeam } from "../models/student_team.model.js"
import { User } from "../models/user.model.js"
import { badRequest, notFound } from "../middleware/errors.js"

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
        res.status(200).json(assignments)
    }

    /** Creates an assignment in a class group the teacher owns, or changes one of its assignments. */
    static async createForClassGroup(req: Request, res: Response) {
        const classGroup = await ownedClassGroup(req, req.params.classGroupUUID)
        if (typeof req.body?.name !== "string" || req.body.name.trim() === "" || !Array.isArray(req.body.studentTeams ?? [])) {
            throw badRequest("An assignment needs a name and a list of teams")
        }
        let assignment
        if (req.body.uuid){
            // Only an assignment of this class group can be changed here.
            assignment = await AssignmentGroup.findOne({uuid: String(req.body.uuid), inClassGroup: classGroup._id})
            if (!assignment) {
                throw notFound("Assignment not found")
            }
        } else {
            assignment = new AssignmentGroup({inClassGroup: classGroup._id})
        }
        assignment.studentTeams = await updateStudentTeams(
            assignment.studentTeams as Types.ObjectId[], req.body.studentTeams ?? [], classGroup.students as Types.ObjectId[],
            req.user._id, req.body.name)
        assignment.name = req.body.name.trim()
        assignment.description = typeof req.body.description === "string" ? req.body.description : ""
        assignment.starred = req.body.starred === true
        const savedAssignment = await assignment.save()
        res.status(200).json({message: "Assignment successfuly created", uuid: savedAssignment.uuid})
    }

    static async delete(req: Request, res: Response){
        const assignment = await ownedAssignment(req, req.params.uuid)
        await assignment.deleteOne()
        res.status(200).json({message: "Assignment succesfully deleted."})
    }

    static async favorite(req: Request, res: Response){
        const assignment = await ownedAssignment(req, req.params.uuid)
        assignment.starred = req.body?.favorite === true
        await assignment.save()
        res.status(200).json({message: "Assignment succesfully favorited."})
    }
}

export { AssignmentGroupController }
