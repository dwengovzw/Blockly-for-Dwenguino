import mongoose from "mongoose"
import { PopulatedDoc } from 'mongoose';
import { Document, Schema, model } from "mongoose"
import db from "../config/db.config.js"
import { IRole, RoleSchema } from './role.model.js'
import { randomUUID } from "crypto";
import { logger } from "../utils/logger.js"
import { IPortfolio } from "./portfolio.model.js"

interface IUserShared {
    uuid?: string,
    userId: string,
    platform: string,
    firstname?: string,
    lastname?: string,
    email?: string,
    emailConfirmed?: boolean,
    emailConfirmationCode?: string,
    portfolios: PopulatedDoc<IPortfolio>[] | IPortfolio[],
    birthdate?: Date,
    schoolId?: String,
    grade?: String,
    acceptedTerms?: boolean,
}

// only for data associated with the user that is only used in the frontend: nothing for now..
interface IUserFrontend extends IUserShared {

}

interface IUser extends IUserShared {
    roles?: IRole[]
}

interface IUserDoc extends IUser, Document {

}

const UserSchemaFields: Record<keyof IUser, any> = 
{
    uuid: {
        type: String,
        required: true,
        default: () => randomUUID()
    },
    userId:{
        type: String,
        required: true,
    },
    platform: {
        type: String,
        required: true,
        trim: true, 
        enum: Object.values(db.PLATFORMS)
    },
    firstname: String,
    lastname: String,
    email: {
        type: String,
        //validate: [isEmail, ""]
    },
    emailConfirmed: Boolean,
    emailConfirmationCode: String,
    portfolios: [
        {
            type: Schema.Types.ObjectId,
            ref: 'Portfolio', 
            required: true, 
            default: []
        }
    ],
    birthdate: Date,
    roles: [{
            type: RoleSchema
        }
    ],
    schoolId: String,
    grade: String,
    acceptedTerms: {
        type: Boolean,
        required: true,
        default: false
    }
}
const UserSchema = new mongoose.Schema<IUser>(UserSchemaFields)
// One account per login: the controllers look users up by platform and userId.
UserSchema.index({ platform: 1, userId: 1 }, { unique: true })
UserSchema.index({ uuid: 1 })
const User = mongoose.model<IUser>('User', UserSchema)
// Mongoose builds the indexes when the app starts. The unique index cannot be built while two
// accounts share a platform and userId (two logins at the same moment could make them).
User.on('index', (error) => {
    if (error) {
        logger.error("The index on users could not be built. Look for accounts with the same platform and userId:",
            "db.users.aggregate([{$group: {_id: {platform: '$platform', userId: '$userId'}, n: {$sum: 1}}}, {$match: {n: {$gt: 1}}}])",
            String(error))
    }
})



export { User, type IUser, type IUserFrontend, type IUserShared, type IUserDoc} 