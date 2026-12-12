/**
 * @jest-environment node
 */

// The OAuth login per provider (REFACTORING_PLAN.md A10.7), through the real routes, with the
// provider's token and user info endpoints mocked: only fetch() to the provider is replaced.

import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import request from 'supertest';
import { ctx, useApp } from './route_helpers';

const PROVIDERS = {
    github: { prefix: 'GITHUB', platform: 'github' },
    leerId: { prefix: 'LEERID', platform: 'leerId' },
    beACM: { prefix: 'ACM', platform: 'beACM' },
};
for (const { prefix } of Object.values(PROVIDERS)) {
    const host = `https://${prefix.toLowerCase()}.example`;
    process.env[`${prefix}_OAUTH_CLIENT_ID`] = `${prefix}-client`;
    process.env[`${prefix}_OAUTH_CLIENT_SECRET`] = `${prefix}-secret`;
    process.env[`${prefix}_OAUTH_AUTHORIZE_URL`] = `${host}/authorize`;
    process.env[`${prefix}_OAUTH_TOKEN_URL`] = `${host}/token`;
    process.env[`${prefix}_OAUTH_USERINFO_URL`] = `${host}/userinfo`;
}
process.env.OAUTH_REDIRECT_URL = 'http://localhost/oauth/redirect';

useApp('production');
const app = () => ctx.app;

type Answer = { status?: number, body: unknown };
let answers: Record<string, Answer>;
let fetchMock;

beforeEach(() => {
    answers = {};
    fetchMock = jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        const answer = answers[url];
        if (!answer) throw new TypeError(`fetch failed: no answer for ${url}`);
        return new Response(JSON.stringify(answer.body), { status: answer.status ?? 200, headers: { 'Content-Type': 'application/json' } });
    });
});
afterEach(() => fetchMock.mockRestore());

/** Starts a login: the state and nonce cookie the provider and the browser would send back. */
async function startLogin(platform: string) {
    const res = await request(app()).get('/oauth/login').query({ platform });
    expect(res.status).toBe(302);
    const location = new URL(res.headers.location);
    const cookie = (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('oauth_nonce='));
    return { location, state: location.searchParams.get('state') as string, cookie: cookie.split(';')[0] };
}

async function finishLogin(platform: string, userinfo: unknown) {
    const prefix = Object.values(PROVIDERS).find((p) => p.platform === platform).prefix;
    const host = `https://${prefix.toLowerCase()}.example`;
    answers[`${host}/token`] = { body: { access_token: 'token-123' } };
    answers[`${host}/userinfo`] = { body: userinfo };
    const { state, cookie } = await startLogin(platform);
    // Secure cookies in production: the proxy in front says the request came over HTTPS.
    return request(app()).get('/oauth/redirect').query({ code: 'code-1', state }).set('Cookie', cookie).set('X-Forwarded-Proto', 'https');
}

describe.each([
    ['github', { id: 4242, login: 'octo', name: 'Octo Cat', email: 'octo@example.org' }, { userId: '4242', firstname: 'Octo Cat', roles: ['student', 'user'] }],
    ['leerId', { ov_leerid_uuid: ['leer-1'], given_name: 'Lea', family_name: 'Leerling' }, { userId: 'leer-1', firstname: 'Lea', lastname: 'Leerling', roles: ['student', 'user'] }],
    ['beACM', { sub: 'acm-7', given_name: 'Tim', family_name: 'Teacher' }, { userId: 'acm-7', firstname: 'Tim', lastname: 'Teacher', roles: ['teacher', 'user'] }],
])('login with %s', (platform, userinfo, expected) => {
    it('sends the user to the provider with the client id and a state, without the secret', async () => {
        const { location } = await startLogin(platform);
        const prefix = Object.values(PROVIDERS).find((p) => p.platform === platform).prefix;
        expect(location.searchParams.get('client_id')).toBe(`${prefix}-client`);
        expect(location.searchParams.get('redirect_uri')).toBe('http://localhost/oauth/redirect');
        expect(location.href).not.toContain('secret');
    });

    it('exchanges the code, creates the user and logs in', async () => {
        const res = await finishLogin(platform, userinfo);
        expect(res.status).toBe(302);
        expect(res.headers.location).toBe('http://localhost/dashboard'); // a new user first accepts the terms
        expect((res.headers['set-cookie'] as unknown as string[]).join(';')).toContain('routes-test=');

        const user = await ctx.User.findOne({ platform, userId: expected.userId }).lean();
        expect(user).toMatchObject({ firstname: expected.firstname, ...(expected.lastname ? { lastname: expected.lastname } : {}) });
        expect(user.roles.map((r) => r.name)).toEqual(expected.roles);

        const [tokenUrl, tokenRequest] = fetchMock.mock.calls[0];
        expect(String(tokenUrl)).not.toContain('secret');
        expect(tokenRequest.method).toBe('POST');
        const body = new URLSearchParams(String(tokenRequest.body));
        expect(body.get('client_secret')).toMatch(/-secret$/);
        expect(body.get('code')).toBe('code-1');
        expect(body.get('grant_type')).toBe('authorization_code');
        const [, userinfoRequest] = fetchMock.mock.calls[1];
        expect(userinfoRequest.headers.Authorization).toBe('Bearer token-123');
    });

    it('logs in an existing user without creating another', async () => {
        await finishLogin(platform, userinfo);
        await ctx.User.updateOne({ platform, userId: expected.userId }, { acceptedTerms: true });
        const res = await finishLogin(platform, userinfo);
        expect(res.status).toBe(302);
        expect(res.headers.location).toBe('http://localhost/');
        expect(await ctx.User.countDocuments({ platform })).toBe(1);
    });

    it('refuses the login when the token request fails', async () => {
        const prefix = Object.values(PROVIDERS).find((p) => p.platform === platform).prefix;
        answers[`https://${prefix.toLowerCase()}.example/token`] = { status: 400, body: { error: 'bad_verification_code' } };
        const { state, cookie } = await startLogin(platform);
        const res = await request(app()).get('/oauth/redirect').query({ code: 'code-1', state }).set('Cookie', cookie);
        expect(res.status).toBe(401);
        expect(await ctx.User.countDocuments({})).toBe(0);
    });

    it('refuses the login when the user info has no id', async () => {
        const res = await finishLogin(platform, { given_name: 'Nobody' });
        expect(res.status).toBe(401);
        expect(await ctx.User.countDocuments({})).toBe(0);
    });

    it('refuses a redirect without the nonce cookie, before asking the provider', async () => {
        const { state } = await startLogin(platform);
        const res = await request(app()).get('/oauth/redirect').query({ code: 'code-1', state });
        expect(res.status).toBe(401);
        expect(fetchMock).not.toHaveBeenCalled();
    });
});
