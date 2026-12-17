import type { Request, Response } from "express"
import { randomBytes, randomUUID } from "crypto"
import { IUserDoc } from "../models/user.model.js"
import { ISavedStateDoc, SavedState, SavedTextualProgram } from "../models/saved_state.model.js"
import { emptySocialRobotDesign } from "../../shared/types/saved_state.types.js"
import { renderIdePage } from "../utils/ide_page.js"
import { forbidden, notFound } from "../middleware/errors.js"
import type { Body } from "../validation/validate.js"
import type { saveProgramBody, shareProgramBody } from "../validation/schemas.js"
import { languageOrDefault } from "../../shared/constants/languages.js"
import { emptyProgramXml } from "../../shared/types/saved_state.types.js"
import { DEFAULT_BOARD, isBoardKey } from "../../shared/types/boards.js"
import { BlocklyProgramItem } from "../models/portfolio_items/blockly_program.model.js"
import { Portfolio } from "../models/portfolio.model.js"
import { PortfolioItem } from "../models/portfolio_items/portfolio_item.model.js"
import { canAccessPortfolio } from "../queries/portfolio_access.js"
import { settings } from "../config/settings.js"
import { validFixedParts } from "../../shared/types/fixed_parts.js"
import { validChecks } from "../../shared/types/project_checks.js"
import { starterCopyOfProject } from "../utils/project_copy.js"
import { assignmentOfProject } from "./assignment_work.controller.js"
import { ProjectVersion } from "../models/project_version.model.js"
import { keepVersion, versionsOf } from "../utils/project_versions.js"
import { versionSize, type VersionList, type VersionShown } from "../../shared/types/project_version.js"
import { logger } from "../utils/logger.js"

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

/** The address of a share link (A15.5). */
const shareUrl = (shareId: string) => `${settings.serverUrl}/savedstates/shared/${shareId}`

/** The page of a share link that does not work (any more). Other languages read the English one. */
const SHARE_GONE: Record<string, {title: string, text: string, action: string}> = {
    en: {
        title: "This link no longer works",
        text: "The project behind this link is no longer shared, or the link is not complete. Ask who gave it to you for a new one.",
        action: "Start an empty project",
    },
    nl: {
        title: "Deze link werkt niet meer",
        text: "Het project achter deze link wordt niet meer gedeeld, of de link is niet volledig. Vraag een nieuwe link aan wie hem je gaf.",
        action: "Een leeg project starten",
    },
}

/** The form of a share link's code: 18 random bytes, as base64url. */
const SHARE_ID = /^[A-Za-z0-9_-]{24}$/

/** The fields of a program the IDE sends (checked by saveProgramBody), as stored. */
function programFields(body: Body<typeof saveProgramBody>) {
    return {
        blocklyXml: body.blocklyXml || emptyProgramXml,
        cppCode: body.cppCode.map(codeInfo => new SavedTextualProgram({filename: codeInfo.filename, cppCode: codeInfo.cppCode})),
        socialRobotXml: body.socialRobotXml || emptySocialRobotDesign,
        view: body.view,
        scenario: body.scenario,
        board: isBoardKey(body.board) ? body.board : DEFAULT_BOARD,
        // An IDE page of before A11.5 sends none: an update then keeps what the program has.
        ...(body.scenarioSettings ? {scenarioSettings: body.scenarioSettings} : {}),
        // What is fixed (A15.6): a copy of a starter project sends it; null takes it away.
        ...(body.fixed !== undefined ? {fixed: validFixedParts(body.fixed)} : {}),
        // The automatic checks (A15.16); null takes them away.
        ...(body.checks !== undefined ? {checks: validChecks(body.checks)} : {}),
        // The same for an IDE page of before A12.4, which sends no documents.
        ...(body.scenarioDocuments ? {scenarioDocuments: body.scenarioDocuments} : {}),
        savedAt: new Date(),
    }
}

class SavedStateController {

