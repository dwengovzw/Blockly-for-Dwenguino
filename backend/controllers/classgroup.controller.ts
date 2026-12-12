import { ClassGroup, IClassGroup } from "../models/class_group.model.js";
import { AssignmentGroup } from "../models/assignment_group.model.js";
import { User } from "../models/user.model.js"
import { makeSharingCode } from "../utils/utils.js"

// The fields of a user that a teacher sees in a class group.
const MEMBER_FIELDS = ["firstname", "lastname", "uuid"];

let getUniqueClassCode = async () => {
    for (let iter = 0; iter < 10000; iter++) {
        const code = makeSharingCode()
        if (!await ClassGroup.exists({sharingCode: code})) {
            return code
        }
    }
    throw new Error("No free sharing code found")
}

/** The class group with this uuid, if the logged-in user owns it. */
let ownedClassGroup = (req, uuid: unknown) => ClassGroup.findOne({
    uuid: String(uuid),
    ownedBy: req.user._id,
})

const sameId = (a: unknown, b: unknown) => String(a) === String(b);

class ClassGroupController {

    /**
     * Get all classgroups owned by a teacher
     */
    async all(req, res){
        try {
            let classGroups = await ClassGroup.find({ownedBy: req.user._id}, {__v: 0})
            res.status(200).json(classGroups)
        } catch (err) {
            res.status(500).send({message: "Failed to get classgroups"})
        }
    }

    /**
     * Add a classgroup with the current logged in user as owner
     */
    async add(req, res){
        try {
            if (typeof req.body?.name !== "string" || req.body.name.trim() === "") {
                return res.status(400).send({message: "A class group needs a name"})
            }
            const cg: IClassGroup = {
                name: req.body.name.trim(),
                description: typeof req.body.description === "string" ? req.body.description : "",
                createdAt: new Date(),
                sharingCode: await getUniqueClassCode(),
                ownedBy: [req.user._id],
                awaitingStudents: [],
                students: []
            }
            await new ClassGroup(cg).save()
            res.status(200).json({message: "Classgroup successfuly created"})
        } catch (err) {
            res.status(500).send({message: "Failed to create classgroup"})
        }
    }

    /**
     * Delete a classgroup, only possible if the logged in user is one of the owners of the group.
     * Its assignments go with it (each removes its teams; a team portfolio with items goes to the
     * team's students).
     */
    async delete(req, res){
        try {
            const classGroup = await ownedClassGroup(req, req.params.uuid)
            if (!classGroup) {
                return res.status(404).send({message: "Class group not found"})
            }
            for (const assignment of await AssignmentGroup.find({inClassGroup: classGroup._id})) {
                await assignment.deleteOne()
            }
            await classGroup.deleteOne()
            res.status(200).send({message: "Classgroup successfuly removed"})
        } catch (err) {
            res.status(500).send({message: "Failed to remove classgroup"})
        }
    }

    /**
     * Get a specific classgroup based on its uuid, check ownership and populate its fields
     */
    async get(req, res){
        try {
            let classGroup = await ownedClassGroup(req, req.params.uuid)
            if (!classGroup) {
                return res.status(404).send({message: "Class group not found"})
            }
            classGroup = await classGroup.populate([
                {path: "ownedBy", select: MEMBER_FIELDS},
                {path: "students", select: MEMBER_FIELDS},
                {path: "awaitingStudents", select: MEMBER_FIELDS},
            ])
            res.status(200).json(classGroup)
        } catch (err) {
            res.status(500).send({message: "Failed to get classgroup"})
        }
    }

    /**
     * Get all the class groups for a student (both approved and pending)
     */
    async mine(req, res) {
        try {
            let classGroups = await ClassGroup.find({students: req.user._id}).select("name description uuid")
            let pendingClassGroups = await ClassGroup.find({awaitingStudents: req.user._id}).select("name description uuid")
            res.status(200).json({
                    classGroups: classGroups,
                    pendingClassGroups: pendingClassGroups
            })
        } catch (e) {
            res.status(500).send({message: "Error requesting class groups."})
        }
    }

