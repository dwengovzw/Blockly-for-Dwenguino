/**
 * @jest-environment node
 */

// Route tests (REFACTORING_PLAN.md, A4.2) with the app set up as in production: routes need a
// login, and saved programs stay with their owners.

import { describe, expect, it, beforeEach, jest } from '@jest/globals';
import request from 'supertest';
import { ctx, useApp, sessionCookie, loginCookie, signToken, createUser, program } from './route_helpers';

useApp('production');
const app = () => ctx.app;

describe('login', () => {
    const protectedRoutes: [string, string][] = [
        ['get', '/user/info'],
        ['get', '/savedstates/all'],
        ['post', '/savedstates/save'],
    ];

    it.each(protectedRoutes)('%s %s answers 401 without a login', async (method, path) => {
        const res = await request(app())[method](path);
        expect(res.status).toBe(401);
    });

    it('refuses a token signed with another secret', async () => {
        await createUser('alice', ['student']);
        const token = signToken({ id: 'alice', platform: 'github' }, 'not-the-secret');
        const res = await request(app()).get('/savedstates/all').set('Cookie', sessionCookie({ token }));
        expect(res.status).toBe(401);
    });

    it('refuses an expired token', async () => {
        await createUser('alice', ['student']);
        const token = signToken({ id: 'alice', platform: 'github', exp: Math.floor(Date.now() / 1000) - 60 });
        const res = await request(app()).get('/savedstates/all').set('Cookie', sessionCookie({ token }));
        expect(res.status).toBe(401);
    });

    it('refuses a session cookie with a wrong signature', async () => {
        await createUser('alice', ['student']);
        const cookie = loginCookie({ userId: 'alice', platform: 'github' }).replace(/\.sig=.*/, '.sig=forged');
        const res = await request(app()).get('/savedstates/all').set('Cookie', cookie);
        expect(res.status).toBe(401);
    });

    it('refuses a valid token for a user that does not exist', async () => {
        const res = await request(app()).get('/savedstates/all').set('Cookie', loginCookie({ userId: 'ghost', platform: 'github' }));
        expect(res.status).toBe(401);
    });

    it('lets a logged-in user in', async () => {
        const alice = await createUser('alice', ['student']);
        const res = await request(app()).get('/savedstates/all').set('Cookie', loginCookie(alice));
        expect(res.status).toBe(200);
        expect(res.body).toEqual([]);
    });
});


describe('error answers (A10.5): a status with {message} as JSON', () => {
    let alice, bob, uuid;
    const expectError = (res, status: number) => {
        expect(res.status).toBe(status);
        expect(res.headers['content-type']).toContain('application/json');
        expect(typeof res.body.message).toBe('string');
    };

    beforeEach(async () => {
        alice = await createUser('alice', ['user', 'student']);
        bob = await createUser('bob', ['user', 'student']);
        const save = await request(app()).post('/savedstates/save').set('Cookie', loginCookie(alice)).send(program('Alice program'));
        uuid = new URL(save.body.redirectUrl).searchParams.get('uuid');
    });

    it('answers 401 without a login', async () => {
        expectError(await request(app()).get('/user/info'), 401);
    });

    it('answers 400 for an invalid saved program', async () => {
        const res = await request(app()).post('/savedstates/save').set('Cookie', loginCookie(alice))
            .send({ ...program('x'), cppCode: 'not a list' });
        expectError(res, 400);
        expectError(await request(app()).put('/savedstates/updateName').set('Cookie', loginCookie(alice)).send({ uuid }), 400);
    });

    it("answers 403 for another user's program and 404 for one that does not exist", async () => {
        expectError(await request(app()).get('/savedstates/open').query({ uuid }).set('Cookie', loginCookie(bob)), 403);
        expectError(await request(app()).get('/savedstates/open').query({ uuid: 'nope' }).set('Cookie', loginCookie(bob)), 404);
        expectError(await request(app()).delete(`/savedstates/delete/${uuid}`).set('Cookie', loginCookie(bob)), 404);
        expectError(await request(app()).put('/savedstates/updateName').set('Cookie', loginCookie(bob)).send({ uuid, name: 'Mine' }), 404);
        const alices = await request(app()).get('/savedstates/all').set('Cookie', loginCookie(alice));
        expect(alices.body.map((p) => p.name)).toEqual(['Alice program']);
    });

    it('keeps answering an update of a deleted program with 204, as the IDE expects', async () => {
        await request(app()).delete(`/savedstates/delete/${uuid}`).set('Cookie', loginCookie(alice));
        const res = await request(app()).post('/savedstates/save').set('Cookie', loginCookie(alice)).send({ ...program('x'), uuid });
        expect(res.status).toBe(204);
    });

    it('answers 400 and 404 for users', async () => {
        expectError(await request(app()).put('/user/info').set('Cookie', loginCookie(alice)).send({ birthdate: 'not a date' }), 400);
        expectError(await request(app()).get(`/user/publicInfo/${bob.uuid}`).set('Cookie', loginCookie(alice)), 404);
        expectError(await request(app()).get('/user/publicInfo/nobody').set('Cookie', loginCookie(alice)), 404);
    });

    it('changes the own profile, not the roles', async () => {
        const res = await request(app()).put('/user/info').set('Cookie', loginCookie(alice))
            .send({ firstname: 'Alicia', lastname: 'T', email: 'a@example.org', acceptedTerms: true, roles: [{ name: 'admin' }] });
        expect(res.status).toBe(200);
        expect(res.body.firstname).toBe('Alicia');
        expect(res.body.roles.map((r) => r.name)).toEqual(['user', 'student']);
    });

    it('answers 400 for a bad event or a page request without code', async () => {
        expectError(await request(app()).post('/logging/event').send({ eventName: 'noSuchEvent' }), 400);
        expectError(await request(app()).post('/openTextualProgram').type('form').send({ state: '{}' }), 400);
        expectError(await request(app()).post('/openTextualProgram').type('form').send({ state: '{not json' }), 400);
    });

    it('answers 500 when an async handler fails unexpectedly (Express 5 passes it on, A10.10)', async () => {
        const find = jest.spyOn(ctx.SavedState, 'find').mockImplementationOnce((() => Promise.reject(new Error('database down'))) as any);
        try {
            const res = await request(app()).get('/savedstates/all').set('Cookie', loginCookie(alice));
            expectError(res, 500);
            expect(res.body.message).not.toContain('database down');
        } finally {
            find.mockRestore();
        }
    });

    it('answers 400 for a body that is not valid JSON', async () => {
        const res = await request(app()).post('/savedstates/save').set('Cookie', loginCookie(alice))
            .set('Content-Type', 'application/json').send('{"name": ');
        expectError(res, 400);
    });
});

