import express from 'express';
import { requireUser } from "../middleware/middleware.js"
import SavedStateController from "../controllers/saved_state.controller.js"
import { validateBody } from "../validation/validate.js"
import { saveProgramBody, renameProgramBody } from "../validation/schemas.js"

let savedProgramsRouter = express.Router()

savedProgramsRouter.post("/save", [requireUser, validateBody(saveProgramBody)], SavedStateController.save)
savedProgramsRouter.delete("/delete/:uuid", [requireUser], SavedStateController.delete)
savedProgramsRouter.get("/all", [requireUser], SavedStateController.all)
savedProgramsRouter.get("/open", [requireUser], SavedStateController.open)
savedProgramsRouter.put("/updateName", [requireUser, validateBody(renameProgramBody)], SavedStateController.updateName)

export default savedProgramsRouter
