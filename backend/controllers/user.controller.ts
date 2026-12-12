import { User } from "../models/user.model.js"
import { ClassGroup } from "../models/class_group.model.js"
import { StudentTeam } from "../models/student_team.model.js"

/** True when the two users are the same, or share a class group or a student team. */
async function sharesAGroup(a, b): Promise<boolean> {
    if (String(a) === String(b)) {
        return true
    }
    const member = (id) => [{students: id}, {awaitingStudents: id}]
    return Boolean(
        await ClassGroup.exists({ownedBy: a, $or: member(b)})
        || await ClassGroup.exists({ownedBy: b, $or: member(a)})
        || await StudentTeam.exists({students: {$all: [a, b]}}))
}

class UserController {
    constructor(){

    }

    async getInfo(req, res){
        let userId = req.userId
        let platform = req.platform
        if (userId && platform){
            try {
                let user = await User.findOne({
                    platform: platform,
                    userId: userId
                })
                let userInfo = {
                    loggedIn: true,
                    firstname: user.firstname,
                    lastname: user.lastname,
                    email: user.email,
                    birthdate: user.birthdate,
                    roles: user.roles,
                    platform: user.platform,
                    acceptedTerms: user.acceptedTerms,
                }
                return res.status(200).json(userInfo)
            } catch (err){
                return res.status(500).send({message: "Unable to retrieve user"})
            }
        } else {
            return res.status(500).send({message: "Cannot get user info"})
        }
        
    }

    async putInfo(req, res) {
        let info = req.body
        let userId = req.userId
        let platform = req.platform
        if (userId && platform){
            try {
                let user = await User.findOne({
                        platform: platform,
                        userId: userId
                })
                if (!user) {
                    return res.status(404).send({message: "User not found"})
                }
                user.email = info.email
                user.firstname = info.firstname
                user.lastname = info.lastname
                user.acceptedTerms = info.acceptedTerms
                if (info.birthdate){
                    user.birthdate = new Date(info.birthdate)
                }
                //user.roles = info.roles.map(role => new Role({name: role})) // Do not allow users to change their own role.
                let userInfo = {
                    loggedIn: true,
                    firstname: user.firstname,
                    lastname: user.lastname,
                    email: user.email,
                    birthdate: user.birthdate,
                    roles: user.roles,
                    platform: user.platform,
                    acceptedTerms: user.acceptedTerms,
                }
                await user.save();
                return res.status(200).json(userInfo)
            } catch (err) {
                return res.status(500).send({message: "Unable to complete request"})
            }
        }
        return res.status(401).send({message: "You are not logged in"})
    }

    /**
     * The name of another user, for users who share a class group (teacher and student, either
     * way) or a student team. 404 for everyone else, so no one learns which uuids exist.
     */
    async publicInfo(req, res) {
        try {
            let user = await User.findOne({uuid: String(req.params.uuid)}).select("firstname lastname uuid")
            if (!user || !await sharesAGroup(req.user._id, user._id)) {
                return res.status(404).send({message: "User not found"})
            }
            return res.status(200).json({firstname: user.firstname, lastname: user.lastname, uuid: user.uuid})
        } catch (err) {
            return res.status(500).send({message: "Unable to complete request"})
        }
    }

}

export default UserController