import express from 'express';
import { requireUser, roleCheck } from "../middleware/middleware.js"
import { AssignmentGroupController as A } from "../controllers/assignmentgroup.controller.js"
import { validateBody } from "../validation/validate.js"
import { assignmentBody, favoriteBody } from "../validation/schemas.js"

const teacher = [requireUser, roleCheck("teacher")]

let assignmentGroupRouter = express.Router()

assignmentGroupRouter.get("/all/:classGroupUUID", teacher, A.all)
assignmentGroupRouter.put("/add/:classGroupUUID", [...teacher, validateBody(assignmentBody)], A.createForClassGroup)
assignmentGroupRouter.delete("/:uuid", teacher, A.delete)
assignmentGroupRouter.put("/favorite/:uuid", [...teacher, validateBody(favoriteBody)], A.favorite)

export default assignmentGroupRouter
