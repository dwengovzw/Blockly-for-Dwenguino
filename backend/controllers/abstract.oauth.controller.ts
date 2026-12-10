import jwt from "jsonwebtoken"
import jwt_settings from "../config/jwt.config.js";
import { User, IUser } from "../models/user.model.js"
import { IRole, Role } from "../models/role.model.js"
import crypto from "crypto"

/** Cookie that holds the OAuth nonce between login() and redirect(). */
const OAUTH_NONCE_COOKIE = "oauth_nonce"

/**
 * Returns a path on this site to go to after login, or "/" when the requested target could
 * lead to another site. A target like "@evil.com" or "//evil.com" would otherwise turn
 * "https://blockly.dwengo.org" + target into a link to evil.com.
 */
export function safeRedirectPath(target: unknown): string {
    if (typeof target !== "string" || !target.startsWith("/") || target.startsWith("//")
        || target.includes("\\") || /[\u0000-\u001f]/.test(target)) {
        return "/"
    }
    return target
}

/** The URL to send the user back to after login, on this site only. */
export function redirectUrlAfterLogin(authState): string {
    const query = typeof authState?.originalQuery === "string" && authState.originalQuery !== "" ? "?" + authState.originalQuery : ""
    return `${process.env.SERVER_URL}${safeRedirectPath(authState?.originalTarget)}${query}`
}


class AbstractOAuthController {
    platform: string
    oauthConfig: any
    constructor(platform:string, oauthConfig: any){
        if (new.target === AbstractOAuthController) {
            throw new TypeError("Cannot construct Abstract instances directly");
          }
        this.platform = platform
        this.oauthConfig = oauthConfig
    }

    
     /**
     * Redirect the user to the OAuth login url of the platform they have chosen
     * @param req express request
     * @param res express response
     * @param authState contains information about the OAuth provider to be used.
     */
    login(req, res, authState){
        if (authState.platform !== this.platform){
            return res.status(500).send({message: "Internal server error: platform name does not match controller."})
        }
        // Put a random nonce in both a cookie and the OAuth state; redirect() checks they match.
        // The session cookie is SameSite=Strict, so the browser leaves it out when the provider
        // redirects back: the nonce gets its own short-lived SameSite=Lax cookie.
        let nonce = crypto.randomBytes(32).toString('hex')
        res.cookie(OAUTH_NONCE_COOKIE, nonce, {
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.COOKIE_SECURE === "true",
            maxAge: 15 * 60 * 1000,
        })
        authState.nonce = nonce
        let authorizeUrl = 
        this.oauthConfig.authorizeUrlMap[this.platform](JSON.stringify(authState))
        res.redirect(authorizeUrl);
    }

    /**
     * Checks the state the OAuth provider sent back: the platform must match and the nonce must
     * be the one stored in this browser's cookie at login (protects against login CSRF).
     * Sends an error response and returns false when a check fails: the caller must stop then.
     */
    verifyRedirect(req, res, authState): boolean {
        if (authState.platform !== this.platform){
            res.status(500).send({message: "Internal server error: platform name does not match controller."})
            return false
        }
        const expectedNonce = req.cookies?.[OAUTH_NONCE_COOKIE]
        res.clearCookie(OAUTH_NONCE_COOKIE) // a nonce can be used only once
        if (!expectedNonce || typeof authState.nonce !== "string" || authState.nonce !== expectedNonce){
            res.status(401).send({message: "Authentication failed! Please try logging in again."})
            return false
        }
        return true
    }

    /** Handles the redirect back from the OAuth provider. Subclasses start with verifyRedirect(). */
    redirect(req, res, authState): void {
        this.verifyRedirect(req, res, authState)
    } 


    logout(req, res){
        throw new Error("This method is abstract")
    }

    async signin(req, res, minUserInfo, authState) {
        // Check if user exists in system
        User.findOne({
            userId: minUserInfo.getUserId(),
            platform: minUserInfo.getPlatform()
        }).exec().then(async (u) => {
            let user:IUser = u as IUser
            
            // If user does not exist, create it
            if (!user){
                user = await this.createUser(req, res, minUserInfo) as IUser
                if (!user){
                    return res.status(500).send({message: "Unable to create user"})            
                }
            }
            
            let token = jwt.sign({id: user?.userId, platform: user?.platform }, jwt_settings.secret as string, {
                expiresIn: jwt_settings.expiresIn, // 24h
            })        
    
            req.session.token = token;
            //res.send(`<h1>Test</h1><p><a href="http://${process.env.SERVER_URL}${authState.originalTarget}${authState.originalQuery !== '' ? "?" + authState.originalQuery : ""}">Return to original page</a></p>`)
            if (user.acceptedTerms) {
                return res.redirect(redirectUrlAfterLogin(authState))
            } else {
                return res.redirect(`${process.env.SERVER_URL}/dashboard`)
            }
        }, (err)=>{
            console.log(`Promise rejected with ${err}`);
            return res.status(500).send({message: err})
        }).catch((err) => {
            return res.status(500).send({message: err})
        });
    }

    async createUser(req, res, minUserInfo){
        const roles: IRole[] = minUserInfo.getRoles().map(role => new Role({name: role}))
        const userInit: IUser = {
            userId: minUserInfo.getUserId(),
            platform: minUserInfo.getPlatform(),
            email: minUserInfo.getEmail(),
            firstname: minUserInfo.getFirstName(),
            lastname: minUserInfo.getLastName(),
            portfolios: [],
            roles: roles
        }
        const user = new User(userInit)
        try {
            let newUser = await user.save();
            // Return new user with roles populated.
            return newUser
        } catch (err){
            res.status(500).send({message: err});
        }
        
    }

}

export default AbstractOAuthController;