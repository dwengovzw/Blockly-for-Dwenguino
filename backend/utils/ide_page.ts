// Renders the IDE page (index.ejs and readonly.ejs), for the routes in routes/blockly-routes.ts
// and for opening a saved program (controllers/saved_state.controller.ts).

import type { Response } from "express"
import querystring from "querystring"
import crypto from "crypto"
import { jsonForInlineScript } from "./safe_json.js"
import { DEFAULT_LANGUAGE } from "../../shared/constants/languages.js"
import { settings } from "../config/settings.js"

const EMPTY_PROGRAM_XML = '<xml xmlns="https://developers.google.com/blockly/xml"><block type="setup_loop_structure"></block></xml>'

interface IdePageOptions {
    /** Blocks to start with, from ?xml= or a form: only ever printed escaped. */
    startblock_xml?: unknown,
    res: Response,
    view?: string,
    savedProgramUUID?: string,
    /** False when the saved program belongs to someone else: the IDE then only saves a copy. */
    ownProgram?: boolean,
    hidebutton?: boolean,
    editorState?: object | null,
    /** Start with the setup/loop block when there are no blocks. */
    includeEmptyProgram?: boolean,
    loggedIn?: boolean,
    /** The logged-in user's key for the drafts in the browser (utils/user_key.ts); "" for a visitor. */
    userKey?: string,
    /** A code from shared/constants/languages.ts: picks the page's translation files. */
    lang?: string,
}

export function renderIdePage({startblock_xml, res, view = "index.ejs", savedProgramUUID = "", ownProgram = true, hidebutton = false,
                               editorState = null, includeEmptyProgram = false, loggedIn = false, userKey = "", lang = DEFAULT_LANGUAGE}: IdePageOptions) {
    let blocks_xml = typeof startblock_xml === "string" ? querystring.unescape(startblock_xml) : "";
    if (!blocks_xml && includeEmptyProgram){
        blocks_xml = EMPTY_PROGRAM_XML
    }
    blocks_xml = blocks_xml.trim()
    res.render(view, {
        blocks_xml: blocks_xml, // print with <%= %> (escaped) only
        blocks_xml_json: jsonForInlineScript(blocks_xml),
        base_url: settings.serverUrl,
        form_target: settings.serverUrl + "/simulator",
        savedProgramUUID: savedProgramUUID,
        ownProgram: ownProgram,
        hidebutton: hidebutton,
        loggedIn: loggedIn,
        userKey: /^[0-9a-f]*$/.test(userKey) ? userKey : "", // printed in a script: hex only
        editorState: editorState ? jsonForInlineScript(editorState) : "''",
        extraScenarios: jsonForInlineScript(settings.extraScenarios), // EXTRA_SCENARIOS
        extraBoards: jsonForInlineScript(settings.extraBoards), // EXTRA_BOARDS
        nonce: crypto.randomBytes(32).toString('hex'),
        lang: lang,
    });
}
