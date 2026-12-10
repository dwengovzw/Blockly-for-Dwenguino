import { Request, Response, NextFunction } from "express";

/**
 * Finds an object key that MongoDB would read as a query operator (`$ne`, `$gt`, ...), at any
 * depth. Returns the key, or null when there is none.
 */
export function findOperatorKey(value: unknown, depth = 0): string | null {
    if (value === null || typeof value !== "object" || depth > 20) {
        return null;
    }
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
        if (key.startsWith("$")) {
            return key;
        }
        const found = findOperatorKey(nested, depth + 1);
        if (found) return found;
    }
    return null;
}

/**
 * Refuses requests whose query, body or route parameters contain MongoDB operator keys.
 * Without this, a request like `?uuid[$ne]=x` turns a lookup by uuid into "any document".
 * The app never sends such keys itself: all stored fields are plain strings.
 */
export function rejectOperatorKeys(req: Request, res: Response, next: NextFunction) {
    const key = findOperatorKey(req.query) || findOperatorKey(req.body) || findOperatorKey(req.params);
    if (key) {
        return res.status(400).send({ message: "Invalid request" });
    }
    next();
}
