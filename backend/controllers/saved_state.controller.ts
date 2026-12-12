import { IUserDoc, User } from "../models/user.model.js"
import { ISavedStateDoc, SavedState, SavedTextualProgram } from "../models/saved_state.model.js"
import { emptySocialRobotDesign } from "../../shared/types/saved_state.types.js"
import { processStartBlocks } from "../routes/blockly-routes.js"
import { ISavedState, emptyProgramXml } from "../../shared/types/saved_state.types.js"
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

class SavedStateController {
    constructor(){

    }

    async save(req, res){
        let reqData = req.body
        try {
            let prog
            if (req.body.uuid){
                prog = await SavedState.findOneAndUpdate({  // TODO: take into account that a program might not be owned by the user but the user has access to it through a portfolio (cfr. open route)
                    uuid: req.body.uuid,
                    user: req.user._id
                }, {
                    blocklyXml: reqData.blocklyXml || emptyProgramXml,
                    cppCode: reqData.cppCode.map(codeInfo => new SavedTextualProgram({filename: codeInfo.filename, cppCode: codeInfo.cppCode})),
                    socialRobotXml: reqData.socialRobotXml || emptySocialRobotDesign,
                    view: reqData.view,
                    scenario: reqData.scenario,
                    board: isBoardKey(reqData.board) ? reqData.board : DEFAULT_BOARD,
                    savedAt: new Date(),
                    //name: reqData.name //TODO: Add field to frontend to change current name
                })
                if (!prog){
                    return res.status(204).send({message: "Saved program not found"})
                }
                return res.status(200).send({message: "Saved program"})
            } else {
                prog = new SavedState({
                    blocklyXml: reqData.blocklyXml || emptyProgramXml,
                    cppCode: reqData.cppCode.map(codeInfo => new SavedTextualProgram({filename: codeInfo.filename, cppCode: codeInfo.cppCode})),
                    socialRobotXml: reqData.socialRobotXml || emptySocialRobotDesign,
                    view: reqData.view,
                    scenario: reqData.scenario,
                    board: isBoardKey(reqData.board) ? reqData.board : DEFAULT_BOARD,
                    savedAt: new Date(),
                    name: reqData.name,
                    user: req.user._id,
                    inPortfolio: false,
                    inSavedItemList: true
                })
                let savedProg = await prog.save()
                const langParam = req.body.lang ? `&lang=${req.body.lang}` : ""
                return res.status(302).send({message: "Saved new program", redirectUrl: `${settings.serverUrl}/savedstates/open?uuid=${savedProg.uuid}${langParam}`})
            }
            
        } catch (err){
            return res.status(500).send({message: "Unable to retrieve user"})
        }
    }

    async updateName(req, res){
        let reqData = req.body
        try {
            await SavedState.findOneAndUpdate({
                uuid: req.body.uuid,
                user: req.user._id
            }, {
                name: reqData.name
            })
            return res.status(200).send({message: "Saved program"})
        } catch (err){
            return res.status(500).send({message: "Unable to update name"})
        }
    }


    async delete(req, res) {
        try {
            let user = req.user as IUserDoc
            await SavedState.findOneAndDelete({
                user: user._id,
                uuid: req.params.uuid
            })
            res.status(200).send({message: "Saved program removed"})
        } catch (err) {
            console.log(err)
            res.status(500).send({message: "Failed to remove saved program"})
        }
    }

    // Get all saved items for current user that are not in a portfolio
    async all(req, res){
        try{
            let user = req.user
            let savedPrograms = await SavedState.find({user: user._id, inPortfolio: false, inSavedItemList: true})
            res.status(200).json(savedPrograms)
        } catch (e){
            res.status(500).send({message: "Unable to fetch saved programs"})
        }
    }


    async open(req, res){
        let uuid = String(req.query.uuid)
        try{
            let user = req.user as IUserDoc
            let savedState = await SavedState.findOne({uuid: uuid})
            if (!savedState){
                return res.status(404).send({message: "Saved program not found"})
            }
            if (!await canOpenSavedState(user, savedState)){
                return res.status(403).send({message: "You do not have access to this program"})
            }
            // The owner is not needed in the page: leave it out.
            const { user: _owner, ...editorState } = savedState.toObject()
            processStartBlocks({
                startblock_xml: "", // No start code in editor, this is set using the savedState
                res: res, 
                savedProgramUUID: uuid,
                editorState: editorState,
                includeEmptyProgram: false,
                loggedIn: true,
            })
            
        } catch (e){
            res.status(500).send({message: "Unable to fetch saved programs"})
        }
    }
}

export default SavedStateController