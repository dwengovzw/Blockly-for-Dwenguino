// Checks a request body against a schema (REFACTORING_PLAN.md A10.6). The checked body replaces
// req.body: fields the schema does not name are left out, so a controller only sees what it
// expects. A body that does not fit answers 400 with the first problem.

import type { NextFunction, Request, Response } from "express";
import type { ZodTypeAny, z } from "zod";
import { badRequest } from "../middleware/errors.js";

export function validateBody(schema: ZodTypeAny) {
    // Named, so tests/unit/backend/routes/validation.test.ts can find it on every route.
    return function validateRequestBody(req: Request, res: Response, next: NextFunction) {
        const result = schema.safeParse(req.body ?? {});
        if (!result.success) {
            const issue = result.error.issues[0];
            const where = issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
            return next(badRequest(`Invalid request. ${where}${issue.message}`));
        }
        req.body = result.data;
        next();
    };
}

/** The checked body of a route, typed by its schema. */
export type Body<S extends ZodTypeAny> = z.infer<S>;
