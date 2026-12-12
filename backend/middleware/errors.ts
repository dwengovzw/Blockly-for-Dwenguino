// One way to answer errors (REFACTORING_PLAN.md A10.5). A handler throws an HttpError (or any
// error; Express 5 passes on a rejected promise too); the error handler at the end of server.ts turns it into a status with {message} as JSON.
// Status codes: 400 invalid input, 401 not logged in, 403 no access, 404 not found, 500 a fault.

import type { NextFunction, Request, Response } from "express";
import { logger } from "../utils/logger.js";

export class HttpError extends Error {
    constructor(readonly status: number, message: string) {
        super(message);
    }
}

export const badRequest = (message: string) => new HttpError(400, message);
export const notLoggedIn = (message = "You are not logged in!") => new HttpError(401, message);
export const forbidden = (message = "You do not have access to this.") => new HttpError(403, message);
export const notFound = (message = "Not found") => new HttpError(404, message);

/** The last middleware of the app. */
export function errorHandler(error: any, req: Request, res: Response, next: NextFunction) {
    if (res.headersSent) {
        return next(error); // Express closes the connection
    }
    if (error instanceof HttpError) {
        return res.status(error.status).json({ message: error.message });
    }
    // Errors of express.json() and express.urlencoded(): a body that is too large or not valid.
    if (error?.type === "entity.too.large") {
        return res.status(413).json({ message: "The request is too large." });
    }
    // A value Mongoose cannot store, such as a text where a number belongs.
    if (error?.name === "ValidationError" || error?.name === "CastError") {
        return res.status(400).json({ message: "Invalid request." });
    }
    if (typeof error?.status === "number" && error.status >= 400 && error.status < 500 && error.expose) {
        return res.status(error.status).json({ message: "Invalid request." });
    }
    logger.error(`${req.method} ${req.path} failed:`, error);
    res.status(500).json({ message: "Something went wrong. Try again later." });
}
