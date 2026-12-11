// Filename: api-routes.js
// Initialize express router
import express from 'express';
import querystring from "querystring"
import crypto from "crypto"
import { jsonForInlineScript } from "../utils/safe_json.js"
import { safeFileName } from "../../shared/constants/file_names.js"
let router = express.Router();


let processStartBlocks = ({startblock_xml, res, view="index.ejs", savedProgramUUID="", hidebutton=false, editorState=null, includeEmptyProgram=false, loggedIn=false}) => {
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
        base_url: process.env.SERVER_URL, 
        form_target: process.env.SERVER_URL + "/simulator",
        savedProgramUUID: savedProgramUUID,
        hidebutton: hidebutton,
        loggedIn: loggedIn,
        editorState: editorState ? jsonForInlineScript(editorState) : "''",
        nonce: nonce
    });
}

let handleSimulatorRequest = ({blocks_xml, res, view="index.ejs", hidebutton=false}) => {
    processStartBlocks({
        startblock_xml: blocks_xml || "", 
        res: res, 
        view: view,
        hidebutton: hidebutton,
        loggedIn: res.loggedIn
    });
}



// load the application
router.get("/simulator", [checkIfUserIsLoggedIn], function(req, res) {
    let blocks_xml = req.query.xml;
    handleSimulatorRequest({blocks_xml: blocks_xml, res: res});
})

// load the application with a program from xml
router.post("/simulator", [checkIfUserIsLoggedIn], function(req, res) {
    let blocks_xml = req.body.xml;
    handleSimulatorRequest({blocks_xml: blocks_xml, res: res});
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
    handleSimulatorRequest({blocks_xml: blocks_xml, res: res});
})

// load the application with a program from xml
router.post("/", [checkIfUserIsLoggedIn], function(req, res) {
    let blocks_xml = req.body.xml;
    handleSimulatorRequest({blocks_xml: blocks_xml, res: res});
})


// load the application
router.get("/readonly", function(req, res) {
    let blocks_xml = req.query.xml;
    handleSimulatorRequest({blocks_xml: blocks_xml, res: res, view: "readonly.ejs"});
})

// load the application with a program from xml
router.post("/readonly", function(req, res) {
    let blocks_xml = req.body.xml;
    handleSimulatorRequest({blocks_xml: blocks_xml, res: res, view: "readonly.ejs"});
})


// load the application
router.get("/portfolioitem", function(req, res) {
    let blocks_xml = req.query.xml;
    handleSimulatorRequest({blocks_xml: blocks_xml, res: res, view: "readonly.ejs", hidebutton: true});
})

// load the application with a program from xml
router.post("/portfolioitem", function(req, res) {
    let blocks_xml = req.body.xml;
    handleSimulatorRequest({blocks_xml: blocks_xml, res: res, view: "readonly.ejs", hidebutton: true});
})



router.get("/editor", function(req, res) {
    res.render("editor.ejs", {
        base_url: process.env.SERVER_URL, 
        form_target: process.env.SERVER_URL + "/editor"
    });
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