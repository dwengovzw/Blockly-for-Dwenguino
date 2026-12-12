import type { Request, Response } from "express"
import type { Types } from "mongoose"
import { User, type IUserDoc } from "../models/user.model.js"
import { ClassGroup } from "../models/class_group.model.js"
import { StudentTeam } from "../models/student_team.model.js"
import { notFound } from "../middleware/errors.js"
import type { Body } from "../validation/validate.js"
import type { profileBody } from "../validation/schemas.js"

/** True when the two users are the same, or share a class group or a student team. */
async function sharesAGroup(a: Types.ObjectId, b: Types.ObjectId): Promise<boolean> {
    if (String(a) === String(b)) {
        return true
    }
    const member = (id: Types.ObjectId) => [{students: id}, {awaitingStudents: id}]
    return Boolean(
        await ClassGroup.exists({ownedBy: a, $or: member(b)})
        || await ClassGroup.exists({ownedBy: b, $or: member(a)})
        || await StudentTeam.exists({students: {$all: [a, b]}}))
}

/** What the dashboard shows of the logged-in user. */
const userInfo = (user: IUserDoc) => ({
    loggedIn: true,
    firstname: user.firstname,
    lastname: user.lastname,
    email: user.email,
    birthdate: user.birthdate,
    roles: user.roles,
    platform: user.platform,
    acceptedTerms: user.acceptedTerms,
})

class UserController {

    static async getInfo(req: Request, res: Response){
        res.status(200).json(userInfo(req.user))
    }

    /** Changes the user's own profile (the fields the request has). Roles cannot be changed here. */
    static async putInfo(req: Request, res: Response) {
        const info: Body<typeof profileBody> = req.body
        const user = req.user
        for (const field of ["email", "firstname", "lastname", "acceptedTerms"] as const) {
            if (info[field] !== undefined) {
                user.set(field, info[field] ?? undefined)
            }
        }
        if (info.birthdate !== undefined) {
            user.birthdate = info.birthdate ? new Date(info.birthdate) : undefined
        }
        await user.save();
        res.status(200).json(userInfo(user))
    }

    /**
     * The name of another user, for users who share a class group (teacher and student, either
     * way) or a student team. 404 for everyone else, so no one learns which uuids exist.
     */
    static async publicInfo(req: Request, res: Response) {
        const user = await User.findOne({uuid: String(req.params.uuid)}).select("firstname lastname uuid")
        if (!user || !await sharesAGroup(req.user._id, user._id)) {
            throw notFound("User not found")
        }
        res.status(200).json({firstname: user.firstname, lastname: user.lastname, uuid: user.uuid})
    }
}

export default UserController