describe('code view files', () => {
    // "New file" in the code view adds an empty file; saving a new program with it failed with 400.
    it('saves a new program with an empty file, and opens it with that file', async () => {
        const alice = await createUser('alice', ['student']);
        const body = { ...program('Two files'), view: 'text', cppCode: [{ filename: 'blocks.cpp', cppCode: 'void setup(){}' }, { filename: 'program.cpp', cppCode: '' }] };
        const res = await request(app()).post('/savedstates/save').set('Cookie', loginCookie(alice)).send(body);
        expect(res.status).toBe(302);
        const uuid = new URL(res.body.redirectUrl).searchParams.get('uuid');
        const saved = await ctx.SavedState.findOne({ uuid });
        expect(saved.cppCode.map((tab) => [tab.filename, tab.cppCode])).toEqual([['blocks.cpp', 'void setup(){}'], ['program.cpp', '']]);
    });
});

describe('request size', () => {
    // A large program used to fail with 413 at Express's default limit of 100 kB.
    const withComment = (kb: number) => ({ ...program('Large program'),
        blocklyXml: `<xml xmlns="https://developers.google.com/blockly/xml"><!--${'x'.repeat(kb * 1024)}--></xml>` });

    it('saves a program of 500 kB', async () => {
        const alice = await createUser('alice', ['student']);
        const res = await request(app()).post('/savedstates/save').set('Cookie', loginCookie(alice)).send(withComment(500));
        expect(res.status).toBe(302);
    });

    it('refuses a body over the limit (2 MB by default)', async () => {
        const alice = await createUser('alice', ['student']);
        const res = await request(app()).post('/savedstates/save').set('Cookie', loginCookie(alice)).send(withComment(2100));
        expect(res.status).toBe(413);
    });
});


