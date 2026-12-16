/**
 * @jest-environment node
 */

// Route tests per role for class groups, assignments and portfolios (REFACTORING_PLAN.md A10.3).
// Every uuid a request names is checked against the logged-in user.

import { describe, expect, it, beforeEach } from '@jest/globals';
import request from 'supertest';
import { ctx, useApp, loginCookie, createUser, program } from './route_helpers';

useApp('development');
const app = () => ctx.app;

const as = (user) => ({
    get: (path: string) => request(app()).get(path).set('Cookie', loginCookie(user)),
    put: (path: string, body: object = {}) => request(app()).put(path).set('Cookie', loginCookie(user)).send(body),
    post: (path: string, body: object = {}) => request(app()).post(path).set('Cookie', loginCookie(user)).send(body),
    delete: (path: string, body: object = {}) => request(app()).delete(path).set('Cookie', loginCookie(user)).send(body),
});

let tess, tom, sam, sara, otto;

/** A class group of tess with sam and sara as students; otto is in no class. */
async function classOfTess() {
    await as(tess).put('/classgroup/add', { name: 'Class 1A', description: '' });
    const [group] = (await as(tess).get('/classgroup/all')).body;
    for (const student of [sam, sara]) {
        expect((await as(student).put(`/classgroup/join/${group.sharingCode}`)).status).toBe(200);
        expect((await as(tess).put(`/classgroup/${group.uuid}/approve/${student.uuid}`)).status).toBe(200);
    }
    return group;
}

beforeEach(async () => {
    tess = await createUser('tess', ['user', 'teacher']);
    tom = await createUser('tom', ['user', 'teacher']);
    sam = await createUser('sam', ['user', 'student']);
    sara = await createUser('sara', ['user', 'student']);
    otto = await createUser('otto', ['user', 'student']);
});

