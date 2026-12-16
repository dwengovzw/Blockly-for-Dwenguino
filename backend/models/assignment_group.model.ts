import { Schema, model, Types } from "mongoose"
import { HandIn } from "./hand_in.model.js"
import { IStudentTeam, StudentTeam } from "./student_team.model.js"
import { IClassGroup } from "./class_group.model.js"
import { randomUUID } from "crypto";
import { PopulatedDoc } from 'mongoose';

interface IAssignmentGroup {
    uuid?: string,
    name: string,
    description?: string,
    starred?: boolean,
    studentTeams: PopulatedDoc<IStudentTeam>[],
    inClassGroup: PopulatedDoc<IClassGroup>,
    /** Until when the pupils hand in (A15.10); none: no deadline. Later work is marked late. */
    deadline?: Date | null,
    /** The teacher's project every pupil starts from; none: an empty project. */
    starter?: Types.ObjectId | null,
}
const AssignmentGroupFields: Record<keyof IAssignmentGroup, any> = {
    uuid: {
        type: String,
        required: true,
        default: () => randomUUID()
    },
    name: {
        type: String,
        required: true
    },
    description: String,
    starred: {
        type: Boolean,
        default: false
    },
    studentTeams: [
        {
            type: Schema.Types.ObjectId,
            ref: 'StudentTeam'
        }
    ],
    inClassGroup: {
        type: Schema.Types.ObjectId,
        ref: 'ClassGroup'
    },
    deadline: Date,
    starter: {
        type: Schema.Types.ObjectId,
        ref: 'SavedState'
    }
}
const AssignmentGroupSchema = new Schema<IAssignmentGroup>(AssignmentGroupFields)
AssignmentGroupSchema.index({ uuid: 1 })

/**
 * Delete the student teams in this assignment group, one by one, so each team's own hook runs,
 * and what was handed in for it. The pupils keep their own projects.
 */
AssignmentGroupSchema.pre('deleteOne', {document:true, query: false}, async function() {
    await HandIn.deleteMany({assignment: this._id})
    for (const teamId of this.studentTeams) {
        const team = await StudentTeam.findById(teamId)
        if (team) await team.deleteOne()
    }
})

const AssignmentGroup = model<IAssignmentGroup>('AssignmentGroup', AssignmentGroupSchema)




export  {
    type IAssignmentGroup,
    AssignmentGroup
}