describe('saved programs belong to their owner', () => {
    let alice, bob, aliceCookie, bobCookie, uuid;

    beforeEach(async () => {
        alice = await createUser('alice', ['user', 'student']);
        bob = await createUser('bob', ['user', 'student']);
        aliceCookie = loginCookie(alice);
        bobCookie = loginCookie(bob);
        const save = await request(app()).post('/savedstates/save').set('Cookie', aliceCookie).send(program('Alice program'));
        expect(save.status).toBe(302);
        uuid = new URL(save.body.redirectUrl).searchParams.get('uuid');
    });

    it('lists a program only for its owner', async () => {
        const mine = await request(app()).get('/savedstates/all').set('Cookie', aliceCookie);
        expect(mine.body.map((p) => p.name)).toEqual(['Alice program']);
        const others = await request(app()).get('/savedstates/all').set('Cookie', bobCookie);
        expect(others.body).toEqual([]);
    });

    it('opens a program for its owner only', async () => {
        expect((await request(app()).get('/savedstates/open').query({ uuid }).set('Cookie', aliceCookie)).status).toBe(200);
        expect((await request(app()).get('/savedstates/open').query({ uuid }).set('Cookie', bobCookie)).status).toBe(403);
    });

    it('does not let another user overwrite, rename or delete it', async () => {
        const overwrite = await request(app()).post('/savedstates/save').set('Cookie', bobCookie).send({ ...program('Bob was here'), scenario: 'wall', uuid });
        expect(overwrite.status).toBe(403); // not 204: that would tell the IDE the program is gone
        await request(app()).put('/savedstates/updateName').set('Cookie', bobCookie).send({ uuid, name: 'Renamed by Bob' });
        await request(app()).delete(`/savedstates/delete/${uuid}`).set('Cookie', bobCookie);
        const stored = await ctx.SavedState.findOne({ uuid });
        expect(stored?.name).toBe('Alice program');
        expect(stored?.scenario).toBe('moving');
    });

    it('gives the IDE page a key per user for the drafts in the browser, and none for a visitor (A11.3)', async () => {
        const key = async (cookie?: string[]) => {
            const req = request(app()).get('/');
            const page = await (cookie ? req.set('Cookie', cookie) : req);
            return page.text.match(/userKey: "([^"]*)"/)?.[1];
        };
        const alices = await key(aliceCookie);
        expect(alices).toMatch(/^[0-9a-f]{16}$/);
        expect(await key(aliceCookie)).toBe(alices);
        expect(await key(bobCookie)).not.toBe(alices);
        expect(await key()).toBe('');
        const opened = await request(app()).get('/savedstates/open').query({ uuid }).set('Cookie', aliceCookie);
        expect(opened.text).toContain(`userKey: "${alices}"`);
        expect(opened.text).not.toContain('alice'); // the key does not tell who the user is
    });

    describe('two windows on one program (A11.4)', () => {
        const save = (body: object) => request(app()).post('/savedstates/save').set('Cookie', aliceCookie).send({ ...program('x'), uuid, ...body });
        const openedRevision = async () => {
            const page = await request(app()).get('/savedstates/open').query({ uuid }).set('Cookie', aliceCookie);
            return page.text.match(/"revision":"([^"]*)"/)?.[1];
        };

        it('gives every save a revision, and the page the revision of what it opens', async () => {
            expect(await openedRevision()).toBe('');
            const first = await save({ baseRevision: '', scenario: 'wall' });
            expect(first.status).toBe(200);
            expect(first.body.revision).toMatch(/^[0-9a-f-]{36}$/);
            expect(await openedRevision()).toBe(first.body.revision);
            // The IDE may name the save itself, to know its own save again.
            const second = await save({ baseRevision: first.body.revision, revision: 'window-1-save-2' });
            expect(second.body.revision).toBe('window-1-save-2');
            expect((await ctx.SavedState.findOne({ uuid })).revision).toBe('window-1-save-2');
        });

        it('answers 409 to a save that is based on an older revision, and changes nothing', async () => {
            const first = await save({ baseRevision: '', scenario: 'wall' });
            const stale = await save({ baseRevision: '', scenario: 'conveyor' });
            expect(stale.status).toBe(409);
            expect(stale.body.revision).toBe(first.body.revision);
            expect(typeof stale.body.savedAt).toBe('string');
            expect((await ctx.SavedState.findOne({ uuid })).scenario).toBe('wall');
            // Based on what the account has, the same save is done.
            const again = await save({ baseRevision: first.body.revision, scenario: 'conveyor' });
            expect(again.status).toBe(200);
            expect((await ctx.SavedState.findOne({ uuid })).scenario).toBe('conveyor');
        });

        it('lets only one of two saves with the same base through', async () => {
            const answers = await Promise.all([save({ baseRevision: '', scenario: 'wall' }), save({ baseRevision: '', scenario: 'conveyor' })]);
            expect(answers.map((res) => res.status).sort()).toEqual([200, 409]);
        });

        it('saves without a base as before: an IDE page of before, or the user chose to overwrite', async () => {
            const first = await save({ baseRevision: '', scenario: 'wall' });
            const overwrite = await save({ scenario: 'conveyor' });
            expect(overwrite.status).toBe(200);
            expect(overwrite.body.revision).not.toBe(first.body.revision);
            expect((await ctx.SavedState.findOne({ uuid })).scenario).toBe('conveyor');
        });

        it('treats a program of before A11.4, without a revision, as never saved', async () => {
            await ctx.SavedState.collection.updateOne({ uuid }, { $unset: { revision: '' } });
            expect(await openedRevision()).toBe('');
            expect((await save({ baseRevision: 'something-else' })).status).toBe(409);
            expect((await save({ baseRevision: '' })).status).toBe(200);
        });

        it('keeps 204 for a deleted program and 403 for someone else\'s, and refuses a revision that is not a plain name', async () => {
            const bobs = await request(app()).post('/savedstates/save').set('Cookie', bobCookie).send({ ...program('x'), uuid, baseRevision: 'old' });
            expect(bobs.status).toBe(403);
            expect((await save({ revision: '<script>' })).status).toBe(400);
            await request(app()).delete(`/savedstates/delete/${uuid}`).set('Cookie', aliceCookie);
            expect((await save({ baseRevision: 'old' })).status).toBe(204);
        });
    });

    describe('what the user set in the scenarios (A11.5)', () => {
        const save = (body: object) => request(app()).post('/savedstates/save').set('Cookie', aliceCookie).send({ ...program('x'), uuid, ...body });
        const settings = { spyrograph: { color: '#ff0000' }, conveyor: { sensorPins: [4, 3, 2, 1, 0], buttonPins: [5, 6, 7, 8, 9] } };

        it('saves the settings per scenario and gives them to the page that opens the program', async () => {
            expect((await ctx.SavedState.findOne({ uuid })).toObject().scenarioSettings ?? {}).toEqual({}); // empty is not stored
            expect((await save({ scenarioSettings: settings })).status).toBe(200);
            expect((await ctx.SavedState.findOne({ uuid })).scenarioSettings).toEqual(settings);
            const page = await request(app()).get('/savedstates/open').query({ uuid }).set('Cookie', aliceCookie);
            expect(page.text).toContain('"scenarioSettings":{"spyrograph":{"color":"#ff0000"}');
        });

        it('saves them with a new program too', async () => {
            const created = await request(app()).post('/savedstates/save').set('Cookie', aliceCookie).send({ ...program('With settings'), scenarioSettings: settings });
            expect(created.status).toBe(302);
            const newUuid = new URL(created.body.redirectUrl).searchParams.get('uuid');
            expect((await ctx.SavedState.findOne({ uuid: newUuid })).scenarioSettings).toEqual(settings);
        });

        it('keeps the settings when an IDE page of before saves without them', async () => {
            await save({ scenarioSettings: settings });
            expect((await save({ scenario: 'wall' })).status).toBe(200);
            const stored = await ctx.SavedState.findOne({ uuid });
            expect(stored.scenario).toBe('wall');
            expect(stored.scenarioSettings).toEqual(settings);
        });

        it('opens a program of before, without settings, with none', async () => {
            await ctx.SavedState.collection.updateOne({ uuid }, { $unset: { scenarioSettings: '' } });
            const page = await request(app()).get('/savedstates/open').query({ uuid }).set('Cookie', aliceCookie);
            expect(page.status).toBe(200);
            expect(page.text).not.toContain('"scenarioSettings"'); // the IDE starts every scenario with its defaults
        });

        it.each([
            ['a nested object', { spyrograph: { color: { $gt: '' } } }],
            ['a name with a dollar', { spyrograph: { $where: 'x' } }],
            ['a name with a dot', { 'a.b': { color: 'red' } }],
            ['__proto__ as a name', JSON.parse('{"__proto__": {"color": "red"}}')],
            ['a long text', { spyrograph: { color: 'x'.repeat(201) } }],
            ['a long list', { conveyor: { sensorPins: Array(51).fill(1) } }],
            ['a list instead of scenarios', [1, 2, 3]],
        ])('refuses %s', async (_what, scenarioSettings) => {
            expect((await save({ scenarioSettings })).status).toBe(400);
            expect((await ctx.SavedState.findOne({ uuid })).toObject().scenarioSettings ?? {}).toEqual({}); // empty is not stored
        });
    });

    describe('what the user built in the scenarios (A12.4)', () => {
        const save = (body: object) => request(app()).post('/savedstates/save').set('Cookie', aliceCookie).send({ ...program('x'), uuid, ...body });
        const documents = {
            breadboard: { version: 2, data: { parts: [{ id: 'r1', type: 'resistor', ohm: 220, at: [3, 4] }], wires: [], note: null } },
            socialrobot: { version: 1, data: [] },
        };

        it('saves the documents per scenario and gives them to the page that opens the program', async () => {
            expect((await ctx.SavedState.findOne({ uuid })).toObject().scenarioDocuments ?? {}).toEqual({}); // empty is not stored
            expect((await save({ scenarioDocuments: documents })).status).toBe(200);
            expect((await ctx.SavedState.findOne({ uuid })).scenarioDocuments).toEqual(documents);
            const page = await request(app()).get('/savedstates/open').query({ uuid }).set('Cookie', aliceCookie);
            expect(page.text).toContain('"scenarioDocuments":{"breadboard":{"version":2,"data":{"parts":[{"id":"r1"');
        });

        it('saves them with a new program too', async () => {
            const created = await request(app()).post('/savedstates/save').set('Cookie', aliceCookie).send({ ...program('With a circuit'), scenarioDocuments: documents });
            expect(created.status).toBe(302);
            const newUuid = new URL(created.body.redirectUrl).searchParams.get('uuid');
            expect((await ctx.SavedState.findOne({ uuid: newUuid })).scenarioDocuments).toEqual(documents);
        });

        it('keeps the documents when an IDE page of before saves without them', async () => {
            await save({ scenarioDocuments: documents });
            expect((await save({ scenario: 'wall' })).status).toBe(200);
            const stored = await ctx.SavedState.findOne({ uuid });
            expect(stored.scenario).toBe('wall');
            expect(stored.scenarioDocuments).toEqual(documents);
        });

        it('removes them when the page saves none', async () => {
            await save({ scenarioDocuments: documents });
            expect((await save({ scenarioDocuments: {} })).status).toBe(200);
            expect((await ctx.SavedState.findOne({ uuid })).toObject().scenarioDocuments ?? {}).toEqual({});
        });

        it('opens a program of before, without documents, with none', async () => {
            const page = await request(app()).get('/savedstates/open').query({ uuid }).set('Cookie', aliceCookie);
            expect(page.status).toBe(200);
            expect(page.text).not.toContain('"scenarioDocuments":{"');
        });

        it('starts a program that names no scenario with the plain board', async () => {
            const created = await request(app()).post('/savedstates/save').set('Cookie', aliceCookie).send({ ...program('No scenario'), scenario: undefined });
            const newUuid = new URL(created.body.redirectUrl).searchParams.get('uuid');
            expect((await ctx.SavedState.findOne({ uuid: newUuid })).scenario).toBe('board');
        });

        const deep = (levels: number): unknown => (levels === 0 ? 1 : [deep(levels - 1)]);
        it.each([
            ['a document without a version', { breadboard: { data: {} } }],
            ['a version that is no whole number from 1', { breadboard: { version: 0.5, data: {} } }],
            ['a version as text', { breadboard: { version: '1', data: {} } }],
            ['something next to version and data', { breadboard: { version: 1, data: {}, more: 1 } }],
            ['a name with a dollar', { breadboard: { version: 1, data: { $where: 'x' } } }],
            ['a name with a dot', { breadboard: { version: 1, data: { 'a.b': 1 } } }],
            ['a name with a dollar deeper in', { breadboard: { version: 1, data: { parts: [{ ok: { $gt: '' } }] } } }],
            ['__proto__ as a name', { breadboard: { version: 1, data: JSON.parse('{"__proto__": {"a": 1}}') } }],
            ['constructor as a name', { breadboard: { version: 1, data: { constructor: { prototype: {} } } } }],
            ['a scenario name with a dot', { 'a.b': { version: 1, data: {} } }],
            ['data that is too long', { breadboard: { version: 1, data: { text: 'x'.repeat(100001) } } }],
            ['data that is too deep', { breadboard: { version: 1, data: deep(13) } }],
            ['too many scenarios', Object.fromEntries(Array.from({ length: 21 }, (_, i) => ['s' + i, { version: 1, data: {} }]))],
            ['a list instead of scenarios', [1, 2, 3]],
            ['a text instead of a document', { breadboard: 'circuit' }],
        ])('refuses %s', async (_what, scenarioDocuments) => {
            expect((await save({ scenarioDocuments })).status).toBe(400);
            expect((await ctx.SavedState.findOne({ uuid })).toObject().scenarioDocuments ?? {}).toEqual({});
        });

        it('accepts data at the limits', async () => {
            const atLimits = { breadboard: { version: 100000, data: deep(12) }, other: { version: 1, data: 'x'.repeat(99998) } };
            expect((await save({ scenarioDocuments: atLimits })).status).toBe(200);
            expect((await ctx.SavedState.findOne({ uuid })).scenarioDocuments).toEqual(atLimits);
        });
    });

    it('tells the IDE whether the opened program is the user\'s own', async () => {
        const page = await request(app()).get('/savedstates/open').query({ uuid }).set('Cookie', aliceCookie);
        expect(page.text).toContain('ownProgram: true');
    });

    it('lets the owner rename and delete it', async () => {
        await request(app()).put('/savedstates/updateName').set('Cookie', aliceCookie).send({ uuid, name: 'New name' });
        expect((await ctx.SavedState.findOne({ uuid }))?.name).toBe('New name');
        await request(app()).delete(`/savedstates/delete/${uuid}`).set('Cookie', aliceCookie);
        expect(await ctx.SavedState.findOne({ uuid })).toBeNull();
    });

    it('refuses MongoDB operators instead of a uuid', async () => {
        const res = await request(app()).get('/savedstates/open?uuid[$ne]=x').set('Cookie', bobCookie);
        expect(res.status).toBe(400);
    });
});


