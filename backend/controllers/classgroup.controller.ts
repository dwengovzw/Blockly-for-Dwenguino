import type { Request, Response } from "express";
import { ClassGroup, IClassGroup } from "../models/class_group.model.js";
import { AssignmentGroup } from "../models/assignment_group.model.js";
import { User } from "../models/user.model.js"
import { makeSharingCode } from "../utils/utils.js"
import { notFound } from "../middleware/errors.js";
import type { Body } from "../validation/validate.js";
import type { classGroupBody } from "../validation/schemas.js";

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

/** The class group with this uuid, if the logged-in user owns it; 404 otherwise. */
async function ownedClassGroup(req: Request, uuid: unknown) {
    const classGroup = await ClassGroup.findOne({uuid: String(uuid), ownedBy: req.user._id})
    if (!classGroup) {
        throw notFound("Class group not found")
    }
    return classGroup
}

/** The user with this uuid; 404 when there is none. */
async function studentByUuid(uuid: unknown) {
    const student = await User.findOne({uuid: String(uuid)}, {_id: 1})
    if (!student) {
        throw notFound("Student not found")
    }
    return student
}

const sameId = (a: unknown, b: unknown) => String(a) === String(b);

class ClassGroupController {

    /** All class groups the teacher owns. */
    static async all(req: Request, res: Response){
        res.status(200).json(await ClassGroup.find({ownedBy: req.user._id}, {__v: 0}))
    }

    /** Adds a class group with the logged-in teacher as owner. */
    static async add(req: Request, res: Response){
        const body: Body<typeof classGroupBody> = req.body
        const cg: IClassGroup = {
            name: body.name,
            description: body.description ?? "",
            createdAt: new Date(),
            sharingCode: await getUniqueClassCode(),
            ownedBy: [req.user._id],
            awaitingStudents: [],
            students: []
        }
        await new ClassGroup(cg).save()
        res.status(200).json({message: "Classgroup successfuly created"})
    }

    /**
     * Deletes a class group the teacher owns. Its assignments go with it (each removes its teams;
     * a team portfolio with items goes to the team's students).
     */
    static async delete(req: Request, res: Response){
        const classGroup = await ownedClassGroup(req, req.params.uuid)
        for (const assignment of await AssignmentGroup.find({inClassGroup: classGroup._id})) {
            await assignment.deleteOne()
        }
        await classGroup.deleteOne()
        res.status(200).json({message: "Classgroup successfuly removed"})
    }

    /** A class group the teacher owns, with the names of its members. */
    static async get(req: Request, res: Response){
        const classGroup = await ownedClassGroup(req, req.params.uuid)
        await classGroup.populate([
            {path: "ownedBy", select: MEMBER_FIELDS},
            {path: "students", select: MEMBER_FIELDS},
            {path: "awaitingStudents", select: MEMBER_FIELDS},
        ])
        res.status(200).json(classGroup)
    }

    /** The class groups of a student, approved and pending. */
    static async mine(req: Request, res: Response) {
        res.status(200).json({
            classGroups: await ClassGroup.find({students: req.user._id}).select("name description uuid"),
            pendingClassGroups: await ClassGroup.find({awaitingStudents: req.user._id}).select("name description uuid"),
        })
    }

    /** A student leaves a class group (or withdraws the request to join). */
    static async leave(req: Request, res: Response) {
        const result = await ClassGroup.updateOne(
            {uuid: String(req.params.uuid), $or: [{students: req.user._id}, {awaitingStudents: req.user._id}]},
            {$pull: {students: req.user._id, awaitingStudents: req.user._id}})
        if (result.matchedCount === 0) {
            throw notFound("Class group not found")
        }
        res.status(200).json({message: "Left classgroup"})
    }

    /**
     * What a student sees before joining with a link (REFACTORING_PLAN.md A15.9): the name of the
     * class group with this code, and whether the student is in it already. Nothing else of the group.
     */
    static async invite(req: Request, res: Response) {
        const classGroup = await ClassGroup.findOne({sharingCode: String(req.params.sharingCode)})
        if (!classGroup) {
            throw notFound("No class group with this code")
        }
        const among = (ids: unknown[]) => ids.some((id) => sameId(id, req.user._id))
        const state = among(classGroup.students) ? "member" : among(classGroup.awaitingStudents) ? "pending" : "new"
        res.status(200).json({name: classGroup.name, state})
    }

    /** A student asks to join a class group with its sharing code. */
    static async join(req: Request, res: Response) {
        const classGroup = await ClassGroup.findOne({sharingCode: String(req.params.sharingCode)})
        if (!classGroup) {
            throw notFound("No class group with this code")
        }
        if (classGroup.students.some((id) => sameId(id, req.user._id))) {
            return res.status(200).json({message: "Already in this class group."})
        }
        await ClassGroup.updateOne({_id: classGroup._id}, {$addToSet: {awaitingStudents: req.user._id}})
        res.status(200).json({message: "Joined classgroup awaiting approval."})
    }

    /** Approves or rejects a student who asked to join. */
    static changeApprovalStatus(approve: boolean) {
        return async (req: Request, res: Response) => {
            const classGroup = await ownedClassGroup(req, req.params.uuid)
            const student = await studentByUuid(req.params.studentUuid)
            if (!classGroup.awaitingStudents.some((id) => sameId(id, student._id))) {
                throw notFound("Student not in approval list.")
            }
            await ClassGroup.updateOne({_id: classGroup._id}, approve
                ? {$pull: {awaitingStudents: student._id}, $addToSet: {students: student._id}}
                : {$pull: {awaitingStudents: student._id}})
            res.status(200).json({message: approve ? "Successfuly approved student" : "Rejected student"})
        }
    }

    static async deleteStudent(req: Request, res: Response){
        const classGroup = await ownedClassGroup(req, req.params.uuid)
        const student = await studentByUuid(req.params.studentUuid)
        if (!classGroup.students.some((id) => sameId(id, student._id))) {
            throw notFound("Student not in classgroup.")
        }
        await ClassGroup.updateOne({_id: classGroup._id}, {$pull: {students: student._id}})
        res.status(200).json({message: "Removed student from the class group"})
    }

    /** The approved students of a class group the teacher owns. */
    static async getStudents(req: Request, res: Response) {
        res.status(200).json(await ClassGroupController.members(req, "students"))
    }

    /** The students waiting for approval in a class group the teacher owns. */
    static async getPending(req: Request, res: Response) {
        res.status(200).json(await ClassGroupController.members(req, "awaitingStudents"))
    }

    static async members(req: Request, field: "students" | "awaitingStudents") {
        const classGroup = await ownedClassGroup(req, req.params.uuid)
        await classGroup.populate({path: field, select: MEMBER_FIELDS})
        return (classGroup[field] as any[]).map((user) => ({
            uuid: user.uuid, firstname: user.firstname, lastname: user.lastname,
        }))
    }
}

export { ClassGroupController }