describe('class groups', () => {
    it('needs a name', async () => {
        expect((await as(tess).put('/classgroup/add', { description: 'no name' })).status).toBe(400);
    });

    it('lets students join with the code, and the teacher approve, reject and remove them', async () => {
        await as(tess).put('/classgroup/add', { name: 'Class 1A' });
        const [group] = (await as(tess).get('/classgroup/all')).body;
        await as(sam).put(`/classgroup/join/${group.sharingCode}`);
        await as(sara).put(`/classgroup/join/${group.sharingCode}`);
        await as(sara).put(`/classgroup/join/${group.sharingCode}`); // twice: still one request

        const pending = await as(tess).get(`/classgroup/pending/${group.uuid}`);
        expect(pending.status).toBe(200);
        expect(pending.body.map((s) => s.firstname).sort()).toEqual(['sam', 'sara']);
        expect(Object.keys(pending.body[0]).sort()).toEqual(['firstname', 'lastname', 'uuid']);

        expect((await as(tess).put(`/classgroup/${group.uuid}/approve/${sam.uuid}`)).status).toBe(200);
        expect((await as(tess).delete(`/classgroup/${group.uuid}/reject/${sara.uuid}`)).status).toBe(200);
        expect((await as(tess).get(`/classgroup/students/${group.uuid}`)).body.map((s) => s.firstname)).toEqual(['sam']);
        expect((await as(tess).get(`/classgroup/pending/${group.uuid}`)).body).toEqual([]);

        const mine = await as(sam).get('/classgroup/mine');
        expect(mine.body.classGroups.map((g) => g.name)).toEqual(['Class 1A']);

        expect((await as(tess).delete(`/classgroup/${group.uuid}/delete/${sam.uuid}`)).status).toBe(200);
        expect((await as(tess).get(`/classgroup/students/${group.uuid}`)).body).toEqual([]);
    });

    it('answers 404 for a code that does not exist', async () => {
        expect((await as(sam).put('/classgroup/join/NOSUCHCODE')).status).toBe(404);
    });

    it('tells a student the name of the class behind a join link, and nothing else', async () => {
        const group = await classOfTess();
        const invite = await as(otto).get(`/classgroup/invite/${group.sharingCode}`);
        expect(invite.status).toBe(200);
        expect(invite.body).toEqual({ name: 'Class 1A', state: 'new' });
        expect((await as(sam).get(`/classgroup/invite/${group.sharingCode}`)).body.state).toBe('member');
        await as(otto).put(`/classgroup/join/${group.sharingCode}`);
        expect((await as(otto).get(`/classgroup/invite/${group.sharingCode}`)).body.state).toBe('pending');
    });

    it('keeps the invite for students: no answer without a login, to a teacher or for a wrong code', async () => {
        const group = await classOfTess();
        expect((await request(app()).get(`/classgroup/invite/${group.sharingCode}`)).status).toBe(401);
        expect((await as(tom).get(`/classgroup/invite/${group.sharingCode}`)).status).toBe(403);
        expect((await as(otto).get('/classgroup/invite/NOSUCHCODE')).status).toBe(404);
    });

    it('lets a student leave, and answers 404 for a class the student is not in', async () => {
        const group = await classOfTess();
        expect((await as(sam).delete(`/classgroup/leave/${group.uuid}`)).status).toBe(200);
        expect((await as(sam).get('/classgroup/mine')).body.classGroups).toEqual([]);
        expect((await as(otto).delete(`/classgroup/leave/${group.uuid}`)).status).toBe(404);
    });

    it("keeps another teacher out of a class group", async () => {
        const group = await classOfTess();
        for (const [method, path] of [
            ['get', `/classgroup/${group.uuid}`],
            ['get', `/classgroup/students/${group.uuid}`],
            ['get', `/classgroup/pending/${group.uuid}`],
            ['put', `/classgroup/${group.uuid}/approve/${otto.uuid}`],
            ['delete', `/classgroup/${group.uuid}/reject/${sam.uuid}`],
            ['delete', `/classgroup/${group.uuid}/delete/${sam.uuid}`],
            ['delete', `/classgroup/delete/${group.uuid}`],
            ['get', `/assignment/all/${group.uuid}`],
            ['put', `/assignment/add/${group.uuid}`],
        ]) {
            const res = await as(tom)[method](path, { name: 'x', studentTeams: [] });
            expect({ path, status: res.status }).toEqual({ path, status: 404 });
        }
        expect((await as(tess).get(`/classgroup/students/${group.uuid}`)).body).toHaveLength(2);
    });

    it("shows a class group's members by name only", async () => {
        const group = await classOfTess();
        const res = await as(tess).get(`/classgroup/${group.uuid}`);
        expect(res.status).toBe(200);
        for (const member of [...res.body.students, ...res.body.ownedBy]) {
            expect(Object.keys(member).sort()).toEqual(['_id', 'firstname', 'lastname', 'uuid']);
        }
    });
});