describe('a share link to a program (A15.5)', () => {
    let alice, bob, aliceCookie, bobCookie, uuid;
    const share = (cookie: string[], shared: boolean, id = uuid) => request(app()).put('/savedstates/share').set('Cookie', cookie).send({ uuid: id, shared });
    const path = (url: string) => new URL(url).pathname;
    const state = (page: { text: string }) => JSON.parse(page.text.match(/editorState: (\{.*\})\s*$/m)![1]);
    const expectError = (res, status: number) => {
        expect(res.status).toBe(status);
        expect(typeof res.body.message).toBe('string');
    };

    beforeEach(async () => {
        alice = await createUser('alice', ['user', 'student']);
        bob = await createUser('bob', ['user', 'student']);
        aliceCookie = loginCookie(alice);
        bobCookie = loginCookie(bob);
        const documents = { breadboard: { version: 2, data: { parts: [{ id: 'r1', type: 'resistor', ohm: 220, at: [3, 4] }], wires: [] } } };
        const save = await request(app()).post('/savedstates/save').set('Cookie', aliceCookie)
            .send({ ...program('Alice program'), board: 'dwenguino', scenario: 'breadboard', scenarioDocuments: documents });
        uuid = new URL(save.body.redirectUrl).searchParams.get('uuid');
    });

    it('is made by the owner only, and is the same link when asked twice', async () => {
        expect((await request(app()).put('/savedstates/share').send({ uuid, shared: true })).status).toBe(401);
        expectError(await share(bobCookie, true), 404);
        expectError(await share(aliceCookie, true, 'nope'), 404);
        expectError(await request(app()).put('/savedstates/share').set('Cookie', aliceCookie).send({ uuid }), 400);
        const first = await share(aliceCookie, true);
        expect(first.status).toBe(200);
        expect(path(first.body.shareUrl)).toMatch(/^\/savedstates\/shared\/[A-Za-z0-9_-]{24}$/);
        expect((await share(aliceCookie, true)).body.shareUrl).toBe(first.body.shareUrl);
    });

    it('opens for a visitor without a login as a project of their own, with board, scenario and circuit', async () => {
        const { shareUrl } = (await share(aliceCookie, true)).body;
        const page = await request(app()).get(path(shareUrl));
        expect(page.status).toBe(200);
        expect(page.headers['cache-control']).toBe('no-store');
        expect(page.headers['referrer-policy']).toBe('no-referrer');
        const opened = state(page);
        expect(opened).toMatchObject({ name: 'Alice program', board: 'dwenguino', scenario: 'breadboard', scenarioDocuments: { breadboard: { version: 2 } } });
        // Nothing leads back to the original or its owner.
        expect(Object.keys(opened).sort()).toEqual(['blocklyXml', 'board', 'cppCode', 'name', 'scenario', 'scenarioDocuments', 'scenarioSettings', 'socialRobotXml', 'view']);
        expect(page.text).toContain('savedProgramUUID: ""');
        expect(page.text).not.toContain(uuid);
        expect(page.text).not.toContain(String(alice._id));
        // Another user gets the same, and saving it makes a program of their own.
        const bobs = await request(app()).get(path(shareUrl)).set('Cookie', bobCookie);
        expect(state(bobs).name).toBe('Alice program');
        expect(bobs.text).not.toContain(uuid);
    });

    it('shows the program as it is now', async () => {
        const { shareUrl } = (await share(aliceCookie, true)).body;
        await request(app()).put('/savedstates/updateName').set('Cookie', aliceCookie).send({ uuid, name: 'Corrected' });
        expect(state(await request(app()).get(path(shareUrl))).name).toBe('Corrected');
        // A save keeps the link.
        await request(app()).post('/savedstates/save').set('Cookie', aliceCookie).send({ ...program('x'), uuid });
        expect((await request(app()).get(path(shareUrl))).status).toBe(200);
    });

    it('stops when the owner stops it or deletes the program; a new link is another one', async () => {
        const { shareUrl } = (await share(aliceCookie, true)).body;
        expectError(await share(bobCookie, false), 404);
        expect((await request(app()).get(path(shareUrl))).status).toBe(200);
        expect((await share(aliceCookie, false)).body).toEqual({ shareUrl: '' });
        expect((await request(app()).get(path(shareUrl))).status).toBe(404);
        const again = (await share(aliceCookie, true)).body.shareUrl;
        expect(again).not.toBe(shareUrl);
        await request(app()).delete(`/savedstates/delete/${uuid}`).set('Cookie', aliceCookie);
        expect((await request(app()).get(path(again))).status).toBe(404);
    });

    it('answers 404 to a code that is none, also one that is a query', async () => {
        await share(aliceCookie, true);
        for (const code of ['x', 'a'.repeat(24), 'undefined', '%7B%22%24ne%22%3A%22%22%7D']) {
            expect((await request(app()).get(`/savedstates/shared/${code}`)).status).toBe(404);
        }
        // A page for who clicked the link, in the language asked for.
        const gone = await request(app()).get(`/savedstates/shared/${'a'.repeat(24)}`).query({ lang: 'en' });
        expect(gone.headers['content-type']).toContain('text/html');
        expect(gone.text).toContain('This link no longer works');
        expect((await request(app()).get(`/savedstates/shared/${'a'.repeat(24)}`)).text).toContain('Deze link werkt niet meer');
    });

    it('gives the link to the owner alone: in the page of the program, not in lists or to who else may open it', async () => {
        const { shareUrl } = (await share(aliceCookie, true)).body;
        const code = path(shareUrl).split('/').pop();
        const own = await request(app()).get('/savedstates/open').query({ uuid }).set('Cookie', aliceCookie);
        expect(state(own).shareUrl).toBe(shareUrl);
        expect(state(own).shareId).toBeUndefined();
        const list = await request(app()).get('/savedstates/all').set('Cookie', aliceCookie);
        expect(JSON.stringify(list.body)).not.toContain(code);
        expect((await ctx.SavedState.findOne({ uuid })).shareId).toBeUndefined(); // not read unless asked for
    });
});

