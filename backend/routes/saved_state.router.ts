import express from 'express';
import { requireUser } from "../middleware/middleware.js"
import { checkIfUserIsLoggedIn } from "../middleware/authJwt.js"
import { shareRateLimit } from "../middleware/rate_limits.js"
import SavedStateController from "../controllers/saved_state.controller.js"
import { validateBody } from "../validation/validate.js"
import { saveProgramBody, renameProgramBody, shareProgramBody } from "../validation/schemas.js"

let savedProgramsRouter = express.Router()

savedProgramsRouter.post("/save", [requireUser, validateBody(saveProgramBody)], SavedStateController.save)
savedProgramsRouter.delete("/delete/:uuid", [requireUser], SavedStateController.delete)
savedProgramsRouter.get("/all", [requireUser], SavedStateController.all)
savedProgramsRouter.get("/open", [requireUser], SavedStateController.open)
savedProgramsRouter.put("/updateName", [requireUser, validateBody(renameProgramBody)], SavedStateController.updateName)
// A share link (A15.5): its owner switches it on and off; anyone who has the link opens a copy.
savedProgramsRouter.put("/share", [requireUser, validateBody(shareProgramBody)], SavedStateController.share)
savedProgramsRouter.get("/shared/:shareId", [shareRateLimit, checkIfUserIsLoggedIn], SavedStateController.shared)

export default savedProgramsRouter
