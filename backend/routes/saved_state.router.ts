import express from 'express';
import { requireUser } from "../middleware/middleware.js"
import { asyncHandler } from "../middleware/errors.js"
import SavedStateController from "../controllers/saved_state.controller.js"
import { validateBody } from "../validation/validate.js"
import { saveProgramBody, renameProgramBody } from "../validation/schemas.js"

let savedProgramsRouter = express.Router()

savedProgramsRouter.post("/save", [requireUser, validateBody(saveProgramBody)], asyncHandler(SavedStateController.save))
savedProgramsRouter.delete("/delete/:uuid", [requireUser], asyncHandler(SavedStateController.delete))
savedProgramsRouter.get("/all", [requireUser], asyncHandler(SavedStateController.all))
savedProgramsRouter.get("/open", [requireUser], asyncHandler(SavedStateController.open))
savedProgramsRouter.put("/updateName", [requireUser, validateBody(renameProgramBody)], asyncHandler(SavedStateController.updateName))

export default savedProgramsRouter
