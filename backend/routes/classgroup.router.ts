import express from 'express';
import { requireUser, roleCheck } from "../middleware/middleware.js"
import { ClassGroupController as C } from "../controllers/classgroup.controller.js"
import { validateBody } from "../validation/validate.js"
import { classGroupBody, noBody } from "../validation/schemas.js"

const teacher = [requireUser, roleCheck("teacher")]
const student = [requireUser, roleCheck("student")]

let classGroupRouter = express.Router()

classGroupRouter.get("/all", teacher, C.all)

classGroupRouter.put("/add", [...teacher, validateBody(classGroupBody)], C.add)
classGroupRouter.delete("/delete/:uuid", teacher, C.delete)

classGroupRouter.get("/students/:uuid", teacher, C.getStudents)
classGroupRouter.get("/pending/:uuid", teacher, C.getPending)

classGroupRouter.get("/mine", student, C.mine)
classGroupRouter.delete("/leave/:uuid", student, C.leave)
classGroupRouter.get("/invite/:sharingCode", student, C.invite)
classGroupRouter.put("/join/:sharingCode", [...student, validateBody(noBody)], C.join)

classGroupRouter.get("/:uuid", teacher, C.get)
classGroupRouter.put("/:uuid/approve/:studentUuid", [...teacher, validateBody(noBody)], C.changeApprovalStatus(true))
classGroupRouter.delete("/:uuid/reject/:studentUuid", teacher, C.changeApprovalStatus(false))
classGroupRouter.delete("/:uuid/delete/:studentUuid", teacher, C.deleteStudent)

export default classGroupRouter
