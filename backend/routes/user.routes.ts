// Filename: api-routes.js
// Initialize express router
import express from 'express';
import { verifyTokenAjax, verifyUserExists } from "../middleware/middleware.js"
import UserController from "../controllers/user.controller.js"
import AccountController from "../controllers/account.controller.js"

let userRouter = express.Router();
const userController =  new UserController();

userRouter.get("/info", [verifyTokenAjax, verifyUserExists], userController.getInfo)
userRouter.put("/info", [verifyTokenAjax, verifyUserExists], userController.putInfo)

userRouter.get("/publicInfo/:uuid", [verifyTokenAjax, verifyUserExists], userController.publicInfo)

// The user's own data (GDPR): download all of it, or delete the account with it.
userRouter.get("/export", [verifyTokenAjax, verifyUserExists], AccountController.exportData)
userRouter.delete("/account", [verifyTokenAjax, verifyUserExists], AccountController.deleteAccount)









export default userRouter;