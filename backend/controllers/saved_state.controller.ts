import { IUserDoc, User } from "../models/user.model.js"
import { ISavedStateDoc, SavedState, SavedTextualProgram } from "../models/saved_state.model.js"
import { emptySocialRobotDesign } from "../../shared/types/saved_state.types.js"
import { processStartBlocks } from "../routes/blockly-routes.js"
import { ISavedState, emptyProgramXml } from "../../shared/types/saved_state.types.js"
import { DEFAULT_BOARD, isBoardKey } from "../../shared/types/boards.js"
import { BlocklyProgramItem } from "../models/portfolio_items/blockly_program.model.js"
import { getAllPortfoliosOwnedByUser, getAllPortfoliosSharedWithUser } from "../queries/aggregation.js"
import { PopulatedDoc } from "mongoose"
import { settings } from "../config/settings.js"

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
        let uuid = req.query.uuid
        try{
            let user = req.user as IUserDoc
            let savedState = await SavedState.findOne({uuid: uuid}).populate<IUserDoc>({path: "user", model: "User"})
            const portfoliosOwnedByUser = await getAllPortfoliosOwnedByUser(user._id.toString())
            const portfoliosSharedWithUser = await getAllPortfoliosSharedWithUser(user._id.toString())
            const portfoliosWithAllowedAccess = [...portfoliosOwnedByUser, ...portfoliosSharedWithUser]//.map(p => p.items).flat().map(i => i._id)
            const portfolioItemIdsWithAllowedAccess = portfoliosWithAllowedAccess.map(p => p.items).flat().map(i => i._id)
            const portfolioItemsSavedProgramIdsWithAllowedAccess = (await BlocklyProgramItem.find({_id: {$in: portfolioItemIdsWithAllowedAccess}})
                .populate<{savedState: ISavedStateDoc}>({path: "savedState", model: "SavedState"}))
                .map(i => (i.savedState as ISavedStateDoc)._id)
            
            const isOwner = (savedState.user as IUserDoc)._id.equals(user._id)
            const hasPortfolioAccess = portfolioItemsSavedProgramIdsWithAllowedAccess.includes(savedState._id)
            const hasAccess = isOwner || hasPortfolioAccess
            
            if (!hasAccess){
                return res.status(401).send({message: "You do not have access to this program"})
            }
            // The populated owner (name, email, ...) is not needed in the page: leave it out.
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