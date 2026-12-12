// The OAuth login, the same for every provider (REFACTORING_PLAN.md A10.7):
//   1. login(): send the user to the provider, with a state that holds a nonce;
//   2. redirect(): check the state, exchange the code for an access token, fetch the user info;
//   3. signin(): find or create the user, put a login token in the session, go back.
// A provider (oauth.github.controller.ts, ...) only adds its settings and reads its user info.

import type { Request, Response } from "express"
import jwt from "jsonwebtoken"
import crypto from "crypto"
import jwt_settings from "../config/jwt.config.js";
import { User, IUser } from "../models/user.model.js"
import { IRole, Role } from "../models/role.model.js"
import { cookieSecure } from "../config/session.config.js"
import { settings, type OAuthProviderSettings } from "../config/settings.js"
import MinimalUserInfo from "../datatypes/minimalUserInfo.js"
import { logger } from "../utils/logger.js"
import type OAuthState from "../datatypes/oauthState.js"

/** Cookie that holds the OAuth nonce between login() and redirect(). */
const OAUTH_NONCE_COOKIE = "oauth_nonce"

/** How long a request to a provider may take. */
const PROVIDER_TIMEOUT_MS = 10000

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
export function redirectUrlAfterLogin(authState: Partial<OAuthState> | undefined): string {
    const query = typeof authState?.originalQuery === "string" && authState.originalQuery !== "" ? "?" + authState.originalQuery : ""
    return `${settings.serverUrl}${safeRedirectPath(authState?.originalTarget)}${query}`
}

/** A failed step of the login; the user sees "Authentication failed!". */
class LoginFailed extends Error {}

abstract class AbstractOAuthController {
    platform: string

    constructor(platform: string){
        this.platform = platform
    }

    /** The provider's URLs, client id and secret (config/settings.ts). */
    abstract providerSettings(): OAuthProviderSettings

    /** The provider's user info as the user to sign in, or null when it is not usable. */
    abstract toUserInfo(data: any): MinimalUserInfo | null

    /** Extra parameters of the authorize URL. */
    authorizeParams(): Record<string, string> {
        const provider = this.providerSettings()
        const params: Record<string, string> = {}
        if (provider.defaultScope) params.scope = provider.defaultScope
        if (provider.responseTypes) params.response_type = provider.responseTypes
        return params
    }

    /** Headers for the user info request, besides the access token. */
    userInfoHeaders(): Record<string, string> {
        return {}
    }

    /**
     * Redirect the user to the OAuth login url of the platform they have chosen
     * @param authState where to go back to after login; gets a nonce here.
     */
    login(req: Request, res: Response, authState: OAuthState): void | Promise<void> {
        if (authState.platform !== this.platform){
            res.status(500).send({message: "Internal server error: platform name does not match controller."})
            return
        }
        // Put a random nonce in both a cookie and the OAuth state; redirect() checks they match.
        // The session cookie is SameSite=Strict, so the browser leaves it out when the provider
        // redirects back: the nonce gets its own short-lived SameSite=Lax cookie.
        let nonce = crypto.randomBytes(32).toString('hex')
        res.cookie(OAUTH_NONCE_COOKIE, nonce, {
            httpOnly: true,
            sameSite: "lax",
            secure: cookieSecure(),
            maxAge: 15 * 60 * 1000,
        })
        authState.nonce = nonce
        const provider = this.providerSettings()
        const params = new URLSearchParams({
            client_id: provider.clientId,
            redirect_uri: settings.oauthRedirectUrl,
            state: JSON.stringify(authState),
            ...this.authorizeParams(),
        })
        res.redirect(`${provider.authorizeUrl}?${params}`);
    }

