/**
 * @jest-environment node
 */

// Every route with a body checks it (REFACTORING_PLAN.md A10.6): a bad body answers 400, and
// fields a schema does not name never reach a document.

import { describe, expect, it } from '@jest/globals';
import request from 'supertest';
import { ctx, useApp, loginCookie, createUser, program } from './route_helpers';

useApp('development');
const app = () => ctx.app;

/** Every [method, path] of the app, with the names of its handlers, also in mounted routers. */
function routes(stack, prefix = ''): { method: string, path: string, handlers: string[] }[] {
    const found = [];
    for (const layer of stack) {
        if (layer.route) {
            for (const method of Object.keys(layer.route.methods)) {
                found.push({ method, path: prefix + layer.route.path, handlers: layer.route.stack.map((l) => l.name) });
            }
        } else if (layer.name === 'router' && layer.handle?.stack) {
            // Express 5 keeps the path a router is mounted at in rawPath ("/" for app.use(router)).
            const mount = typeof layer.rawPath === 'string' && layer.rawPath !== '/' ? layer.rawPath : '';
            found.push(...routes(layer.handle.stack, prefix + mount));
        }
    }
    return found;
}

describe('schemas on every route with a body', () => {
    // The compile routes are checked by compile_guard.ts and answer with an error.log the IDE expects.
    const withoutSchema = (path: string) => path.includes('/utilities/');

    it('puts validateBody on every POST and PUT route, and on DELETE /user/account', () => {
        const all = routes(app().router.stack);
        expect(all.length).toBeGreaterThan(20);
        const needing = all.filter((r) => (['post', 'put'].includes(r.method) || r.path === '/user/account') && !withoutSchema(r.path));
        const missing = needing.filter((r) => !r.handlers.includes('validateRequestBody')).map((r) => `${r.method} ${r.path}`);
        expect(missing).toEqual([]);
        expect(needing.length).toBeGreaterThanOrEqual(15);
    });
});

describe('a bad body answers 400', () => {
    it.each([
        ['post', '/savedstates/save', { ...program('x'), cppCode: 'not a list' }],
        ['post', '/savedstates/save', { ...program('x'), view: 'sideways' }],
        ['put', '/savedstates/updateName', { uuid: 5, name: 'x' }],
        ['put', '/user/info', { acceptedTerms: 'yes' }],
        ['put', '/user/info', { birthdate: 'yesterday' }],
        ['delete', '/user/account', { confirm: 'yes' }],
        ['post', '/logging/event', { timestamp: 1, eventName: 5 }],
        ['post', '/logging/event', { timestamp: 1, eventName: 'runClicked', data: 'x'.repeat(300 * 1024) }],
        ['post', '/simulator', { xml: { block: 1 } }],
        ['post', '/', { xml: 5 }],
        ['post', '/readonly', { xml: [] }],
        ['post', '/portfolioitem', { xml: true }],
        ['post', '/openTextualProgram', {}],
        ['put', '/classgroup/add', { name: '' }],
        ['put', '/assignment/add/any', { name: 'a', studentTeams: 'everyone' }],
        ['put', '/assignment/favorite/any', { favorite: 'yes' }],
    ])('%s %s (case %#)', async (method, path, body) => {
        const user = await createUser('tess', ['user', 'teacher', 'student']);
        const res = await request(app())[method](path).set('Cookie', loginCookie(user)).send(body);
        expect(res.status).toBe(400);
        expect(res.body.message).toMatch(/^Invalid request/);
    });

    it('checks the portfolio item routes', async () => {
        const user = await createUser('tess', ['user', 'teacher', 'student']);
        const portfolio = await ctx.Portfolio.create({ name: 'p', items: [] });
        await ctx.User.updateOne({ _id: user._id }, { portfolios: [portfolio._id] });
        const cookie = loginCookie(user);
        const create = await request(app()).put(`/portfolio/${portfolio.uuid}/createItem`).set('Cookie', cookie).send({ __t: 'NoSuchType' });
        expect(create.status).toBe(400);
        const save = await request(app()).put(`/portfolio/${portfolio.uuid}/saveItem`).set('Cookie', cookie).send({ mdText: 'no uuid' });
        expect(save.status).toBe(400);
    });
});

describe('fields a schema does not name are left out', () => {
    it('saves a program for the logged-in user, whatever user the body names', async () => {
        const alice = await createUser('alice', ['user', 'student']);
        const bob = await createUser('bob', ['user', 'student']);
        const res = await request(app()).post('/savedstates/save').set('Cookie', loginCookie(alice))
            .send({ ...program('x'), user: String(bob._id), inPortfolio: true });
        expect(res.status).toBe(302);
        const saved = await ctx.SavedState.findOne({ name: 'x' }).lean();
        expect(String(saved.user)).toBe(String(alice._id));
        expect(saved.inPortfolio).toBe(false);
    });

    it('accepts the profile as the dashboard sends it, with fields the server ignores', async () => {
        const alice = await createUser('alice', ['user', 'student']);
        const res = await request(app()).put('/user/info').set('Cookie', loginCookie(alice)).send({
            loggedIn: true, firstname: 'Alice', lastname: null, email: '', birthdate: '', acceptedTerms: true,
            roles: ['admin'], platform: 'github', uuid: 'someone-else',
        });
        expect(res.status).toBe(200);
        const user = await ctx.User.findById(alice._id).lean();
        expect(user.roles.map((r) => r.name)).toEqual(['user', 'student']);
        expect(user.uuid).toBe(alice.uuid);
        expect(user.firstname).toBe('Alice');
    });
});
