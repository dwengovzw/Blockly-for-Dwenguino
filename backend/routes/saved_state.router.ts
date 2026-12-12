import express from 'express';
import { requireUser } from "../middleware/middleware.js"
import { asyncHandler } from "../middleware/errors.js"
import SavedStateController from "../controllers/saved_state.controller.js"

let savedProgramsRouter = express.Router()

savedProgramsRouter.post("/save", [requireUser], asyncHandler(SavedStateController.save))
savedProgramsRouter.delete("/delete/:uuid", [requireUser], asyncHandler(SavedStateController.delete))
savedProgramsRouter.get("/all", [requireUser], asyncHandler(SavedStateController.all))
savedProgramsRouter.get("/open", [requireUser], asyncHandler(SavedStateController.open))
savedProgramsRouter.put("/updateName", [requireUser], asyncHandler(SavedStateController.updateName))

export default savedProgramsRouter
