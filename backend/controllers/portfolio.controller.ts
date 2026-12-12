import { Types } from "mongoose";
import { Portfolio } from "../models/portfolio.model.js"
import { PortfolioItem } from "../models/portfolio_items/portfolio_item.model.js";
import { TextItem } from "../models/portfolio_items/text_item.model.js";
import { getAllPortfoliosOwnedByUser, getAllPortfoliosSharedWithUser } from "../queries/aggregation.js";
import { canAccessPortfolio, itemIdsInPortfolio } from "../queries/portfolio_access.js";
import { ITEMTYPES, getAllowedItemsForRoles } from "../../shared/constants/itemtypes.config.js";
import { BlocklyProgSequenceItem } from "../models/portfolio_items/blockly_programming_sequence.model.js";
import { SocialRobotDesignItem } from "../models/portfolio_items/social_robot_design_item.model.js";
import { AnnotatedDrawingItem } from "../models/portfolio_items/annotated_drawing.model.js";
import { BlocklyProgramItem } from "../models/portfolio_items/blockly_program.model.js";
import { SavedState } from "../models/saved_state.model.js";

// Fields a client may set on an item. The others (uuid, _id, the type, the saved program, the
// owner) are set by the server.
const EDITABLE_ITEM_FIELDS = [
    "name", "displayInformation", "needsTeacherAttention", "needsStudentAttention",
    "mdText", "socialRobotDesignXml", "annotations", "eventSequence",
];

/** The id of a child as the client sends it: an id, or an item object with its _id. */
function childId(child: unknown): string | undefined {
    const id = typeof child === "object" && child !== null ? (child as { _id?: unknown })._id : child;
    return typeof id === "string" && Types.ObjectId.isValid(id) ? id : undefined;
}

/**
 * Copies the editable fields of the body onto the item. Children must be items of the same
 * portfolio: an item of another portfolio would be shown to everyone who can open this one.
 */
async function applyItemFields(item, body, portfolioId: Types.ObjectId) {
    for (const field of EDITABLE_ITEM_FIELDS) {
        if (body[field] !== undefined) {
            item[field] = body[field];
        }
    }
    if (Array.isArray(body.children)) {
        const allowed = new Set((await itemIdsInPortfolio(portfolioId)).map(String));
        item.children = body.children.map(childId).filter((id) => id && allowed.has(id) && id !== String(item._id));
    }
}

/** Only the names of the users a portfolio is shared with. */
const SHARED_WITH_FIELDS = "firstname lastname uuid";

class PortfolioController {

    mine = async (req, res) => {
        try{
            const portfolios = await getAllPortfoliosOwnedByUser(req.user._id)
            res.status(200).send(portfolios)
        } catch (e) {
            res.status(500).send({message: "Error requesting portfolios."})
        }
    }

    sharedWithMe = async (req, res) => {
        try {
            const portfolios = await getAllPortfoliosSharedWithUser(req.user._id)
            res.status(200).send(portfolios)
        } catch (e) {
            res.status(500).send({message: "Error requesting portfolios."})
        }
    }

    get = async (req, res) => {
        try {
            let portfolio = await Portfolio.findById(res.locals.portfolio._id, { __v: 0 })
                .populate({path: "items", populate: [
                    {path: "children"},
                    {path: "savedState", strictPopulate: false, model: "SavedState", select: "-user"},
                ]})
                .populate("sharedWith", SHARED_WITH_FIELDS)
            if (!portfolio){
                res.status(404).send({message: "Portfolio not found."})
                return
            }
            res.status(200).send(portfolio)
        } catch (e) {
            res.status(500).send({message: "Error requesting portfolio."})
        }
    }

    /** Puts the portfolio in res.locals.portfolio when the user may open it: 404 or 403 otherwise. */
    checkIfUserHasAccessToPortfolio = async (req, res, next) => {
        try {
            const portfolio = await Portfolio.findOne({uuid: String(req.params.uuid)})
            if (!portfolio){
                res.status(404).send({message: "Portfolio not found."})
                return
            }
            if (!await canAccessPortfolio(req.user, portfolio._id)){
                res.status(403).send({message: "User does not have access to the portfolio."})
                return
            }
            res.locals.portfolio = portfolio
            next()
        } catch (e) {
            res.status(500).send({message: "Error checking if user owns portfolio."})
        }
    }

    checkIfUserCanCreateItemType = async (req, res, next) => {
        try {
            const allowedItemTypes = getAllowedItemsForRoles(req.user.roles.map(role => role.name))
            if (!allowedItemTypes.includes(req.body.__t)){
                res.status(403).send({message: "User does not have access to create this item."})
                return
            }
            next()
        } catch (e) {
            res.status(500).send({message: "Error checking if user can create item."})
        }
    }

    createItem = async (req, res) => {
        try {
            const portfolio = res.locals.portfolio
            let item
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
                item = new BlocklyProgramItem()
                item.savedState = newSavedState._id
            } else {
                res.status(400).send({message: "Item type not found."})
                return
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
            res.status(200).send(item)
        } catch (e) {
            res.status(500).send({message: "Error creating item."})
        }
    }

    /** Saves an item of the portfolio in the URL. */
    saveItem = async (req, res) => {
        try {
            const portfolio = res.locals.portfolio
            const itemIds = await itemIdsInPortfolio(portfolio._id)
            let item = await PortfolioItem.findOne({uuid: String(req.body.uuid), _id: {$in: itemIds}})
            if (!item){
                res.status(404).send({message: "Item not found."})
                return
            }
            await applyItemFields(item, req.body, portfolio._id)
            item = await item.save()
            item = await item.populate([
                {path: "children"},
                {path: "savedState", strictPopulate: false, model: "SavedState", select: "-user"},
            ])
            await Portfolio.updateOne({_id: portfolio._id}, {lastEdited: new Date()})
            res.status(200).send(item)
        } catch (e) {
            res.status(500).send({message: "Error saving item."})
        }
    }

    /** Deletes an item of the portfolio in the URL. */
    deleteItem = async (req, res) => {
        try {
            const portfolio = res.locals.portfolio
            const itemIds = await itemIdsInPortfolio(portfolio._id)
            let item = await PortfolioItem.findOne({uuid: String(req.params.itemUUID), _id: {$in: itemIds}})
            if (!item){
                res.status(404).send({message: "Item not found."})
                return
            }
            // Remove the item from the items array of all portfolios that have this item
            await Portfolio.updateMany(
                {items: {$in: [item._id]}},
                {$pull: {items: item._id}}
            )
            // Remove the item from the children array of all items that have this item as a child
            await PortfolioItem.updateMany(
                {children: {$in: [item._id]}},
                {$pull: {children: item._id}}
            )
            // Remove the item from the database
            await item.deleteOne()
            res.status(200).send({message: "Item deleted."})
        } catch (e) {
            res.status(500).send({message: "Error deleting item."})
        }
    }
}

export { PortfolioController }
