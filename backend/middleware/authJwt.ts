// Login checks (REFACTORING_PLAN.md A10.5). The login token is a JWT in the session cookie, with
// the user's id at the login platform and the platform.
//
// - requireUser: for API routes. Loads the logged-in user into req.user, or answers 401.
// - roleCheck(role): after requireUser. Answers 403 when the user lacks the role.
// - verifyToken: for pages. Sends a visitor who is not logged in to the login page.
// - checkIfUserIsLoggedIn: for pages that work either way; sets res.locals.loggedIn.

import jwt from "jsonwebtoken"
import type { NextFunction, Request, Response } from "express"
import jwt_settings from "../config/jwt.config.js";
import { settings } from "../config/settings.js";
import { User } from "../models/user.model.js"
import { forbidden, notLoggedIn } from "./errors.js"
import { userKey } from "../utils/user_key.js"

interface LoginToken {
    id?: string,
    platform?: string,
}

/** The claims of a valid login token in the session, or null. */
function readToken(req: Request): Promise<LoginToken | null> {
    const token = req.session?.token;
    if (!token) {
        return Promise.resolve(null);
    }
    return new Promise((resolve) => {
        jwt.verify(token, jwt_settings.secret, (err: jwt.VerifyErrors | null, decoded?: string | jwt.JwtPayload) => {
            resolve(err || !decoded || typeof decoded === "string" ? null : decoded as LoginToken);
        });
    });
}

const requireUser = async (req: Request, res: Response, next: NextFunction) => {
    const claims = await readToken(req);
    if (!claims?.id || !claims.platform) {
        res.locals.loggedIn = false;
        throw notLoggedIn();
    }
    const user = await User.findOne({ platform: claims.platform, userId: claims.id });
    if (!user) {
        res.locals.loggedIn = false;
        throw notLoggedIn("User does not exist!");
    }
    req.userId = claims.id;
    req.platform = claims.platform;
    req.user = user as Request["user"];
    res.locals.loggedIn = true;
    res.locals.userKey = userKey(claims.id, claims.platform);
    next();
};

/**
 * Checks that the user (set by requireUser) has a certain role, or answers 403.
 */
const roleCheck = (role: string) => (req: Request, res: Response, next: NextFunction) => {
    if (!(req.user?.roles ?? []).some((r) => r.name === role)) {
        return next(forbidden("You do not have the authority to access this route!"));
    }
    next();
};

/** For pages: without a valid login, go to the login page and come back afterwards. */
const verifyToken = async (req: Request, res: Response, next: NextFunction) => {
    const claims = await readToken(req);
    if (!claims) {
        const originalRequestInfo = JSON.stringify({
            originalTarget: req.originalUrl,
            originalQuery: new URLSearchParams(req.query as Record<string, string>).toString(),
        });
        res.locals.loggedIn = false;
        return res.redirect(`${settings.serverUrl}/dashboard?originalRequestInfo=${encodeURIComponent(originalRequestInfo)}`);
    }
    req.userId = claims.id;
    req.platform = claims.platform;
    res.locals.loggedIn = true;
    next();
};

/** For pages that work with and without a login: only sets res.locals.loggedIn. */
const checkIfUserIsLoggedIn = async (req: Request, res: Response, next: NextFunction) => {
    const claims = await readToken(req);
    res.locals.loggedIn = Boolean(claims);
    // For the IDE page: whose drafts in the browser this user may see.
    res.locals.userKey = claims?.id && claims.platform ? userKey(claims.id, claims.platform) : "";
    next();
};

export { requireUser, roleCheck, verifyToken, checkIfUserIsLoggedIn }
