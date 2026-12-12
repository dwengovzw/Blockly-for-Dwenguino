import express from 'express';
import { requireUser } from "../middleware/middleware.js"
import UserController from "../controllers/user.controller.js"
import AccountController from "../controllers/account.controller.js"
import { validateBody } from "../validation/validate.js"
import { profileBody, deleteAccountBody } from "../validation/schemas.js"

let userRouter = express.Router();

userRouter.get("/info", [requireUser], UserController.getInfo)
userRouter.put("/info", [requireUser, validateBody(profileBody)], UserController.putInfo)

userRouter.get("/publicInfo/:uuid", [requireUser], UserController.publicInfo)

// The user's own data (GDPR): download all of it, or delete the account with it.
userRouter.get("/export", [requireUser], AccountController.exportData)
userRouter.delete("/account", [requireUser, validateBody(deleteAccountBody)], AccountController.deleteAccount)

export default userRouter;
