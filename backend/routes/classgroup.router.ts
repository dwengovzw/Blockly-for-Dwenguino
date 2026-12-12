import express from 'express';
import { requireUser, roleCheck } from "../middleware/middleware.js"
import { asyncHandler } from "../middleware/errors.js"
import { ClassGroupController as C } from "../controllers/classgroup.controller.js"
import { validateBody } from "../validation/validate.js"
import { classGroupBody, noBody } from "../validation/schemas.js"

const teacher = [requireUser, roleCheck("teacher")]
const student = [requireUser, roleCheck("student")]

let classGroupRouter = express.Router()

classGroupRouter.get("/all", teacher, asyncHandler(C.all))

classGroupRouter.put("/add", [...teacher, validateBody(classGroupBody)], asyncHandler(C.add))
classGroupRouter.delete("/delete/:uuid", teacher, asyncHandler(C.delete))

classGroupRouter.get("/students/:uuid", teacher, asyncHandler(C.getStudents))
classGroupRouter.get("/pending/:uuid", teacher, asyncHandler(C.getPending))

classGroupRouter.get("/mine", student, asyncHandler(C.mine))
classGroupRouter.delete("/leave/:uuid", student, asyncHandler(C.leave))
classGroupRouter.put("/join/:sharingCode", [...student, validateBody(noBody)], asyncHandler(C.join))

classGroupRouter.get("/:uuid", teacher, asyncHandler(C.get))
classGroupRouter.put("/:uuid/approve/:studentUuid", [...teacher, validateBody(noBody)], asyncHandler(C.changeApprovalStatus(true)))
classGroupRouter.delete("/:uuid/reject/:studentUuid", teacher, asyncHandler(C.changeApprovalStatus(false)))
classGroupRouter.delete("/:uuid/delete/:studentUuid", teacher, asyncHandler(C.deleteStudent))

export default classGroupRouter
