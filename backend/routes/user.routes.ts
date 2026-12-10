// Filename: api-routes.js
// Initialize express router
import express from 'express';
import { verifyToken, verifyTokenAjax, roleCheck, verifyUserExists } from "../middleware/middleware.js"
import UserController from "../controllers/user.controller.js"

let userRouter = express.Router();
const userController =  new UserController();

userRouter.get("/", (req, res) => {
    res.send("<h1>Success!</h1>");
})




userRouter.get("/info", [verifyTokenAjax, verifyUserExists], userController.getInfo)
userRouter.put("/info", [verifyTokenAjax, verifyUserExists], userController.putInfo)

userRouter.get("/publicInfo/:uuid", [verifyTokenAjax, verifyUserExists], userController.publicInfo)









export default userRouter;