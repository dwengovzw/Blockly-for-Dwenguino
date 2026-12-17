import express from 'express';
import { requireUser, roleCheck } from "../middleware/middleware.js"
import { AssignmentGroupController as A } from "../controllers/assignmentgroup.controller.js"
import { validateBody } from "../validation/validate.js"
import { assignmentBody, favoriteBody, feedbackBody, noBody } from "../validation/schemas.js"
import { AssignmentWorkController as W } from "../controllers/assignment_work.controller.js"

const teacher = [requireUser, roleCheck("teacher")]
const student = [requireUser, roleCheck("student")]

let assignmentGroupRouter = express.Router()

assignmentGroupRouter.get("/all/:classGroupUUID", teacher, A.all)
assignmentGroupRouter.put("/add/:classGroupUUID", [...teacher, validateBody(assignmentBody)], A.createForClassGroup)
assignmentGroupRouter.delete("/:uuid", teacher, A.delete)
// The teacher's overview and the handed-in work (A15.11).
assignmentGroupRouter.get("/overview/:uuid", teacher, A.overview)
assignmentGroupRouter.get("/handedin/:uuid", teacher, A.openHandIn)
// The versions of handed-in work up to the hand-in (A15.15).
assignmentGroupRouter.get("/handedin/:uuid/versions", teacher, A.handInVersions)
assignmentGroupRouter.get("/handedin/:uuid/version/:version", teacher, A.openHandInVersion)
// All handed-in copies at once, for the download (A15.14).
assignmentGroupRouter.get("/work/:uuid", teacher, A.allHandIns)
// The teacher's note on it (A15.12).
assignmentGroupRouter.put("/handedin/:uuid/feedback", [...teacher, validateBody(feedbackBody)], A.giveFeedback)
assignmentGroupRouter.put("/favorite/:uuid", [...teacher, validateBody(favoriteBody)], A.favorite)

// The pupil's side (A15.10).
assignmentGroupRouter.get("/mine", student, W.mine)
assignmentGroupRouter.put("/start/:uuid", [...student, validateBody(noBody)], W.start)
assignmentGroupRouter.put("/handin/:uuid", [...student, validateBody(noBody)], W.handIn)
assignmentGroupRouter.put("/feedback/:uuid/read", [...student, validateBody(noBody)], W.readFeedback)

export default assignmentGroupRouter
