import express from 'express';
import { requireUser } from "../middleware/middleware.js"
import { asyncHandler } from "../middleware/errors.js"
import { PortfolioController as P } from '../controllers/portfolio.controller.js';

const portfolioRouter = express.Router();

// The routes with a portfolio uuid first check that the user may open it.
const access = [requireUser, asyncHandler(P.checkIfUserHasAccessToPortfolio)];

portfolioRouter.get("/mine", [requireUser], asyncHandler(P.mine));
portfolioRouter.get("/sharedWithMe", [requireUser], asyncHandler(P.sharedWithMe));
portfolioRouter.put("/:uuid/saveItem", access, asyncHandler(P.saveItem))
portfolioRouter.put("/:uuid/createItem", [...access, asyncHandler(P.checkIfUserCanCreateItemType)], asyncHandler(P.createItem))
portfolioRouter.delete("/:uuid/deleteItem/:itemUUID", access, asyncHandler(P.deleteItem))
portfolioRouter.get("/:uuid", access, asyncHandler(P.get));

export { portfolioRouter }