describe('assignments', () => {
    async function assignmentOfTess(group, teams = [[sam]]) {
        const res = await as(tess).put(`/assignment/add/${group.uuid}`, {
            name: 'Robot', description: 'Build a robot',
            studentTeams: teams.map((students) => ({ students: students.map((s) => ({ uuid: s.uuid })) })),
        });
        expect(res.status).toBe(200);
        return res.body.uuid;
    }

    it('gives each team a portfolio that the team and the teacher can open, and no one else', async () => {
        const group = await classOfTess();
        await assignmentOfTess(group);
        const shared = await as(tess).get('/portfolio/sharedWithMe');
        expect(shared.body.length).toBeGreaterThan(0);
        const portfolio = (await as(sam).get('/portfolio/mine')).body.find((p) => p.name === 'Robot');
        expect(portfolio).toBeDefined();

        expect((await as(sam).get(`/portfolio/${portfolio.uuid}`)).status).toBe(200);
        expect((await as(tess).get(`/portfolio/${portfolio.uuid}`)).status).toBe(200);
        expect((await as(sara).get(`/portfolio/${portfolio.uuid}`)).status).toBe(403);
        expect((await as(tom).get(`/portfolio/${portfolio.uuid}`)).status).toBe(403);
    });

    it('refuses a team with a student from outside the class', async () => {
        const group = await classOfTess();
        const res = await as(tess).put(`/assignment/add/${group.uuid}`, {
            name: 'Robot', studentTeams: [{ students: [{ uuid: otto.uuid }] }],
        });
        expect(res.status).toBe(400);
    });

    it("does not change another class group's assignment through this class group", async () => {
        const group = await classOfTess();
        const uuid = await assignmentOfTess(group);
        await as(tom).put('/classgroup/add', { name: 'Tom class' });
        const [tomsGroup] = (await as(tom).get('/classgroup/all')).body;
        const res = await as(tom).put(`/assignment/add/${tomsGroup.uuid}`, { uuid, name: 'Taken', studentTeams: [] });
        expect(res.status).toBe(404);
        expect((await as(tom).delete(`/assignment/${uuid}`)).status).toBe(404);
        expect((await as(tom).put(`/assignment/favorite/${uuid}`, { favorite: true })).status).toBe(404);
        const all = await as(tess).get(`/assignment/all/${group.uuid}`);
        expect(all.body.map((a) => [a.name, a.starred])).toEqual([['Robot', false]]);
    });

    it('updates the teams, and gives a removed team its portfolio when it has items', async () => {
        const group = await classOfTess();
        const uuid = await assignmentOfTess(group, [[sam], [sara]]);
        const samsPortfolio = (await as(sam).get('/portfolio/mine')).body.find((p) => p.name === 'Robot');
        await as(sam).put(`/portfolio/${samsPortfolio.uuid}/createItem`, { __t: 'TextItem', name: 'notes', mdText: 'hi' });
        const sarasPortfolio = (await as(sara).get('/portfolio/mine')).body.find((p) => p.name === 'Robot');

        // Keep no team: sam's portfolio (with an item) stays his, sara's (empty) goes.
        const res = await as(tess).put(`/assignment/add/${group.uuid}`, { uuid, name: 'Robot', studentTeams: [] });
        expect(res.status).toBe(200);
        expect((await as(sam).get(`/portfolio/${samsPortfolio.uuid}`)).status).toBe(200);
        expect((await as(sara).get(`/portfolio/${sarasPortfolio.uuid}`)).status).toBe(404);
    });

    it('stars and deletes an assignment of the teacher', async () => {
        const group = await classOfTess();
        const uuid = await assignmentOfTess(group);
        expect((await as(tess).put(`/assignment/favorite/${uuid}`, { favorite: true })).status).toBe(200);
        expect((await as(tess).get(`/assignment/all/${group.uuid}`)).body[0].starred).toBe(true);
        expect((await as(tess).delete(`/assignment/${uuid}`)).status).toBe(200);
        expect((await as(tess).get(`/assignment/all/${group.uuid}`)).body).toEqual([]);
    });
});

