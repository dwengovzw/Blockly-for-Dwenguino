import { Document, Schema, model } from "mongoose"
import { IUser } from "./user.model.js";
import { PopulatedDoc } from 'mongoose';

interface ILogItem {
    timestamp: Date,
    userId?: PopulatedDoc<IUser>,
    sessionId?: string,
    activityId?: number,
    eventName: string,
    data?: string,
    forSavedProgramUUID?: string,
    functionalVector?: [],
}
const LogSchemaFields: Record<keyof ILogItem, any> = {
    timestamp: {
        type: Date,
        required: true
    },
    userId: {
        type: Schema.Types.ObjectId,
        required: false,
        ref: 'User'
    },
    sessionId: {
        type: String,
        required: false
    },
    activityId: { // TODO rename or reimplement
        type: Number,
        required: false
    },
    eventName: {
        type: String,
        required: true
    },
    data: { 
        type: String,
        required: false
    },
    forSavedProgramUUID: {
        type: String,
        required: false
    },
    functionalVector: {
        type: Array,
        required: false
    }
}

// Setup schema
const LogItemSchema = new Schema<ILogItem>(LogSchemaFields);
// For queries by time and, when a TTL is chosen (REFACTORING_PLAN.md A6), for removing old logs.
LogItemSchema.index({ timestamp: 1 });
// For exporting and deleting a user's logs.
LogItemSchema.index({ userId: 1 });
const LogItem = model<ILogItem>('loggings', LogItemSchema);

let getLogItem = function (callback, limit) {
    LogItem.find(callback).limit(limit);
}

export { getLogItem, type ILogItem, LogSchemaFields, LogItemSchema }

export default LogItem;