    /**
     * Checks the state the OAuth provider sent back: the platform must match and the nonce must
     * be the one stored in this browser's cookie at login (protects against login CSRF).
     * Sends an error response and returns false when a check fails: the caller must stop then.
     */
    verifyRedirect(req: Request, res: Response, authState: OAuthState): boolean {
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

    /** Handles the redirect back from the OAuth provider. */
    async redirect(req: Request, res: Response, authState: OAuthState) {
        if (!this.verifyRedirect(req, res, authState)) return
        try {
            const code = req.query?.code
            if (typeof code !== "string" || !code) {
                throw new LoginFailed("no code in the redirect")
            }
            const accessToken = await this.exchangeCode(code)
            const userInfo = this.toUserInfo(await this.fetchUserInfo(accessToken))
            if (!userInfo) {
                throw new LoginFailed("the user info has no usable id")
            }
            await this.signin(req, res, userInfo, authState)
        } catch (error) {
            // Only the step and the status: the provider's answers can hold personal data.
            logger.warn(`Login with ${this.platform} failed: ${error instanceof LoginFailed ? error.message : error?.name}`)
            if (!res.headersSent) {
                res.status(401).send({ message: "Authentication failed!" })
            }
        }
    }

    /** Exchanges the code for an access token. The client secret goes in the body, never in the URL. */
    async exchangeCode(code: string): Promise<string> {
        const provider = this.providerSettings()
        const response = await fetch(provider.tokenUrl, {
            method: "POST",
            headers: { "Accept": "application/json", "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
                client_id: provider.clientId,
                client_secret: provider.clientSecret,
                code,
                grant_type: "authorization_code",
                redirect_uri: settings.oauthRedirectUrl,
            }),
            signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
        })
        if (!response.ok) {
            throw new LoginFailed(`the token request answered ${response.status}`)
        }
        const body: { access_token?: unknown } = await response.json().catch(() => ({}))
        if (typeof body?.access_token !== "string") {
            throw new LoginFailed("the token response has no access token")
        }
        return body.access_token as string
    }

    async fetchUserInfo(accessToken: string): Promise<unknown> {
        const response = await fetch(this.providerSettings().userinfoUrl, {
            headers: { "Accept": "application/json", "Authorization": `Bearer ${accessToken}`, ...this.userInfoHeaders() },
            signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
        })
        if (!response.ok) {
            throw new LoginFailed(`the user info request answered ${response.status}`)
        }
        return response.json()
    }

    /** After logout: the provider's logout page when it has one, else the IDE. */
    logout(req: Request, res: Response){
        const provider = this.providerSettings()
        if (!provider.logoutUrl) {
            return res.redirect(settings.serverUrl)
        }
        const params = new URLSearchParams({ client_id: provider.clientId, post_logout_redirect_uri: settings.oauthPostLogoutRedirect })
        res.redirect(`${provider.logoutUrl}?${params}`)
    }

    /** Finds or creates the user, puts a login token in the session and goes back. */
    async signin(req: Request, res: Response, minUserInfo: MinimalUserInfo, authState: OAuthState) {
        let user: IUser = await User.findOne({ userId: minUserInfo.getUserId(), platform: minUserInfo.getPlatform() })
        if (!user){
            try {
                user = await this.createUser(minUserInfo)
            } catch (error) {
                // Two first logins at the same moment: the unique index lets one create the user.
                if (error?.code !== 11000) throw error
                user = await User.findOne({ userId: minUserInfo.getUserId(), platform: minUserInfo.getPlatform() })
            }
        }
        req.session.token = jwt.sign({id: user.userId, platform: user.platform }, jwt_settings.secret as string, {
            expiresIn: jwt_settings.expiresIn, // 24h
        })
        // A new user first accepts the terms in the dashboard.
        res.redirect(user.acceptedTerms ? redirectUrlAfterLogin(authState) : `${settings.serverUrl}/dashboard`)
    }

    async createUser(minUserInfo: MinimalUserInfo): Promise<IUser> {
        const roles: IRole[] = minUserInfo.getRoles().map(role => new Role({name: role}))
        return new User({
            userId: minUserInfo.getUserId(),
            platform: minUserInfo.getPlatform(),
            email: minUserInfo.getEmail(),
            firstname: minUserInfo.getFirstName(),
            lastname: minUserInfo.getLastName(),
            portfolios: [],
            roles: roles
        }).save()
    }
}

export default AbstractOAuthController;
