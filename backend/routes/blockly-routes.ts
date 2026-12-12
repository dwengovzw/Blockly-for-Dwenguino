// The IDE's pages, plus the logging and compile routes under the same path.
import express from 'express';
import { languageOrDefault } from "../../shared/constants/languages.js"
import { safeFileName } from "../../shared/constants/file_names.js"
import { renderIdePage } from "../utils/ide_page.js"
import { checkIfUserIsLoggedIn } from '../middleware/authJwt.js';
import { badRequest } from '../middleware/errors.js';
import { loggingRouter } from "./logging-routes.js"
import { utilitiesRouter } from "./utilities-router.js"
import { validateBody } from "../validation/validate.js"
import { blocksFormBody, textualProgramFormBody } from "../validation/schemas.js"

let router = express.Router();

let handleSimulatorRequest = ({blocks_xml, req, res, view="index.ejs", hidebutton=false}) => {
    renderIdePage({
        startblock_xml: blocks_xml || "",
        res: res,
        view: view,
        hidebutton: hidebutton,
        loggedIn: res.locals.loggedIn === true,
        lang: languageOrDefault(req.query.lang)
    });
}

// load the application
router.get("/simulator", [checkIfUserIsLoggedIn], function(req, res) {
    handleSimulatorRequest({blocks_xml: req.query.xml, req: req, res: res});
})

// load the application with a program from xml
router.post("/simulator", [checkIfUserIsLoggedIn, validateBody(blocksFormBody)], function(req, res) {
    handleSimulatorRequest({blocks_xml: req.body.xml, req: req, res: res});
})

// Open a program from another site in the code view (a form with state={"code", "filename"}).
router.post("/openTextualProgram", [checkIfUserIsLoggedIn, validateBody(textualProgramFormBody)], function(req, res) {
    let requestBody
    try {
        requestBody = JSON.parse(req.body.state);
    } catch (e){
        throw badRequest("Unable to parse request body");
    }
    if (typeof requestBody?.code !== "string" || !requestBody.code){
        throw badRequest("No code provided");
    }
    renderIdePage({
        startblock_xml: "",
        res: res,
        editorState: {
            view: "text",
            // Any site can post here: the IDE shows the file name in the page.
            cppCode: [{cppCode: requestBody.code, filename: safeFileName(requestBody.filename)}],
            blocklyXml: "",
        },
        loggedIn: res.locals.loggedIn === true,
        lang: languageOrDefault(req.query.lang),
        includeEmptyProgram: true
    });
})

// load the application
router.get("/", [checkIfUserIsLoggedIn], function(req, res) {
    handleSimulatorRequest({blocks_xml: req.query.xml, req: req, res: res});
})

// load the application with a program from xml
router.post("/", [checkIfUserIsLoggedIn, validateBody(blocksFormBody)], function(req, res) {
    handleSimulatorRequest({blocks_xml: req.body.xml, req: req, res: res});
})

// load the application
router.get("/readonly", function(req, res) {
    handleSimulatorRequest({blocks_xml: req.query.xml, req: req, res: res, view: "readonly.ejs"});
})

// load the application with a program from xml
router.post("/readonly", validateBody(blocksFormBody), function(req, res) {
    handleSimulatorRequest({blocks_xml: req.body.xml, req: req, res: res, view: "readonly.ejs"});
})

// load the application
router.get("/portfolioitem", function(req, res) {
    handleSimulatorRequest({blocks_xml: req.query.xml, req: req, res: res, view: "readonly.ejs", hidebutton: true});
})

// load the application with a program from xml
router.post("/portfolioitem", validateBody(blocksFormBody), function(req, res) {
    handleSimulatorRequest({blocks_xml: req.body.xml, req: req, res: res, view: "readonly.ejs", hidebutton: true});
})

/* Data collection */
router.use("/logging", loggingRouter);

/* Dwenguino microcontroller */
router.use("/utilities", utilitiesRouter);

export default router;
