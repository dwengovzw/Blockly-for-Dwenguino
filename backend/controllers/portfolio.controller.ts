import type { NextFunction, Request, Response } from "express";
import { Types, type HydratedDocument } from "mongoose";
import { Portfolio } from "../models/portfolio.model.js"
import { PortfolioItem, type IPortfolioItem } from "../models/portfolio_items/portfolio_item.model.js";
import { TextItem } from "../models/portfolio_items/text_item.model.js";
import { getAllPortfoliosOwnedByUser, getAllPortfoliosSharedWithUser } from "../queries/aggregation.js";
import { canAccessPortfolio, itemIdsInPortfolio } from "../queries/portfolio_access.js";
import { ITEMTYPES, getAllowedItemsForRoles } from "../../shared/constants/itemtypes.config.js";
import { BlocklyProgSequenceItem } from "../models/portfolio_items/blockly_programming_sequence.model.js";
import { SocialRobotDesignItem } from "../models/portfolio_items/social_robot_design_item.model.js";
import { AnnotatedDrawingItem } from "../models/portfolio_items/annotated_drawing.model.js";
import { BlocklyProgramItem } from "../models/portfolio_items/blockly_program.model.js";
import { SavedState } from "../models/saved_state.model.js";
import { badRequest, forbidden, notFound } from "../middleware/errors.js";

// Fields a client may set on an item. The others (uuid, _id, the type, the saved program, the
// owner) are set by the server.
const EDITABLE_ITEM_FIELDS = [
    "name", "displayInformation", "needsTeacherAttention", "needsStudentAttention",
    "mdText", "socialRobotDesignXml", "annotations", "eventSequence",
];

type ItemDocument = HydratedDocument<IPortfolioItem>;

/** The id of a child as the client sends it: an id, or an item object with its _id. */
function childId(child: unknown): string | undefined {
    const id = typeof child === "object" && child !== null ? (child as { _id?: unknown })._id : child;
    return typeof id === "string" && Types.ObjectId.isValid(id) ? id : undefined;
}

/**
 * Copies the editable fields of the body onto the item. Children must be items of the same
 * portfolio: an item of another portfolio would be shown to everyone who can open this one.
 */
async function applyItemFields(item: ItemDocument, body: Record<string, unknown>, portfolioId: Types.ObjectId) {
    for (const field of EDITABLE_ITEM_FIELDS) {
        if (body[field] !== undefined) {
            item.set(field, body[field]);
        }
    }
    if (Array.isArray(body.children)) {
        const allowed = new Set((await itemIdsInPortfolio(portfolioId)).map(String));
        item.set("children", body.children.map(childId).filter((id) => id && allowed.has(id) && id !== String(item._id)));
    }
}

/** Only the names of the users a portfolio is shared with. */
const SHARED_WITH_FIELDS = "firstname lastname uuid";

/** An item of the portfolio in res.locals (children of children included); 404 otherwise. */
async function itemOfPortfolio(res: Response, itemUuid: unknown) {
    const itemIds = await itemIdsInPortfolio(res.locals.portfolio._id)
    const item = await PortfolioItem.findOne({uuid: String(itemUuid), _id: {$in: itemIds}})
    if (!item) {
        throw notFound("Item not found.")
    }
    return item
}

class PortfolioController {

    static async mine(req: Request, res: Response) {
        res.status(200).json(await getAllPortfoliosOwnedByUser(req.user._id))
    }

    static async sharedWithMe(req: Request, res: Response) {
        res.status(200).json(await getAllPortfoliosSharedWithUser(req.user._id))
    }

    static async get(req: Request, res: Response) {
        const portfolio = await Portfolio.findById(res.locals.portfolio._id, { __v: 0 })
            .populate({path: "items", populate: [
                {path: "children"},
                {path: "savedState", strictPopulate: false, model: "SavedState", select: "-user"},
            ]})
            .populate("sharedWith", SHARED_WITH_FIELDS)
        if (!portfolio){
            throw notFound("Portfolio not found.")
        }
        res.status(200).json(portfolio)
    }

    /** Puts the portfolio in res.locals.portfolio when the user may open it: 404 or 403 otherwise. */
    static async checkIfUserHasAccessToPortfolio(req: Request, res: Response, next: NextFunction) {
        const portfolio = await Portfolio.findOne({uuid: String(req.params.uuid)})
        if (!portfolio){
            throw notFound("Portfolio not found.")
        }
        if (!await canAccessPortfolio(req.user, portfolio._id)){
            throw forbidden("User does not have access to the portfolio.")
        }
        res.locals.portfolio = portfolio
        next()
    }

    static async checkIfUserCanCreateItemType(req: Request, res: Response, next: NextFunction) {
        const allowedItemTypes = getAllowedItemsForRoles((req.user.roles ?? []).map(role => role.name))
        if (!allowedItemTypes.includes(req.body?.__t)){
            throw forbidden("User does not have access to create this item.")
        }
        next()
    }

    static async createItem(req: Request, res: Response) {
        const portfolio = res.locals.portfolio
        let item: ItemDocument
        // TODO: Add other item types + rethink this. Maybe use a factory pattern?
        if (req.body.__t === ITEMTYPES.AnnotatedDrawing){
            item = new AnnotatedDrawingItem()
        } else if (req.body.__t === ITEMTYPES.TextItem) {
            item = new TextItem()
        } else if (req.body.__t === ITEMTYPES.SocialRobotDesignItem){
            item = new SocialRobotDesignItem()
        } else if (req.body.__t === ITEMTYPES.BlocklyProgSequenceItem) {
            item = new BlocklyProgSequenceItem()
        } else if (req.body.__t === ITEMTYPES.BlocklyProgram) {
            const newSavedState = new SavedState()
            newSavedState.name = "New program"
            newSavedState.savedAt = new Date()
            newSavedState.user = req.user._id
            newSavedState.inPortfolio = true
            newSavedState.inSavedItemList = false
            await newSavedState.save()
            item = new BlocklyProgramItem({ savedState: newSavedState._id })
        } else {
            throw badRequest("Item type not found.")
        }
        await applyItemFields(item, req.body, portfolio._id)
        item = await item.save()
        item = await item.populate({path: "children"})
        if (req.body.__t === ITEMTYPES.BlocklyProgram){
            item = await item.populate({path: "savedState", model: "SavedState", select: "-user"})
        }
        portfolio.items.push(item._id)
        portfolio.lastEdited = new Date()
        await portfolio.save()
        res.status(200).json(item)
    }

    /** Saves an item of the portfolio in the URL. */
    static async saveItem(req: Request, res: Response) {
        const portfolio = res.locals.portfolio
        let item = await itemOfPortfolio(res, req.body?.uuid)
        await applyItemFields(item, req.body, portfolio._id)
        item = await item.save()
        item = await item.populate([
            {path: "children"},
            {path: "savedState", strictPopulate: false, model: "SavedState", select: "-user"},
        ])
        await Portfolio.updateOne({_id: portfolio._id}, {lastEdited: new Date()})
        res.status(200).json(item)
    }

    /** Deletes an item of the portfolio in the URL. */
    static async deleteItem(req: Request, res: Response) {
        const item = await itemOfPortfolio(res, req.params.itemUUID)
        // Remove the item from every portfolio and every item that holds it, then the item itself.
        await Portfolio.updateMany({items: item._id}, {$pull: {items: item._id}})
        await PortfolioItem.updateMany({children: item._id}, {$pull: {children: item._id}})
        await item.deleteOne()
        res.status(200).json({message: "Item deleted."})
    }
}

export { PortfolioController }
