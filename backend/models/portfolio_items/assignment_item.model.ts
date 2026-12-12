import { Document, Schema, Model } from "mongoose"
import { IPortfolioItem, PortfolioItem } from "./portfolio_item.model.js"
import { PopulatedDoc } from 'mongoose';
import { IUser } from "../user.model.js";

interface IAssignmentItemExtraFields {
    ownedBy: PopulatedDoc<IUser>
}
interface IAssignmentItem extends IPortfolioItem, IAssignmentItemExtraFields {}
const AssignmentSchemaFields: Record<keyof IAssignmentItemExtraFields, any> = {
    ownedBy: {
        type: Schema.Types.ObjectId,
        ref: 'User'
    }
}

/** The schema of an assignment item type: the shared fields plus the type's own (a copy, so types don't share fields). */
let AssignmentItemSchema = (props?: Record<string, unknown>) => {
    return new Schema({ ...AssignmentSchemaFields, ...props })
}

export {
    type IAssignmentItem,
    AssignmentItemSchema
}