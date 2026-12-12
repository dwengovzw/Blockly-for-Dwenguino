// Login with GitHub. Pupils get the student role.
import type { Request, Response } from "express";
import AbstractOAuthController from "./abstract.oauth.controller.js";
import MinimalUserInfo from "../datatypes/minimalUserInfo.js";
import db from "../config/db.config.js"
import { settings } from "../config/settings.js"

class GithubOAuthController extends AbstractOAuthController {
    constructor(){
        super(db.PLATFORMS.github);
    }

    providerSettings() {
        return settings.oauth.github
    }

    authorizeParams() {
        const scope = settings.oauth.github.defaultScope
        return scope ? { scope } : {}
    }

    // The GitHub API refuses requests without a User-Agent.
    userInfoHeaders() {
        return { "Accept": "application/vnd.github+json", "User-Agent": "Dwenguinoblockly" }
    }

    /** GitHub's GET /user: a numeric id, the login, and a name and email that may be empty. */
    toUserInfo(data: any) {
        if (data?.id === undefined || data?.id === null) return null
        return new MinimalUserInfo(String(data.id), db.PLATFORMS.github, data.name || data.login || "", "",
            data.email || "", [db.ROLES.student, db.ROLES.user])
    }

    // GitHub has no logout page: back to the IDE.
    logout(req: Request, res: Response){
        res.redirect(settings.serverUrl)
    }
}

export default GithubOAuthController;