describe('a starter project: fixed parts in the copies of a share link (A15.6)', () => {
    let alice, bob, aliceCookie, bobCookie, uuid;
    const share = (body: object) => request(app()).put('/savedstates/share').set('Cookie', aliceCookie).send({ uuid, ...body });
    const path = (url: string) => new URL(url).pathname;
    const state = (page: { text: string }) => JSON.parse(page.text.match(/editorState: (\{.*\})\s*$/m)![1]);
    const blocks = '<xml xmlns="https://developers.google.com/blockly/xml"><block type="setup_loop_structure" id="a" x="10" y="10"><statement name="SETUP"><block type="dwenguino_lcd" id="b"><value name="text"><shadow type="text" id="c"><field name="TEXT">a &gt; b</field></shadow></value></block></statement></block></xml>';

    beforeEach(async () => {
        alice = await createUser('alice', ['user', 'teacher']);
        bob = await createUser('bob', ['user', 'student']);
        aliceCookie = loginCookie(alice);
        bobCookie = loginCookie(bob);
        const save = await request(app()).post('/savedstates/save').set('Cookie', aliceCookie).send({ ...program('Starter'), blocklyXml: blocks });
        uuid = new URL(save.body.redirectUrl).searchParams.get('uuid');
    });

    it('gives a plain copy when nothing is fixed', async () => {
        const { shareUrl } = (await share({ shared: true })).body;
        const opened = state(await request(app()).get(path(shareUrl)));
        expect(opened.fixed).toBeUndefined();
        expect(opened.blocklyXml).toBe(blocks);
    });

    it('fixes in the copy what the owner chose, and the blocks in the XML itself', async () => {
        const { shareUrl } = (await share({ shared: true, starter: { parts: ['circuit', 'blocks'], unlockable: true } })).body;
        const opened = state(await request(app()).get(path(shareUrl)));
        expect(opened.fixed).toEqual({ parts: ['blocks', 'circuit'], unlockable: true });
        expect(opened.blocklyXml.match(/deletable="false" movable="false" editable="false"/g)).toHaveLength(3);
        expect(opened.blocklyXml).toContain('<field name="TEXT">a &gt; b</field>');
        // The owner's own program stays free, and its page knows the choice.
        const own = state(await request(app()).get('/savedstates/open').query({ uuid }).set('Cookie', aliceCookie));
        expect(own.blocklyXml).toBe(blocks);
        expect(own.fixed).toBeUndefined();
        expect(own.starter).toEqual({ parts: ['blocks', 'circuit'], unlockable: true });
    });

    it('changes the choice while the link stays, and keeps it when sharing stops', async () => {
        const { shareUrl } = (await share({ shared: true, starter: { parts: ['board'] } })).body;
        expect((await share({ shared: true, starter: { parts: ['scenario', 'code'], unlockable: false } })).body.shareUrl).toBe(shareUrl);
        expect(state(await request(app()).get(path(shareUrl))).fixed).toEqual({ parts: ['code', 'scenario'], unlockable: false });
        expect((await share({ shared: true })).body.shareUrl).toBe(shareUrl); // no choice sent: as it was
        expect(state(await request(app()).get(path(shareUrl))).fixed.parts).toEqual(['code', 'scenario']);
        await share({ shared: false });
        expect(state(await request(app()).get('/savedstates/open').query({ uuid }).set('Cookie', aliceCookie)).starter.parts).toEqual(['code', 'scenario']);
        await share({ shared: true, starter: null });
        expect((await ctx.SavedState.findOne({ uuid })).starter).toBeNull();
    });

    it('refuses a choice that is none', async () => {
        for (const starter of [{ parts: ['everything'] }, { parts: 'blocks' }, { parts: [], more: 1 }, 'blocks', { parts: ['blocks'], unlockable: 'yes' }]) {
            expect((await share({ shared: true, starter })).status).toBe(400);
        }
    });

    it('keeps what is fixed in the copy a pupil saves, lets it be taken away, and passes it on in a link of the copy', async () => {
        const fixed = { parts: ['circuit'], unlockable: false };
        const saved = await request(app()).post('/savedstates/save').set('Cookie', bobCookie).send({ ...program('My copy'), fixed });
        const copy = new URL(saved.body.redirectUrl).searchParams.get('uuid');
        expect(state(await request(app()).get('/savedstates/open').query({ uuid: copy }).set('Cookie', bobCookie)).fixed).toEqual(fixed);
        // A save without the field keeps it.
        await request(app()).post('/savedstates/save').set('Cookie', bobCookie).send({ ...program('x'), uuid: copy });
        expect((await ctx.SavedState.findOne({ uuid: copy })).fixed).toEqual(fixed);
        // A link of the copy: what was fixed stays fixed, with what its owner adds.
        const link = await request(app()).put('/savedstates/share').set('Cookie', bobCookie).send({ uuid: copy, shared: true, starter: { parts: ['board'], unlockable: true } });
        expect(state(await request(app()).get(path(link.body.shareUrl))).fixed).toEqual({ parts: ['circuit', 'board'], unlockable: false });
        await request(app()).post('/savedstates/save').set('Cookie', bobCookie).send({ ...program('x'), uuid: copy, fixed: null });
        expect((await ctx.SavedState.findOne({ uuid: copy })).fixed).toBeNull();
        expect((await request(app()).post('/savedstates/save').set('Cookie', bobCookie).send({ ...program('x'), uuid: copy, fixed: { parts: ['x'] } })).status).toBe(400);
    });
});

