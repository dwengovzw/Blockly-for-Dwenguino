import { Document, Schema, Model } from "mongoose"
import { IPortfolioItem, PortfolioItem } from "./portfolio_item.model.js"
interface ISolutionItemExtraFields {
}
interface ISolutionItem extends IPortfolioItem, ISolutionItemExtraFields {}
const SolutionSchemaFields: Record<keyof ISolutionItemExtraFields, any> = {
    
}

/** The schema of a solution item type: the shared fields plus the type's own (a copy, so types don't share fields). */
let SolutionItemSchema = (props?: Record<string, unknown>) => {
    return new Schema({ ...SolutionSchemaFields, ...props });
}

export {
    type ISolutionItem,
    SolutionItemSchema
}