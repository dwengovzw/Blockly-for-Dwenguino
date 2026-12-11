import { Schema, Model } from "mongoose"
import { PortfolioItem } from "./portfolio_item.model.js"
import { ISolutionItem, SolutionItemSchema } from "./solution_item.model.js"
import { ITEMTYPES } from "../../../shared/constants/itemtypes.config.js"

interface IMCAnswerItemExtraFields {
    selectedAnswer: number
}
interface IMCAnswerItem extends ISolutionItem, IMCAnswerItemExtraFields {}
const MCAnswerItemSchemaFields: Record<keyof IMCAnswerItemExtraFields, any> = {
    selectedAnswer: {
        type: Number,
        required: true
    }
}
const MCAnswerItemSchema = SolutionItemSchema(MCAnswerItemSchemaFields)
interface IMCAnswerItemModel extends Model<IMCAnswerItem>{}
const MCAnswerItem = PortfolioItem.discriminator<IMCAnswerItem, IMCAnswerItemModel>(ITEMTYPES.MCAnswerItem, MCAnswerItemSchema)

export {
    type IMCAnswerItem,
    MCAnswerItem
}