describe('the lesson toolbox: what the copies of a share link do not offer (A15.7)', () => {
    let alice, aliceCookie, uuid;
    const share = (body: object) => request(app()).put('/savedstates/share').set('Cookie', aliceCookie).send({ uuid, ...body });
    const path = (url: string) => new URL(url).pathname;
    const state = (page: { text: string }) => JSON.parse(page.text.match(/editorState: (\{.*\})\s*$/m)![1]);

    beforeEach(async () => {
        alice = await createUser('alice', ['user', 'teacher']);
        aliceCookie = loginCookie(alice);
        const save = await request(app()).post('/savedstates/save').set('Cookie', aliceCookie).send(program('Lesson'));
        uuid = new URL(save.body.redirectUrl).searchParams.get('uuid');
    });

    it('gives the copy what is hidden, with or without fixed parts, and the owner the choice', async () => {
        const hidden = { categories: ['catFunctions'], blocks: ['dwenguino_servo'], breadboard: ['servo'] };
        const { shareUrl } = (await share({ shared: true, starter: { parts: [], unlockable: true, hidden } })).body;
        const opened = state(await request(app()).get(path(shareUrl)));
        expect(opened.fixed).toEqual({ parts: [], unlockable: true, hidden });
        expect(opened.blocklyXml).not.toContain('deletable="false"');
        expect(state(await request(app()).get('/savedstates/open').query({ uuid }).set('Cookie', aliceCookie)).starter.hidden).toEqual(hidden);
        await share({ shared: true, starter: { parts: ['board'], unlockable: false, hidden: { categories: [], blocks: [], breadboard: [] } } });
        expect(state(await request(app()).get(path(shareUrl))).fixed).toEqual({ parts: ['board'], unlockable: false });
    });

    it('refuses names that are none, and keeps what a copy hides in its saves', async () => {
        expect((await share({ shared: true, starter: { parts: [], hidden: { blocks: ['<b>'] } } })).status).toBe(400);
        expect((await share({ shared: true, starter: { parts: [], hidden: { toolbox: [] } } })).status).toBe(400);
        const fixed = { parts: [], unlockable: false, hidden: { categories: [], blocks: ['dwenguino_lcd'], breadboard: [] } };
        const saved = await request(app()).post('/savedstates/save').set('Cookie', aliceCookie).send({ ...program('Copy'), fixed });
        const copy = new URL(saved.body.redirectUrl).searchParams.get('uuid');
        expect((await ctx.SavedState.findOne({ uuid: copy })).fixed).toEqual(fixed);
    });
});