    /**
     * A student removes itself from a class group.
     */
    async leave(req, res) {
        try {
            const result = await ClassGroup.updateOne(
                {uuid: String(req.params.uuid), $or: [{students: req.user._id}, {awaitingStudents: req.user._id}]},
                {$pull: {students: req.user._id, awaitingStudents: req.user._id}})
            if (result.matchedCount === 0) {
                return res.status(404).send({message: "Class group not found"})
            }
            res.status(200).send({message: "Left classgroup"})
        } catch (e) {
            res.status(500).send({message: "Error leaving the class group."})
        }
    }

    /**
     * A student joins a classgroup using its sharingcode
     */
    async join(req, res) {
        try {
            const classGroup = await ClassGroup.findOne({sharingCode: String(req.params.sharingCode)})
            if (!classGroup) {
                return res.status(404).send({message: "No class group with this code"})
            }
            if (classGroup.students.some((id) => sameId(id, req.user._id))) {
                return res.status(200).send({message: "Already in this class group."})
            }
            await ClassGroup.updateOne({_id: classGroup._id}, {$addToSet: {awaitingStudents: req.user._id}})
            res.status(200).send({message: "Joined classgroup awaiting approval."})
        } catch (e) {
            res.status(500).send({message: "Error joining class groups."})
        }
    }

    /**
     * Router wrapper to return router function with approval parameter.
     */
    changeApprovalStatusRouterWrapper(approve: boolean){
        return (req, res, next) => {
            this.changeApprovalStatus(req, res, approve)
        }
    }

    /**
     * Approve or reject a student that has joined a class group.
     */
    async changeApprovalStatus(req, res, approve: boolean) {
        try {
            const classGroup = await ownedClassGroup(req, req.params.uuid)
            const student = await User.findOne({uuid: String(req.params.studentUuid)}, {_id: 1})
            if (!classGroup || !student) {
                return res.status(404).send({message: "Class group or student not found"})
            }
            if (!classGroup.awaitingStudents.some((id) => sameId(id, student._id))) {
                return res.status(404).send({message: "Student not in approval list."})
            }
            await ClassGroup.updateOne({_id: classGroup._id}, approve
                ? {$pull: {awaitingStudents: student._id}, $addToSet: {students: student._id}}
                : {$pull: {awaitingStudents: student._id}})
            res.status(200).send({message: approve ? "Successfuly approved student" : "Rejected student"})
        } catch (e) {
            res.status(500).send({message: "Unable to change the approval of the student"})
        }
    }

    async deleteStudent(req, res){
        try {
            const classGroup = await ownedClassGroup(req, req.params.uuid)
            const student = await User.findOne({uuid: String(req.params.studentUuid)}, {_id: 1})
            if (!classGroup || !student) {
                return res.status(404).send({message: "Class group or student not found"})
            }
            if (!classGroup.students.some((id) => sameId(id, student._id))) {
                return res.status(404).send({message: "Student not in classgroup."})
            }
            await ClassGroup.updateOne({_id: classGroup._id}, {$pull: {students: student._id}})
            res.status(200).send({message: "Removed student from the class group"})
        } catch (e) {
            res.status(500).send({message: "Unable to remove the student"})
        }
    }

    /** The approved students of a class group the teacher owns. */
    async getStudents(req, res) {
        return ClassGroupController.sendMembers(req, res, "students")
    }

    /** The students waiting for approval in a class group the teacher owns. */
    async getPending(req, res) {
        return ClassGroupController.sendMembers(req, res, "awaitingStudents")
    }

    static async sendMembers(req, res, field: "students" | "awaitingStudents") {
        try {
            const classGroup = await ownedClassGroup(req, req.params.uuid)
            if (!classGroup) {
                return res.status(404).send({message: "Class group not found"})
            }
            await classGroup.populate({path: field, select: MEMBER_FIELDS})
            const members = (classGroup[field] as any[]).map((user) => ({
                uuid: user.uuid, firstname: user.firstname, lastname: user.lastname,
            }))
            res.status(200).json(members)
        } catch (e) {
            res.status(500).send({message: "Unable to get the students"})
        }
    }
}

export { ClassGroupController }
