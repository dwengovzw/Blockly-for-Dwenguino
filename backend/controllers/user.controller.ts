import { User } from "../models/user.model.js"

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

    async publicInfo(req, res) {
        try {
            let user = await User.findOne({uuid: req.params.uuid}).select("firstname lastname")
            return res.status(200).json(user)
        } catch (err) {
            return res.status(500).send({message: "Unable to complete request"})
        }
        

    }

}

export default UserController