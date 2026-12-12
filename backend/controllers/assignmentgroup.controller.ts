import { Types } from "mongoose"
import { AssignmentGroup } from "../models/assignment_group.model.js"
import { ClassGroup } from "../models/class_group.model.js"
import { Portfolio } from "../models/portfolio.model.js"
import { StudentTeam } from "../models/student_team.model.js"
import { User } from "../models/user.model.js"

// The fields of a student that a teacher sees in an assignment.
const STUDENT_FIELDS = "firstname lastname uuid acceptedTerms"

/** The class group with this uuid, if the logged-in user owns it. */
const ownedClassGroup = (req, uuid: unknown) => ClassGroup.findOne({uuid: String(uuid), ownedBy: req.user._id})

/** The assignment with this uuid, if it is in a class group the logged-in user owns. */
async function ownedAssignment(req, uuid: unknown) {
    const classGroups = await ClassGroup.find({ownedBy: req.user._id}, {_id: 1}).lean()
    return AssignmentGroup.findOne({uuid: String(uuid), inClassGroup: {$in: classGroups.map(cg => cg._id)}})
}

class InvalidTeams extends Error {}

interface TeamInput {
    uuid?: string,
    students?: ({uuid?: string} | string)[],
}

class AssignmentGroupController {

    async all(req, res){
        try{
            const classGroup = await ownedClassGroup(req, req.params.classGroupUUID)
            if (!classGroup) {
                return res.status(404).send({message: "Class group not found"})
            }
            let assignments = await AssignmentGroup.find({inClassGroup: classGroup._id}, {__v: 0})
                .populate({path: "studentTeams", populate: {path: "students", model: "User", select: STUDENT_FIELDS}})
            res.status(200).json(assignments)
        } catch (e) {
            res.status(500).send({message: "Unable to get the assignments"})
        }
    }

    /**
     * Brings the teams of an assignment in line with the teams the teacher sent. A team the
     * request names by uuid must already be a team of this assignment; the others are new and get
     * a portfolio of their own. Every student must be a student of the class group.
     */
    updateStudentTeams = async (currentTeamIds: Types.ObjectId[], newTeams: TeamInput[], classStudents: Types.ObjectId[],
                                teacherId: Types.ObjectId, assignmentName: string): Promise<Types.ObjectId[]> => {
        const currentTeams = await StudentTeam.find({_id: {$in: currentTeamIds}})
        const allowedStudents = new Set(classStudents.map(String))
        // Check everything first, so a bad request changes nothing.
        const resolved: {team?: (typeof currentTeams)[number], students: Types.ObjectId[]}[] = []
        for (const newTeam of newTeams) {
            const studentUuids = (newTeam.students ?? []).map(s => String(typeof s === "string" ? s : s?.uuid))
            const students = await User.find({uuid: {$in: studentUuids}}, {_id: 1}).lean()
            if (students.length !== studentUuids.length || students.some(s => !allowedStudents.has(String(s._id)))) {
                throw new InvalidTeams("Every student in a team must be a student of the class group")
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

    createForClassGroup = async (req, res) => {
        try{
            const classGroup = await ownedClassGroup(req, req.params.classGroupUUID)
            if (!classGroup) {
                return res.status(404).send({message: "Class group not found"})
            }
            if (typeof req.body?.name !== "string" || req.body.name.trim() === "" || !Array.isArray(req.body.studentTeams ?? [])) {
                return res.status(400).send({message: "An assignment needs a name and a list of teams"})
            }
            let assignment
            if (req.body.uuid){
                // Only an assignment of this class group can be changed here.
                assignment = await AssignmentGroup.findOne({uuid: String(req.body.uuid), inClassGroup: classGroup._id})
                if (!assignment) {
                    return res.status(404).send({message: "Assignment not found"})
                }
            } else {
                assignment = new AssignmentGroup({inClassGroup: classGroup._id})
            }
            assignment.studentTeams = await this.updateStudentTeams(
                assignment.studentTeams as Types.ObjectId[], req.body.studentTeams ?? [], classGroup.students as Types.ObjectId[],
                req.user._id, req.body.name)
            assignment.name = req.body.name.trim()
            assignment.description = typeof req.body.description === "string" ? req.body.description : ""
            assignment.starred = req.body.starred === true
            let savedAssignment = await assignment.save()
            res.status(200).json({message: "Assignment successfuly created", uuid: savedAssignment.uuid})
        } catch (e) {
            if (e instanceof InvalidTeams) {
                return res.status(400).send({message: e.message})
            }
            res.status(500).send({message: "Unable to create assignment"})
        }
    }

    async delete(req, res){
        try{
            const assignment = await ownedAssignment(req, req.params.uuid)
            if (!assignment){
                return res.status(404).send({message: "Assignment not found"})
            }
            await assignment.deleteOne()
            res.status(200).send({message: "Assignment succesfully deleted."})
        } catch (e) {
            res.status(500).send({message: "An error occured when removing the assignment"})
        }
    }

    async favorite(req, res){
        try {
            const assignment = await ownedAssignment(req, req.params.uuid)
            if (!assignment){
                return res.status(404).send({message: "Assignment not found"})
            }
            assignment.starred = req.body?.favorite === true
            await assignment.save()
            res.status(200).send({message: "Assignment succesfully favorited."})
        } catch (e) {
            res.status(500).send({message: "An error occured when changing the assignment"})
        }
    }

}

export { AssignmentGroupController }
