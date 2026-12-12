import { Schema, model, Types } from "mongoose"
import { IUser, User } from "./user.model.js"
import { IPortfolio } from "./portfolio.model.js"
import { randomUUID } from "crypto";
import { PopulatedDoc } from 'mongoose';
import { Portfolio } from "./portfolio.model.js"
interface IStudentTeam {
    uuid?: string,
    students: PopulatedDoc<IUser>[],
    portfolio: PopulatedDoc<IPortfolio>
}
const StudentTeamFields: Record<keyof IStudentTeam, any> = {
    uuid: {
        type: String,
        required: true,
        default: () => randomUUID()
    },
    students: [
        {
            type: Schema.Types.ObjectId,
            ref: 'User'
        }
    ],
    portfolio: {
        type: Schema.Types.ObjectId,
        ref: 'Portfolio'
    }
}
const StudentTeamSchema = new Schema<IStudentTeam>(StudentTeamFields)
StudentTeamSchema.index({ uuid: 1 })

/**
 * When a student team is deleted, a portfolio with items goes to each student in the team (it
 * stays theirs); an empty one is deleted.
 */
StudentTeamSchema.pre("deleteOne", {document:true, query: false}, async function() {
    const portfolio = await Portfolio.findById(this.portfolio, {items: 1}).lean()
    if (!portfolio) {
        return
    }
    if ((portfolio.items ?? []).length > 0) {
        await User.updateMany({_id: {$in: this.students}}, {$addToSet: {portfolios: portfolio._id}})
    } else {
        await Portfolio.deleteOne({_id: portfolio._id})
    }
})

const StudentTeam = model<IStudentTeam>('StudentTeam', StudentTeamSchema)





export {
    type IStudentTeam,
    StudentTeam
}