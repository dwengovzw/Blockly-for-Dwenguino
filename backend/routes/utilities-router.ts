import express from 'express';
import UtilController from '../controllers/util.controller.js';

let utilitiesRouter = express.Router();

// utilitiesRouter.route('/clean')
// .get(UtilController.clean);

// utilitiesRouter.route('/compile')
// .get(UtilController.compile);

// utilitiesRouter.route('/upload')
// .get(UtilController.upload);

// utilitiesRouter.route('/run')
// .post(UtilController.run);


// Handle get and post of compilation in the same way
utilitiesRouter.route('/getDwenguinoBinary')
.get((req, res) => {
    req["data"] = req.query
    UtilController.getDwenguinoBinary(req, res)
})

utilitiesRouter.route('/getDwenguinoBinary')
.post((req, res) => {
    req["data"] = req.body
    UtilController.getDwenguinoBinary(req, res)
})

// Handle compilation for Halberd board

utilitiesRouter.route('/getHalberdBinary')
.get((req, res) => {
    req["data"] = req.query
    UtilController.getHalberdBinary(req, res)
})

utilitiesRouter.route('/getHalberdBinary')
.post((req, res) => {
    req["data"] = req.body
    UtilController.getHalberdBinary(req, res)
})

// Handle compilation for the Dwenguino V3 (ESP32-S3)

utilitiesRouter.route('/getDwenguinoV3Binary')
.get((req, res) => {
    req["data"] = req.query
    UtilController.getDwenguinoV3Binary(req, res)
})

utilitiesRouter.route('/getDwenguinoV3Binary')
.post((req, res) => {
    req["data"] = req.body
    UtilController.getDwenguinoV3Binary(req, res)
})

utilitiesRouter.route('/getEnvironment')
.get(UtilController.getEnvironment)

export { utilitiesRouter }