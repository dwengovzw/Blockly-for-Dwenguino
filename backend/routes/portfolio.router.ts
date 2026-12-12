import express from 'express';
import { requireUser } from "../middleware/middleware.js"
import { PortfolioController as P } from '../controllers/portfolio.controller.js';
import { validateBody } from "../validation/validate.js"
import { saveItemBody, createItemBody } from "../validation/schemas.js"

const portfolioRouter = express.Router();

// The routes with a portfolio uuid first check that the user may open it.
const access = [requireUser, P.checkIfUserHasAccessToPortfolio];

portfolioRouter.get("/mine", [requireUser], P.mine);
portfolioRouter.get("/sharedWithMe", [requireUser], P.sharedWithMe);
portfolioRouter.put("/:uuid/saveItem", [...access, validateBody(saveItemBody)], P.saveItem)
portfolioRouter.put("/:uuid/createItem", [...access, validateBody(createItemBody), P.checkIfUserCanCreateItemType], P.createItem)
portfolioRouter.delete("/:uuid/deleteItem/:itemUUID", access, P.deleteItem)
portfolioRouter.get("/:uuid", access, P.get);

export { portfolioRouter }