describe('routes switched off in production', () => {
    // CLASSROOM_FEATURES defaults to off outside development (config/settings.ts).
    it.each(['/classgroup/all', '/assignment/all/x', '/portfolio/mine'])('%s does not exist', async (path) => {
        const teacher = await createUser('tess', ['user', 'teacher']);
        const res = await request(app()).get(path).set('Cookie', loginCookie(teacher));
        expect(res.status).toBe(404);
    });
});

describe('dashboard page in production', () => {
    it('tells the dashboard that class groups and portfolios are off', async () => {
        const res = await request(app()).get('/dashboard/home');
        expect(res.text).toContain('features: { classroom: false }');
    });

    it.each(['/dashboard', '/dashboard/', '/dashboard/portfolios/mine'])('serves the dashboard app at %s', async (path) => {
        const res = await request(app()).get(path);
        expect(res.status).toBe(200);
        expect(res.text).toContain('features: { classroom: false }');
    });
});

describe('settings in production (A10.1)', () => {
    it('has no test logins', async () => {
        const platforms = await request(app()).get('/oauth/platforms');
        expect(Object.values(platforms.body)).not.toContain('test');
        const login = await request(app()).get('/oauth/login?platform=test&userId=admin');
        expect(login.status).toBe(401);
    });

    it('sends the security headers and HSTS', async () => {
        const res = await request(app()).get('/healthz');
        expect(res.headers['content-security-policy']).toContain("default-src 'self'");
        expect(res.headers['strict-transport-security']).toBeDefined();
    });
});

