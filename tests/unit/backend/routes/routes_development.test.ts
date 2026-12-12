/**
 * @jest-environment node
 */

// Route tests (REFACTORING_PLAN.md, A4.2) for the class group, assignment and portfolio routes,
// mounted with CLASSROOM_FEATURES (on in development): role checks and portfolio owners. More per
// role in classroom.test.ts.

import { describe, expect, it } from '@jest/globals';
import request from 'supertest';
import { ctx, useApp, loginCookie, createUser } from './route_helpers';

useApp('development');
const app = () => ctx.app;

describe('login', () => {
    it.each([['get', '/portfolio/mine'], ['get', '/classgroup/all'], ['get', '/classgroup/mine'], ['get', '/assignment/all/x']])(
        '%s %s answers 401 without a login', async (method, path) => {
            const res = await request(app())[method](path);
            expect(res.status).toBe(401);
        });
});

describe('roles', () => {
    it('refuses teacher routes to a student', async () => {
        const student = await createUser('sam', ['user', 'student']);
        for (const [method, path] of [['get', '/classgroup/all'], ['put', '/classgroup/add'], ['get', '/assignment/all/x']]) {
            const res = await request(app())[method](path).set('Cookie', loginCookie(student)).send({});
            expect({ path, status: res.status }).toEqual({ path, status: 403 });
        }
    });

    it('refuses student routes to a teacher', async () => {
        const teacher = await createUser('tess', ['user', 'teacher']);
        const res = await request(app()).get('/classgroup/mine').set('Cookie', loginCookie(teacher));
        expect(res.status).toBe(403);
    });

    it('lets a teacher list and create class groups', async () => {
        const teacher = await createUser('tess', ['user', 'teacher']);
        const cookie = loginCookie(teacher);
        expect((await request(app()).get('/classgroup/all').set('Cookie', cookie)).status).toBe(200);
        const add = await request(app()).put('/classgroup/add').set('Cookie', cookie).send({ name: 'Class 1A', description: 'test' });
        expect(add.status).toBe(200);
        const all = await request(app()).get('/classgroup/all').set('Cookie', cookie);
        expect(all.body.map((group) => group.name)).toEqual(['Class 1A']);
    });

    it('does not show one teacher the class groups of another', async () => {
        const tess = await createUser('tess', ['user', 'teacher']);
        const tom = await createUser('tom', ['user', 'teacher']);
        await request(app()).put('/classgroup/add').set('Cookie', loginCookie(tess)).send({ name: 'Tess class', description: '' });
        const all = await request(app()).get('/classgroup/all').set('Cookie', loginCookie(tom));
        expect(all.status).toBe(200);
        expect(all.body).toEqual([]);
    });
});


describe('portfolios belong to their owner', () => {
    it('shows a portfolio to its owner and to users it is shared with, not to others', async () => {
        const alice = await createUser('alice', ['user', 'student']);
        const bob = await createUser('bob', ['user', 'student']);
        const carol = await createUser('carol', ['user', 'student']);
        const portfolio = await ctx.Portfolio.create({ name: 'Alice portfolio', items: [], sharedWith: [carol._id] });
        alice.portfolios = [portfolio._id];
        await alice.save();

        const get = (user) => request(app()).get(`/portfolio/${portfolio.uuid}`).set('Cookie', loginCookie(user));
        expect((await get(alice)).status).toBe(200);
        expect((await get(bob)).status).toBe(403);

        const mine = await request(app()).get('/portfolio/mine').set('Cookie', loginCookie(alice));
        expect(mine.body.map((p) => p.name)).toEqual(['Alice portfolio']);
        const bobs = await request(app()).get('/portfolio/mine').set('Cookie', loginCookie(bob));
        expect(bobs.body).toEqual([]);
    });

    it('does not let another user add or delete items', async () => {
        const alice = await createUser('alice', ['user', 'student']);
        const bob = await createUser('bob', ['user', 'student']);
        const portfolio = await ctx.Portfolio.create({ name: 'Alice portfolio', items: [] });
        alice.portfolios = [portfolio._id];
        await alice.save();
        const cookie = loginCookie(bob);
        const create = await request(app()).put(`/portfolio/${portfolio.uuid}/createItem`).set('Cookie', cookie)
            .send({ __t: 'TextItem', name: 'x', data: 'x' });
        expect(create.status).toBe(403);
        const del = await request(app()).delete(`/portfolio/${portfolio.uuid}/deleteItem/x`).set('Cookie', cookie);
        expect(del.status).toBe(403);
    });

    it('answers 404 for a portfolio that does not exist', async () => {
        const alice = await createUser('alice', ['user', 'student']);
        const res = await request(app()).get('/portfolio/no-such-uuid').set('Cookie', loginCookie(alice));
        expect(res.status).toBe(404);
    });
});

describe('dashboard page in development', () => {
    it('tells the dashboard that class groups and portfolios are on', async () => {
        const res = await request(app()).get('/dashboard/home');
        expect(res.text).toContain('features: { classroom: true }');
    });
});

describe('settings in development (A10.1)', () => {
    it('offers the test logins', async () => {
        const res = await request(app()).get('/oauth/platforms');
        expect(Object.values(res.body)).toContain('test');
    });

    it('logs in as a test user', async () => {
        await ctx.User.create({ userId: 'teacher1', platform: 'test', roles: [{ name: 'teacher' }], acceptedTerms: true });
        const res = await request(app()).get('/oauth/login?platform=test&userId=teacher1');
        expect(res.status).toBe(302);
        expect(res.headers['set-cookie']?.join(';')).toContain('routes-test=');
    });

    it('logs out a test user, and sends a visitor without a login to the dashboard', async () => {
        const user = await ctx.User.create({ userId: 'teacher1', platform: 'test', roles: [{ name: 'teacher' }], acceptedTerms: true });
        const out = await request(app()).get('/oauth/logout').set('Cookie', loginCookie(user));
        expect(out.status).toBe(302);
        const anonymous = await request(app()).get('/oauth/logout');
        expect(anonymous.status).toBe(302);
        expect(anonymous.headers.location).toMatch(/^http:\/\/localhost\/dashboard\?originalRequestInfo=/);
    });

    it('sends the same security headers as production, without HSTS', async () => {
        const res = await request(app()).get('/healthz');
        expect(res.headers['content-security-policy']).toContain("default-src 'self'");
        expect(res.headers['strict-transport-security']).toBeUndefined();
    });
});
