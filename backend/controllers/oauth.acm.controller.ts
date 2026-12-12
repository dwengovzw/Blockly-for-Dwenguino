// Login with ACM (the Flemish government's login, for teachers). Teachers get the teacher role.
import AbstractOAuthController from "./abstract.oauth.controller.js";
import MinimalUserInfo from "../datatypes/minimalUserInfo.js";
import db from "../config/db.config.js"
import { settings } from "../config/settings.js"

class ACMOAuthController extends AbstractOAuthController {
    constructor() {
        super(db.PLATFORMS.beACM)
    }

    /** The user info URL is LeerID's unless ACM_OAUTH_USERINFO_URL is set (config/settings.ts). */
    providerSettings() {
        return settings.oauth.beACM
    }

    /** OpenID Connect user info: the id is `sub`. */
    toUserInfo(data: any) {
        if (typeof data?.sub !== "string" || !data.sub) return null
        return new MinimalUserInfo(data.sub, db.PLATFORMS.beACM, data.given_name ?? "", data.family_name ?? "", "",
            [db.ROLES.teacher, db.ROLES.user])
    }
}

export default ACMOAuthController
