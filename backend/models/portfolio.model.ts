import { Schema, model } from "mongoose"
import { randomUUID } from "crypto";
import { IPortfolioItem } from "./portfolio_items/portfolio_item.model.js";
import { PopulatedDoc } from 'mongoose';
import { IUser } from "./user.model.js";

interface INewPortfolio {
    created: Date,
    lastEdited: Date,
    name: string,
    description?: string,
    sharedWith?: PopulatedDoc<IUser>[] | IUser[],
    isPublic: boolean,
    folder?: string,
    items: PopulatedDoc<IPortfolioItem>[] | IPortfolioItem[]
}

interface IPortfolio extends INewPortfolio {
    uuid: string,
}
const PortfolioFields: Record<keyof IPortfolio, any> = {
    uuid: {
        type: String,
        required: true,
        default: () => randomUUID()
    },
    created: {
        type: Date,
        required: true,
        default: new Date()
    },
    lastEdited: {
        type: Date,
        required: true,
        default: new Date()
    },
    name: {
        type: String,
        required: true
    },
    description: String,
    sharedWith:[
        {
            type: Schema.Types.ObjectId,
            ref: 'User'
        }
    ],
    isPublic: {
        type: Boolean,
        required: true,
        default: false
    },
    folder: {
        type: String
    },
    items: [
        {
            type: Schema.Types.ObjectId,
            ref: 'PortfolioItem'
        }
    ]
}
const PortfolioSchema = new Schema<IPortfolio>(PortfolioFields)
PortfolioSchema.index({ uuid: 1 })
const Portfolio = model<IPortfolio>('Portfolio', PortfolioSchema)

export {
    type IPortfolio,
    Portfolio,
    type INewPortfolio
}