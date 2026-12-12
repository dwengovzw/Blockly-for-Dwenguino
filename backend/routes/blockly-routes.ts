// Filename: api-routes.js
// Initialize express router
import express from 'express';
import querystring from "querystring"
import crypto from "crypto"
import { jsonForInlineScript } from "../utils/safe_json.js"
import { DEFAULT_LANGUAGE, languageOrDefault } from "../../shared/constants/languages.js"
import { safeFileName } from "../../shared/constants/file_names.js"
import { settings } from "../config/settings.js"
let router = express.Router();


let processStartBlocks = ({startblock_xml, res, view="index.ejs", savedProgramUUID="", hidebutton=false, editorState=null, includeEmptyProgram=false, loggedIn=false, lang=DEFAULT_LANGUAGE}) => {
    // The XML comes from the request (?xml= or the form body): only ever print it escaped.
    let blocks_xml = typeof startblock_xml === "string" ? querystring.unescape(startblock_xml) : "";
    if (!blocks_xml && includeEmptyProgram){
        blocks_xml = '<xml xmlns="https://developers.google.com/blockly/xml"><block type="setup_loop_structure"></block></xml>'
    }

    let nonce = crypto.randomBytes(32).toString('hex');
    // res.set("Content-Security-Policy", `script-src 'nonce-${nonce}'`);
    // res.set("Content-Security-Policy", "default-src 'self'");

    blocks_xml = blocks_xml.trim()  // remove whitespace
    res.render(view, {
        blocks_xml: blocks_xml, // print with <%= %> (escaped) only
        blocks_xml_json: jsonForInlineScript(blocks_xml),
        base_url: settings.serverUrl, 
        form_target: settings.serverUrl + "/simulator",
        savedProgramUUID: savedProgramUUID,
        hidebutton: hidebutton,
        loggedIn: loggedIn,
        editorState: editorState ? jsonForInlineScript(editorState) : "''",
        nonce: nonce,
        lang: lang, // a code from shared/constants/languages.ts: picks the page's translation files
    });
}

let handleSimulatorRequest = ({blocks_xml, req, res, view="index.ejs", hidebutton=false}) => {
    processStartBlocks({
        startblock_xml: blocks_xml || "", 
        res: res, 
        view: view,
        hidebutton: hidebutton,
        loggedIn: res.loggedIn,
        lang: languageOrDefault(req.query.lang)
    });
}



// load the application
router.get("/simulator", [checkIfUserIsLoggedIn], function(req, res) {
    let blocks_xml = req.query.xml;
    handleSimulatorRequest({blocks_xml: blocks_xml, req: req, res: res});
})

// load the application with a program from xml
router.post("/simulator", [checkIfUserIsLoggedIn], function(req, res) {
    let blocks_xml = req.body.xml;
    handleSimulatorRequest({blocks_xml: blocks_xml, req: req, res: res});
})

router.post("/openTextualProgram", [checkIfUserIsLoggedIn], function(req, res) {
    try {
        let requestBody = JSON.parse(req.body.state);
        let editorState;
        if (requestBody.code){
            editorState = {
                view: "text",
                // Any site can post here: the IDE shows the file name in the page.
                cppCode: [{cppCode: requestBody.code, filename: safeFileName(requestBody.filename)}],
                blocklyXml: "",
            }
            return processStartBlocks({
                startblock_xml: "", 
                res: res, 
                editorState: editorState,
                loggedIn: res.loggedIn, 
                lang: languageOrDefault(req.query.lang),
                includeEmptyProgram: true
            });
        }
        return res.status(500).send({message: "No code provided"});
    } catch (e){
        return res.status(500).send({message: "Unable to parse request body"});
    }
})

// load the application
router.get("/", [checkIfUserIsLoggedIn], function(req, res) {
    let blocks_xml = req.query.xml;
    handleSimulatorRequest({blocks_xml: blocks_xml, req: req, res: res});
})

// load the application with a program from xml
router.post("/", [checkIfUserIsLoggedIn], function(req, res) {
    let blocks_xml = req.body.xml;
    handleSimulatorRequest({blocks_xml: blocks_xml, req: req, res: res});
})


// load the application
router.get("/readonly", function(req, res) {
    let blocks_xml = req.query.xml;
    handleSimulatorRequest({blocks_xml: blocks_xml, req: req, res: res, view: "readonly.ejs"});
})

// load the application with a program from xml
router.post("/readonly", function(req, res) {
    let blocks_xml = req.body.xml;
    handleSimulatorRequest({blocks_xml: blocks_xml, req: req, res: res, view: "readonly.ejs"});
})


// load the application
router.get("/portfolioitem", function(req, res) {
    let blocks_xml = req.query.xml;
    handleSimulatorRequest({blocks_xml: blocks_xml, req: req, res: res, view: "readonly.ejs", hidebutton: true});
})

// load the application with a program from xml
router.post("/portfolioitem", function(req, res) {
    let blocks_xml = req.body.xml;
    handleSimulatorRequest({blocks_xml: blocks_xml, req: req, res: res, view: "readonly.ejs", hidebutton: true});
})



// Import contact controller

import UtilController from '../controllers/util.controller.js';

router.route('/lang')
    .post(UtilController.setLanguage);


/* Data collection */
import { loggingRouter } from "./logging-routes.js"

router.use("/logging", loggingRouter);

/* Dwenguino microcontroller */   
import { utilitiesRouter } from "./utilities-router.js"
import { checkIfUserIsLoggedIn } from '../middleware/authJwt.js';

router.use("/utilities", utilitiesRouter);






// Export API routes
export default router;

export { processStartBlocks }