describe('logging', () => {
    it('hands out a session id without a login', async () => {
        const res = await request(app()).get('/logging/newSessionId');
        expect(res.status).toBe(200);
        expect(res.text).toMatch(/^[0-9a-f-]{36}$/);
    });
});

// A9.1: the IDE shows these file names in the page. Any site can post to /openTextualProgram.
describe('file names of the code view', () => {
    const htmlName = '<img src=x onerror="alert(1)">a.cpp';
    const cleanName = 'img srcx onerroralert(1)a.cpp';
    const editorStateIn = (page: string) => JSON.parse(page.match(/editorState: (.*)\r?\n/)![1].replace(/,\s*$/, ''));

    it('/openTextualProgram keeps only the safe characters of the file name', async () => {
        const res = await request(app()).post('/openTextualProgram').type('form')
            .send({ state: JSON.stringify({ code: 'void setup(){}\nvoid loop(){}', filename: htmlName }) });
        expect(res.status).toBe(200);
        expect(editorStateIn(res.text).cppCode).toEqual([{ cppCode: 'void setup(){}\nvoid loop(){}', filename: cleanName }]);
    });

    it('/openTextualProgram names a program without a file name program.cpp', async () => {
        const res = await request(app()).post('/openTextualProgram').type('form')
            .send({ state: JSON.stringify({ code: 'int x;' }) });
        expect(editorStateIn(res.text).cppCode[0].filename).toBe('program.cpp');
    });

    it('a saved program keeps only the safe characters of its file names', async () => {
        const alice = await createUser('alice', ['user', 'student']);
        const save = await request(app()).post('/savedstates/save').set('Cookie', loginCookie(alice))
            .send({ ...program('Text program'), view: 'text', cppCode: [{ filename: htmlName, cppCode: 'int x;' }] });
        expect(save.status).toBe(302);
        const uuid = new URL(save.body.redirectUrl).searchParams.get('uuid');
        expect((await ctx.SavedState.findOne({ uuid })).cppCode[0].filename).toBe(cleanName);
    });
});
