import express from 'express';
import { requireUser, roleCheck } from "../middleware/middleware.js"
import { asyncHandler } from "../middleware/errors.js"
import { AssignmentGroupController as A } from "../controllers/assignmentgroup.controller.js"
import { validateBody } from "../validation/validate.js"
import { assignmentBody, favoriteBody } from "../validation/schemas.js"

const teacher = [requireUser, roleCheck("teacher")]

let assignmentGroupRouter = express.Router()

assignmentGroupRouter.get("/all/:classGroupUUID", teacher, asyncHandler(A.all))
assignmentGroupRouter.put("/add/:classGroupUUID", [...teacher, validateBody(assignmentBody)], asyncHandler(A.createForClassGroup))
assignmentGroupRouter.delete("/:uuid", teacher, asyncHandler(A.delete))
assignmentGroupRouter.put("/favorite/:uuid", [...teacher, validateBody(favoriteBody)], asyncHandler(A.favorite))

export default assignmentGroupRouter
