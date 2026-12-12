// The test logins (/oauth/login?platform=test&userId=teacher1): sign in as an existing test user
// without a provider. Only with TEST_LOGINS=true, which settings.ts refuses in production.
import { User } from "../models/user.model.js";
import AbstractOAuthController from "./abstract.oauth.controller.js";
import MinimalUserInfo from "../datatypes/minimalUserInfo.js";
import db from "../config/db.config.js"
import { settings } from "../config/settings.js"

const TEST_PLATFORM = (db.PLATFORMS as Record<string, string>).test ?? "test"

class MockAuthController extends AbstractOAuthController {
    constructor(){
        super(TEST_PLATFORM);
    }

    providerSettings() {
        return { clientId: "", clientSecret: "", authorizeUrl: "", tokenUrl: "", userinfoUrl: "", defaultScope: "", responseTypes: "", logoutUrl: "" }
    }

    toUserInfo(): MinimalUserInfo | null {
        return null
    }

    /** Signs in as the test user in ?userId=, without a provider. */
    async login(req, res, authState){
        // Second lock: the route only exists with TEST_LOGINS=true.
        if (!settings.testLogins){
            return res.status(404).send({message: "Not found"})
        }
        const userId = req.query?.userId
        if (typeof userId !== "string" || !userId){
            return res.status(401).send({message: "Authentication failed"})
        }
        try {
            const user = await User.findOne({userId: userId, platform: TEST_PLATFORM})
            if (!user){
                return res.status(401).send({message: "User does not exist"})
            }
            await this.signin(req, res, new MinimalUserInfo(user.userId, TEST_PLATFORM, "", "", "", []), authState)
        } catch (error) {
            res.status(500).send({message: "Login failed"})
        }
    }

    // The test login does not use the OAuth redirect: only run the general checks.
    async redirect(req, res, authState) {
        this.verifyRedirect(req, res, authState)
    }

    logout(req, res){
        res.redirect(settings.serverUrl)
    }
}

export default MockAuthController;
