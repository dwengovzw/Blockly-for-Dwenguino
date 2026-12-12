import type { Request, Response } from "express"
import { IUserDoc } from "../models/user.model.js"
import { ISavedStateDoc, SavedState, SavedTextualProgram } from "../models/saved_state.model.js"
import { emptySocialRobotDesign } from "../../shared/types/saved_state.types.js"
import { renderIdePage } from "../utils/ide_page.js"
import { badRequest, forbidden, notFound } from "../middleware/errors.js"
import { languageOrDefault } from "../../shared/constants/languages.js"
import { emptyProgramXml } from "../../shared/types/saved_state.types.js"
import { DEFAULT_BOARD, isBoardKey } from "../../shared/types/boards.js"
import { BlocklyProgramItem } from "../models/portfolio_items/blockly_program.model.js"
import { Portfolio } from "../models/portfolio.model.js"
import { PortfolioItem } from "../models/portfolio_items/portfolio_item.model.js"
import { canAccessPortfolio } from "../queries/portfolio_access.js"
import { settings } from "../config/settings.js"

/**
 * The owner may open a saved program, and so may everyone who can open a portfolio with an item
 * that holds it (an item can also hang as a child under another item of the portfolio).
 */
async function canOpenSavedState(user: IUserDoc, savedState: ISavedStateDoc): Promise<boolean> {
    if (String(savedState.user) === String(user._id)) {
        return true
    }
    // The model types savedState as the populated document; in the database it is the id.
    const holdsProgram: Record<string, unknown> = {savedState: savedState._id}
    let itemIds = (await BlocklyProgramItem.find(holdsProgram, {_id: 1}).lean()).map((item) => item._id)
    for (let depth = 0; depth < 20 && itemIds.length > 0; depth++) {
        const portfolios = await Portfolio.find({items: {$in: itemIds}}, {_id: 1}).lean()
        for (const portfolio of portfolios) {
            if (await canAccessPortfolio(user, portfolio._id)) {
                return true
            }
        }
        itemIds = (await PortfolioItem.find({children: {$in: itemIds}}, {_id: 1}).lean()).map((item) => item._id)
    }
    return false
}

/** The fields of a program the IDE sends, as stored. */
function programFields(body) {
    if (!Array.isArray(body?.cppCode ?? [])) {
        throw badRequest("cppCode must be a list of code tabs")
    }
    return {
        blocklyXml: body.blocklyXml || emptyProgramXml,
        cppCode: (body.cppCode ?? []).map(codeInfo => new SavedTextualProgram({filename: codeInfo?.filename, cppCode: codeInfo?.cppCode})),
        socialRobotXml: body.socialRobotXml || emptySocialRobotDesign,
        view: body.view,
        scenario: body.scenario,
        board: isBoardKey(body.board) ? body.board : DEFAULT_BOARD,
        savedAt: new Date(),
    }
}

class SavedStateController {

    /**
     * Saves a program of the user. The IDE depends on the answers:
     * - an update: 200, or 204 when the program no longer exists (the IDE then offers to save it anew);
     * - a new program: 302 with {redirectUrl}, the address where the IDE opens it.
     */
    static async save(req: Request, res: Response){
        const fields = programFields(req.body)
        if (req.body.uuid){
            // TODO: a program in a portfolio can also be edited by others who can open it (cfr. open route)
            const prog = await SavedState.findOneAndUpdate({uuid: String(req.body.uuid), user: req.user._id}, fields)
            if (!prog){
                return res.status(204).end()
            }
            return res.status(200).json({message: "Saved program"})
        }
        const savedProg = await new SavedState({
            ...fields,
            name: req.body.name,
            user: req.user._id,
            inPortfolio: false,
            inSavedItemList: true
        }).save()
        const langParam = req.body.lang ? `&lang=${languageOrDefault(req.body.lang)}` : ""
        return res.status(302).json({message: "Saved new program", redirectUrl: `${settings.serverUrl}/savedstates/open?uuid=${savedProg.uuid}${langParam}`})
    }

    static async updateName(req: Request, res: Response){
        if (typeof req.body?.name !== "string") {
            throw badRequest("A name is needed")
        }
        const prog = await SavedState.findOneAndUpdate({uuid: String(req.body.uuid), user: req.user._id}, {name: req.body.name})
        if (!prog) {
            throw notFound("Saved program not found")
        }
        return res.status(200).json({message: "Saved program"})
    }

    static async delete(req: Request, res: Response) {
        const prog = await SavedState.findOneAndDelete({user: req.user._id, uuid: String(req.params.uuid)})
        if (!prog) {
            throw notFound("Saved program not found")
        }
        res.status(200).json({message: "Saved program removed"})
    }

    // Get all saved items for current user that are not in a portfolio
    static async all(req: Request, res: Response){
        const savedPrograms = await SavedState.find({user: req.user._id, inPortfolio: false, inSavedItemList: true})
        res.status(200).json(savedPrograms)
    }

    static async open(req: Request, res: Response){
        const uuid = String(req.query.uuid)
        const savedState = await SavedState.findOne({uuid: uuid})
        if (!savedState){
            throw notFound("Saved program not found")
        }
        if (!await canOpenSavedState(req.user, savedState)){
            throw forbidden("You do not have access to this program")
        }
        // The owner is not needed in the page: leave it out.
        const { user: _owner, ...editorState } = savedState.toObject()
        renderIdePage({
            startblock_xml: "", // No start code in editor, this is set using the savedState
            res: res, 
            savedProgramUUID: uuid,
            editorState: editorState,
            includeEmptyProgram: false,
            loggedIn: true,
            lang: languageOrDefault(req.query.lang),
        })
    }
}

export default SavedStateController
