// Shared setup for the route tests (REFACTORING_PLAN.md, A4.2): the real Express app on an
// in-memory MongoDB, with real login cookies.

import { afterAll, beforeAll, beforeEach, expect } from '@jest/globals';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

const COOKIE_NAME = 'routes-test';
const COOKIE_SECRET = 'routes-test-cookie-secret';
const JWT_SECRET = 'routes-test-jwt-secret';

export const ctx: { app?: any, User?: any, SavedState?: any, Portfolio?: any } = {};

/**
 * Start the app as NODE_ENV=nodeEnv would, on an empty database for every test.
 * Call it once at the top of a test file: the server reads its settings when it is imported.
 */
export function useApp(nodeEnv: 'production' | 'development') {
    let mongo: MongoMemoryServer;
    beforeAll(async () => {
        process.env.NODE_ENV = nodeEnv;
        process.env.COOKIE_NAME = COOKIE_NAME;
        process.env.COOKIE_SECRET = COOKIE_SECRET;
        process.env.JWT_SECRET = JWT_SECRET;
        process.env.SERVER_URL = 'http://localhost';
        process.env.LOG_LEVEL = 'error';
        mongo = await MongoMemoryServer.create();
        await mongoose.connect(mongo.getUri('routes'));
        ({ app: ctx.app } = await import('../../../../backend/server'));
        ({ User: ctx.User } = await import('../../../../backend/models/user.model'));
        ({ SavedState: ctx.SavedState } = await import('../../../../backend/models/saved_state.model'));
        ({ Portfolio: ctx.Portfolio } = await import('../../../../backend/models/portfolio.model'));
    });
    afterAll(async () => {
        await mongoose.disconnect();
        await mongo.stop();
    });
    beforeEach(async () => {
        await mongoose.connection.db.dropDatabase();
    });
}

/** A signed cookie-session cookie, as cookie-session (keygrip, HMAC-SHA1) writes it. */
export function sessionCookie(session: object): string {
    const value = Buffer.from(JSON.stringify(session)).toString('base64');
    const signature = crypto.createHmac('sha1', COOKIE_SECRET).update(`${COOKIE_NAME}=${value}`).digest('base64')
        .replace(/\/|\+|=/g, (c) => ({ '/': '_', '+': '-', '=': '' }[c]));
    return `${COOKIE_NAME}=${value}; ${COOKIE_NAME}.sig=${signature}`;
}

/** The login cookie the OAuth login gives this user. */
export function loginCookie(user: { userId: string, platform: string }): string {
    const token = jwt.sign({ id: user.userId, platform: user.platform }, JWT_SECRET, { expiresIn: 3600 });
    return sessionCookie({ token });
}

/** A token signed like the real one, with other claims or another secret. */
export function signToken(claims: object, secret = JWT_SECRET): string {
    return jwt.sign(claims, secret);
}

export async function createUser(userId: string, roles: string[]) {
    return ctx.User.create({
        userId, platform: 'github', firstname: userId, lastname: 'Test',
        roles: roles.map((name) => ({ name })), acceptedTerms: true,
    });
}

export const program = (name: string) => ({
    name, blocklyXml: '<xml xmlns="https://developers.google.com/blockly/xml"></xml>',
    cppCode: [], view: 'blocks', scenario: 'moving', board: 'dwenguino',
});
