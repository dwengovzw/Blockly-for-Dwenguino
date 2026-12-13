// The key under which the IDE keeps a logged-in user's drafts apart in the browser's storage
// (Blockly-for-Dwenguino/DwenguinoIDE/js/src/project/draft_store.ts).

import crypto from "crypto"
import jwt_settings from "../config/jwt.config.js"

/**
 * The same text for the same user, different for another. It is stored in browsers, also on
 * shared computers, so it must not tell who the user is: an HMAC of the login, not the login.
 */
export function userKey(userId: string, platform: string): string {
    return crypto.createHmac("sha256", jwt_settings.secret as string)
        .update(`draft-owner:${platform}:${userId}`)
        .digest("hex")
        .slice(0, 16)
}
