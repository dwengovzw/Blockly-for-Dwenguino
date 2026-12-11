// Tests for A6 (REFACTORING_PLAN.md): the session cookie's lifetime and the secure flag.

import { describe, expect, it } from '@jest/globals';
import { cookieSecure, SESSION_MAX_AGE_MS } from '../../../../backend/config/session.config';
import jwt_settings from '../../../../backend/config/jwt.config';

describe('session cookie', () => {
    it('is secure in production unless COOKIE_SECURE=false', () => {
        expect(cookieSecure({ NODE_ENV: 'production' })).toBe(true);
        expect(cookieSecure({ NODE_ENV: 'production', COOKIE_SECURE: 'true' })).toBe(true);
        expect(cookieSecure({ NODE_ENV: 'production', COOKIE_SECURE: 'false' })).toBe(false);
    });

    it('is secure elsewhere only with COOKIE_SECURE=true', () => {
        expect(cookieSecure({ NODE_ENV: 'development' })).toBe(false);
        expect(cookieSecure({})).toBe(false);
        expect(cookieSecure({ NODE_ENV: 'development', COOKIE_SECURE: 'true' })).toBe(true);
    });

    it('lasts as long as the login token in it', () => {
        expect(SESSION_MAX_AGE_MS).toBe(jwt_settings.expiresIn * 1000);
        expect(SESSION_MAX_AGE_MS).toBe(24 * 60 * 60 * 1000);
    });
});
