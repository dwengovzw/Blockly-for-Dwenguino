import type { Request, Response } from "express";
import OAuthState from "../datatypes/oauthState.js";
import db from "../config/db.config.js"
import AbstractOAuthController, { safeRedirectPath } from "./abstract.oauth.controller.js";

/** Whether the value names a login platform (db.PLATFORMS has the same keys and values). */
function isPlatform(platform: unknown): platform is string {
    return typeof platform === "string" && Object.values(db.PLATFORMS).includes(platform)
}

class OAuthController {
    oauthControllers: Record<string, AbstractOAuthController>
    constructor(oauthControllers: Record<string, AbstractOAuthController>){
        this.oauthControllers = oauthControllers
    }

    /**
     * This controller action is executed when a user presses the login button on our website.
     * It checks if the req.query.platform parameter exists and is a known platform.
     * Thereafter, it calls the login function of the respective OAuth provider.
     */
    login(req: Request, res: Response){
        let platform = req.query?.platform;
        let originalRequestInfo = req.query?.originalRequestInfo;
        if (!isPlatform(platform) || !this.oauthControllers[platform]){
            return res.status(401).send({ message: "Selected platform not supported!" });
        }
        let state: OAuthState;
        if (typeof originalRequestInfo === "string" && originalRequestInfo){
            let reqInfo
            try {
                reqInfo = JSON.parse(originalRequestInfo);
            } catch {
                return res.status(400).send({ message: "Invalid login request" });
            }
            state = new OAuthState(platform, safeRedirectPath(reqInfo?.originalTarget),
                typeof reqInfo?.originalQuery === "string" ? reqInfo.originalQuery : "");
        } else {
            state = new OAuthState(platform);
        }
        this.oauthControllers[state.platform].login(req, res, state);
    }

    /**
     * This controller action is executed on a redirect action from the OAuth provider
     */
    redirect(req: Request, res: Response) {
        let state
        try {
            state = typeof req.query?.state === "string" && req.query.state ? JSON.parse(req.query.state) : {}
        } catch {
            return res.status(400).send({ message: "Authentication failed! Invalid state" });
        }
        if (isPlatform(state?.platform) && this.oauthControllers[state.platform]){
            this.oauthControllers[state.platform].redirect(req, res, state);
        } else {
            res.status(401).send({ message: "Authentication failed! Unknown OAuth platform" });
        }
    }

    logout(req: Request, res: Response){
        let platform = req.platform
        req.session.token = null;
        this.oauthControllers[platform].logout(req, res)
    }

    getPlatforms(req: Request, res: Response){
        res.json(db.PLATFORMS)
    }
}

export { OAuthController }