describe('portfolio items', () => {
    let alice, bob, alicePortfolio, bobPortfolio, bobItem;

    beforeEach(async () => {
        alice = await createUser('alice', ['user', 'student']);
        bob = await createUser('bob', ['user', 'student']);
        alicePortfolio = await ctx.Portfolio.create({ name: 'Alice portfolio', items: [], sharedWith: [tess._id] });
        bobPortfolio = await ctx.Portfolio.create({ name: 'Bob portfolio', items: [] });
        await ctx.User.updateOne({ _id: alice._id }, { portfolios: [alicePortfolio._id] });
        await ctx.User.updateOne({ _id: bob._id }, { portfolios: [bobPortfolio._id] });
        bobItem = (await as(bob).put(`/portfolio/${bobPortfolio.uuid}/createItem`, { __t: 'TextItem', name: 'secret', mdText: 'bob only' })).body;
    });

    it('creates an item with only the allowed fields', async () => {
        const res = await as(alice).put(`/portfolio/${alicePortfolio.uuid}/createItem`,
            { __t: 'TextItem', name: 'note', mdText: 'hello', uuid: bobItem.uuid, children: [bobItem] });
        expect(res.status).toBe(200);
        expect(res.body.uuid).not.toBe(bobItem.uuid);
        expect(res.body.children).toEqual([]); // an item of another portfolio is not linked
        expect(res.body.mdText).toBe('hello');
    });

    it("does not save or delete an item of another portfolio through one's own", async () => {
        const save = await as(alice).put(`/portfolio/${alicePortfolio.uuid}/saveItem`, { uuid: bobItem.uuid, mdText: 'changed' });
        expect(save.status).toBe(404);
        const del = await as(alice).delete(`/portfolio/${alicePortfolio.uuid}/deleteItem/${bobItem.uuid}`);
        expect(del.status).toBe(404);
        const bobs = await as(bob).get(`/portfolio/${bobPortfolio.uuid}`);
        expect(bobs.body.items.map((i) => i.mdText)).toEqual(['bob only']);
    });

    it('saves and deletes an item of the portfolio', async () => {
        const item = (await as(alice).put(`/portfolio/${alicePortfolio.uuid}/createItem`, { __t: 'TextItem', name: 'n', mdText: 'a' })).body;
        const save = await as(alice).put(`/portfolio/${alicePortfolio.uuid}/saveItem`, { ...item, mdText: 'b' });
        expect(save.status).toBe(200);
        expect(save.body.mdText).toBe('b');
        expect((await as(alice).delete(`/portfolio/${alicePortfolio.uuid}/deleteItem/${item.uuid}`)).status).toBe(200);
    });

    it('shows the users a portfolio is shared with by name only', async () => {
        const res = await as(alice).get(`/portfolio/${alicePortfolio.uuid}`);
        expect(res.body.sharedWith.map((u) => Object.keys(u).sort())).toEqual([['_id', 'firstname', 'lastname', 'uuid']]);
    });

    it('opens a program in a portfolio for whoever can open the portfolio', async () => {
        const item = (await as(alice).put(`/portfolio/${alicePortfolio.uuid}/createItem`, { __t: 'BlocklyProgram', name: 'prog' })).body;
        const uuid = item.savedState.uuid;
        expect((await as(alice).get(`/savedstates/open?uuid=${uuid}`)).status).toBe(200);
        expect((await as(tess).get(`/savedstates/open?uuid=${uuid}`)).status).toBe(200); // shared with tess
        expect((await as(bob).get(`/savedstates/open?uuid=${uuid}`)).status).toBe(403);
        expect((await as(bob).get('/savedstates/open?uuid=no-such-program')).status).toBe(404);
    });

    it('lets someone a portfolio is shared with save a copy of its program, not the program itself (A11.1)', async () => {
        const item = (await as(alice).put(`/portfolio/${alicePortfolio.uuid}/createItem`, { __t: 'BlocklyProgram', name: 'prog' })).body;
        const uuid = item.savedState.uuid;
        expect((await as(alice).get(`/savedstates/open?uuid=${uuid}`)).text).toContain('ownProgram: true');
        expect((await as(tess).get(`/savedstates/open?uuid=${uuid}`)).text).toContain('ownProgram: false');
        const changed = { name: 'x', blocklyXml: '<xml></xml>', cppCode: [], view: 'blocks', scenario: 'wall', board: 'dwenguino' };
        expect((await as(tess).post('/savedstates/save', { ...changed, uuid })).status).toBe(403);
        expect((await ctx.SavedState.findOne({ uuid }))?.scenario).not.toBe('wall');
        const copy = await as(tess).post('/savedstates/save', { ...changed, name: 'My copy' });
        expect(copy.status).toBe(302);
        expect(await ctx.SavedState.countDocuments({ user: tess._id, name: 'My copy' })).toBe(1);
    });
});

describe('public user info', () => {
    it('gives a name only to users who share a class group', async () => {
        await classOfTess();
        expect((await as(tess).get(`/user/publicInfo/${sam.uuid}`)).body).toEqual({ firstname: 'sam', lastname: 'Test', uuid: sam.uuid });
        expect((await as(sam).get(`/user/publicInfo/${tess.uuid}`)).status).toBe(200);
        expect((await as(tom).get(`/user/publicInfo/${sam.uuid}`)).status).toBe(404);
        expect((await as(otto).get(`/user/publicInfo/${sam.uuid}`)).status).toBe(404);
    });
});

describe('saving a program still works next to portfolios', () => {
    it('saves a program in the account', async () => {
        expect((await as(sam).post('/savedstates/save', program('p'))).status).toBe(302);
    });
});
