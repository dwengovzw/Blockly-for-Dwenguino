// Settings of the session cookie, which holds the login token (see abstract.oauth.controller.ts).

import jwt_settings from "./jwt.config.js";
import { loadSettings, settings } from "./settings.js";

/**
 * Cookies are sent only over HTTPS in production, unless COOKIE_SECURE=false; elsewhere only
 * with COOKIE_SECURE=true. The production site is served over HTTPS (by the proxy in front).
 * Without an argument: the app's own setting.
 */
export function cookieSecure(env?: NodeJS.ProcessEnv): boolean {
    return env ? loadSettings(env).cookieSecure : settings.cookieSecure;
}

/** The session ends when the login token expires: the cookie is useless after that. */
export const SESSION_MAX_AGE_MS = jwt_settings.expiresIn * 1000;