    /**
     * Saves a program of the user. The IDE depends on the answers:
     * - an update: 200 with {revision}, or 204 when the program no longer exists (the IDE then
     *   offers to save it anew). A program of someone else gives 403: the IDE saves a copy instead
     *   (it opens such a program with ownProgram false). With baseRevision, the update is only done
     *   when that is still the program's revision; else 409 with the {revision} and {savedAt} the
     *   account has: another window or device saved in between, and the IDE asks the user;
     * - a new program: 302 with {redirectUrl}, the address where the IDE opens it.
     */
    static async save(req: Request, res: Response){
        const fields = programFields(req.body)
        if (req.body.uuid){
            const uuid = String(req.body.uuid)
            const revision: string = req.body.revision || randomUUID()
            const baseRevision: string | undefined = req.body.baseRevision
            const filter: Record<string, unknown> = {uuid, user: req.user._id}
            if (baseRevision !== undefined) {
                // A program of before A11.4 has no revision: that counts as "".
                filter.revision = baseRevision === "" ? {$in: ["", null]} : baseRevision
            }
            // One step in the database: of two saves with the same base, only one is done.
            const prog = await SavedState.findOneAndUpdate(filter, {...fields, revision}, {returnDocument: "after"})
            if (!prog){
                const existing = await SavedState.findOne({uuid}, {user: 1, revision: 1, savedAt: 1}).lean()
                if (!existing){
                    return res.status(204).end()
                }
                if (String(existing.user) !== String(req.user._id)){
                    throw forbidden("This program belongs to someone else")
                }
                return res.status(409).json({
                    message: "This program was saved somewhere else in the meantime",
                    revision: existing.revision || "",
                    savedAt: existing.savedAt,
                })
            }
            // An earlier version now and then (A15.15). The save itself is done: a version that
            // cannot be kept does not make it fail.
            try {
                await keepVersion(prog.toObject())
            } catch (error) {
                logger.error("Keeping a version of a program failed", error)
            }
            return res.status(200).json({message: "Saved program", revision})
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
        await ProjectVersion.deleteMany({project: prog._id}) // its earlier versions go with it (A15.15)
        res.status(200).json({message: "Saved program removed"})
    }

    // Get all saved items for current user that are not in a portfolio
    static async all(req: Request, res: Response){
        const savedPrograms = await SavedState.find({user: req.user._id, inPortfolio: false, inSavedItemList: true})
        res.status(200).json(savedPrograms)
    }

    static async open(req: Request, res: Response){
        const uuid = String(req.query.uuid)
        const savedState = await SavedState.findOne({uuid: uuid}).select("+shareId")
        if (!savedState){
            throw notFound("Saved program not found")
        }
        if (!await canOpenSavedState(req.user, savedState)){
            throw forbidden("You do not have access to this program")
        }
        const ownProgram = String(savedState.user) === String(req.user._id)
        // The owner is not needed in the page: leave it out. The share link is for the owner alone.
        const { user: _owner, shareId, starter, assignment: _assignment, ...editorState } = savedState.toObject()
        // A project made for an assignment (A15.10): its owner sees the assignment and can hand in.
        const assignment = ownProgram ? await assignmentOfProject(savedState) : null
        renderIdePage({
            startblock_xml: "", // No start code in editor, this is set using the savedState
            res: res, 
            savedProgramUUID: uuid,
            ownProgram: ownProgram,
            editorState: ownProgram
                ? {...editorState, shareUrl: shareId ? shareUrl(shareId) : "", starter: validFixedParts(starter), ...(assignment ? {assignment} : {})}
                : editorState,
            includeEmptyProgram: false,
            loggedIn: true,
            userKey: res.locals.userKey,
            lang: languageOrDefault(req.query.lang),
        })
    }

    /** The earlier versions of an own program (A15.15), newest first, and the program as it is now. */
    static async versions(req: Request, res: Response){
        const project = await SavedState.findOne({uuid: String(req.params.uuid), user: req.user._id}).lean()
        if (!project) {
            throw notFound("Saved program not found")
        }
        const list: VersionList = {
            versions: await versionsOf(project._id),
            current: {savedAt: project.savedAt, size: versionSize(project as unknown as Record<string, unknown>)},
        }
        res.set("Cache-Control", "no-store")
        res.status(200).json(list)
    }

    /**
     * Opens an earlier version of an own program in the IDE (A15.15), as a project that is not
     * saved: nothing done there changes the version or the program.
     */
    static async openVersion(req: Request, res: Response){
        const version = await ProjectVersion.findOne({uuid: String(req.params.uuid), user: req.user._id}).lean()
        const project = version ? await SavedState.findOne({_id: version.project, user: req.user._id}, {uuid: 1, name: 1}).lean() : null
        if (!version || !project) {
            throw notFound("Version not found")
        }
        const shown: VersionShown = {uuid: version.uuid as string, savedAt: version.savedAt, own: true, project: project.uuid}
        res.set("Cache-Control", "no-store")
        renderIdePage({
            startblock_xml: "",
            res,
            // Not a saved program of its own: the id only tells the IDE that it does not save here.
            savedProgramUUID: `version-${version.uuid}`,
            ownProgram: false,
            editorState: {...version.content, name: project.name, version: shown},
            includeEmptyProgram: false,
            loggedIn: true,
            userKey: res.locals.userKey,
            lang: languageOrDefault(req.query.lang),
        })
    }

    /**
     * Goes back to an earlier version of an own program (A15.15): the program gets the version's
     * content. What it was until now is kept as a version first, so that going back can be undone.
     * {uuid}: the program, to open.
     */
    static async restoreVersion(req: Request, res: Response){
        const version = await ProjectVersion.findOne({uuid: String(req.params.uuid), user: req.user._id}).lean()
        const project = version ? await SavedState.findOne({_id: version.project, user: req.user._id}) : null
        if (!version || !project) {
            throw notFound("Version not found")
        }
        await keepVersion(project.toObject(), {always: true})
        // A new revision: a window that still has the program open is asked before it saves over this.
        project.set({...version.content, savedAt: new Date(), revision: randomUUID()})
        await project.save()
        res.status(200).json({uuid: project.uuid})
    }

    /**
     * Switches the share link of an own program on or off (A15.5). On: {shareUrl}, the same one
     * when it was on already. Off: the link stops working; switching on again gives a new one.
     */
    static async share(req: Request, res: Response){
        const body: Body<typeof shareProgramBody> = req.body
        const filter = {uuid: body.uuid, user: req.user._id}
        // What is fixed in the copies is kept with the program, also while it is not shared.
        const starter = body.starter !== undefined ? {starter: validFixedParts(body.starter)} : {}
        if (!body.shared){
            const prog = await SavedState.findOneAndUpdate(filter, {$unset: {shareId: 1}, ...starter})
            if (!prog){
                throw notFound("Saved program not found")
            }
            return res.status(200).json({shareUrl: ""})
        }
        // Only a program without a code gets one: two requests at once end with the same link.
        await SavedState.updateOne({...filter, shareId: {$exists: false}}, {shareId: randomBytes(18).toString("base64url")})
        if (body.starter !== undefined){
            await SavedState.updateOne(filter, starter)
        }
        const prog = await SavedState.findOne(filter).select("+shareId")
        if (!prog?.shareId){
            throw notFound("Saved program not found")
        }
        return res.status(200).json({shareUrl: shareUrl(prog.shareId)})
    }

    /**
     * Opens a share link (A15.5), with or without a login: the IDE with the program as it is now,
     * as a project of the visitor's own (no uuid: nothing of it leads back to the original or its owner).
     */
    static async shared(req: Request, res: Response){
        const shareId = String(req.params.shareId)
        const savedState = SHARE_ID.test(shareId) ? await SavedState.findOne({shareId}).lean() : null
        if (!savedState){
            // A page, not the JSON of an API: who lands here clicked a link in a lesson.
            const lang = languageOrDefault(req.query.lang)
            return res.status(404).render("share_gone.ejs", {lang, base_url: settings.serverUrl, ...(SHARE_GONE[lang] ?? SHARE_GONE.en)})
        }
        // The link is a secret in the address: keep it out of caches and of other sites' logs.
        res.set("Cache-Control", "no-store")
        res.set("Referrer-Policy", "no-referrer")
        renderIdePage({
            startblock_xml: "",
            res: res,
            // With what the owner fixed for the copies (A15.6).
            editorState: starterCopyOfProject(savedState),
            includeEmptyProgram: false,
            loggedIn: res.locals.loggedIn === true,
            userKey: res.locals.userKey,
            lang: languageOrDefault(req.query.lang),
        })
    }
}

export default SavedStateController
