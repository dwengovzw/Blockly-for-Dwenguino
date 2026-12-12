// Login with LeerID (pupils in Flanders). Pupils get the student role.
import AbstractOAuthController from "./abstract.oauth.controller.js";
import MinimalUserInfo from "../datatypes/minimalUserInfo.js";
import db from "../config/db.config.js"
import { settings } from "../config/settings.js"

class LeerIdOAuthController extends AbstractOAuthController {
    constructor(){
        super(db.PLATFORMS.leerId);
    }

    providerSettings() {
        return settings.oauth.leerId
    }

    /** The user info has the LeerID as the first element of ov_leerid_uuid. */
    toUserInfo(data: any) {
        const leerId = Array.isArray(data?.ov_leerid_uuid) ? data.ov_leerid_uuid[0] : undefined
        if (typeof leerId !== "string" || !leerId) return null
        return new MinimalUserInfo(leerId, db.PLATFORMS.leerId, data.given_name ?? "", data.family_name ?? "", "",
            [db.ROLES.student, db.ROLES.user])
    }
}

export default LeerIdOAuthController;
