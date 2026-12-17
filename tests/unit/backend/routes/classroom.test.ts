/**
 * @jest-environment node
 */

// Route tests per role for class groups, assignments and portfolios (REFACTORING_PLAN.md A10.3).
// Every uuid a request names is checked against the logged-in user.

import { describe, expect, it, beforeEach } from '@jest/globals';
import request from 'supertest';
import { ctx, useApp, loginCookie, createUser, program } from './route_helpers';
import { ProjectVersion } from '../../../../backend/models/project_version.model';
import { MAX_VERSIONS } from '../../../../shared/types/project_version';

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

describe('assignments: the pupil starts, works and hands in (A15.10)', () => {
    const XML = '<xml xmlns="https://developers.google.com/blockly/xml"><block type="setup_loop_structure" id="a"></block></xml>';
    /** A saved project of a user; gives its uuid. */
    async function projectOf(user, name, extra: object = {}) {
        const res = await as(user).post('/savedstates/save', { ...program(name), blocklyXml: XML, ...extra });
        return new URL(res.body.redirectUrl).searchParams.get('uuid');
    }
    async function assignment(group, extra: object = {}) {
        const res = await as(tess).put(`/assignment/add/${group.uuid}`, { name: 'Traffic light', description: 'Make it blink', studentTeams: [], ...extra });
        expect(res.status).toBe(200);
        return res.body.uuid;
    }

    it('keeps a deadline and a starter project of the teacher, and refuses a starter of someone else', async () => {
        const group = await classOfTess();
        const starter = await projectOf(tess, 'Start here');
        const deadline = '2031-05-01T10:00:00.000Z';
        const uuid = await assignment(group, { starter, deadline });
        const [seen] = (await as(tess).get(`/assignment/all/${group.uuid}`)).body;
        expect(seen.starter).toEqual({ uuid: starter, name: 'Start here' });
        expect(seen.deadline).toBe(deadline);
        expect([seen.handedIn, seen.pupils]).toEqual([0, 2]);

        const toms = await projectOf(tom, 'Not yours');
        const refused = await as(tess).put(`/assignment/add/${group.uuid}`, { uuid, name: 'Changed', starter: toms, studentTeams: [] });
        expect(refused.status).toBe(400);
        expect((await as(tess).get(`/assignment/all/${group.uuid}`)).body[0].name).toBe('Traffic light');
        expect((await as(tess).put(`/assignment/add/${group.uuid}`, { uuid, name: 'x', deadline: 'tomorrow', studentTeams: [] })).status).toBe(400);

        // null takes both away; leaving them out keeps them
        await as(tess).put(`/assignment/add/${group.uuid}`, { uuid, name: 'Traffic light', studentTeams: [] });
        expect((await as(tess).get(`/assignment/all/${group.uuid}`)).body[0].deadline).toBe(deadline);
        await as(tess).put(`/assignment/add/${group.uuid}`, { uuid, name: 'Traffic light', studentTeams: [], starter: null, deadline: null });
        const cleared = (await as(tess).get(`/assignment/all/${group.uuid}`)).body[0];
        expect([cleared.starter ?? null, cleared.deadline ?? null]).toEqual([null, null]);
    });

    it('shows a pupil the assignments of their classes, and no one else', async () => {
        const group = await classOfTess();
        const uuid = await assignment(group);
        const mine = await as(sam).get('/assignment/mine');
        expect(mine.status).toBe(200);
        expect(mine.body).toEqual([{ uuid, name: 'Traffic light', description: 'Make it blink', deadline: null,
            handedInAt: null, late: false, feedback: null, classGroup: 'Class 1A', project: null }]);
        expect((await as(otto).get('/assignment/mine')).body).toEqual([]);
        expect((await as(otto).put(`/assignment/start/${uuid}`)).status).toBe(404);
        expect((await as(otto).put(`/assignment/handin/${uuid}`)).status).toBe(404);
        expect((await as(tess).get('/assignment/mine')).status).toBe(403);
        expect((await request(app()).get('/assignment/mine')).status).toBe(401);
    });

    it('gives each pupil one project of their own from the starter, with what the teacher fixed', async () => {
        const group = await classOfTess();
        const starter = await projectOf(tess, 'Start here');
        await as(tess).put('/savedstates/share', { uuid: starter, shared: false, starter: { parts: ['blocks'], unlockable: false } });
        const uuid = await assignment(group, { starter });

        const first = await as(sam).put(`/assignment/start/${uuid}`);
        expect(first.status).toBe(200);
        expect(first.body.started).toBe(true);
        const again = await as(sam).put(`/assignment/start/${uuid}`);
        expect(again.body).toEqual({ project: first.body.project, started: false });
        const saras = await as(sara).put(`/assignment/start/${uuid}`);
        expect(saras.body.project).not.toBe(first.body.project);
        expect(first.body.project).not.toBe(starter);

        const stored = await ctx.SavedState.findOne({ uuid: first.body.project }).lean();
        expect(stored.name).toBe('Traffic light');
        expect(String(stored.user)).toBe(String(sam._id));
        expect(stored.blocklyXml).toContain('deletable="false"');
        expect(stored.fixed).toEqual({ parts: ['blocks'], unlockable: false });
        expect((await as(sam).get('/assignment/mine')).body[0].project).toBe(first.body.project);

        // the pupil opens it in the IDE with the assignment; the teacher cannot open the pupil's project
        const page = await as(sam).get(`/savedstates/open?uuid=${first.body.project}`);
        expect(page.status).toBe(200);
        expect(page.text).toContain('Make it blink');
        expect((await as(tess).get(`/savedstates/open?uuid=${first.body.project}`)).status).toBe(403);
    });

    it('starts with an empty project when there is no starter, or when the starter is gone', async () => {
        const group = await classOfTess();
        const starter = await projectOf(tess, 'Start here');
        const uuid = await assignment(group, { starter });
        await as(tess).delete(`/savedstates/delete/${starter}`);
        await ctx.SavedState.deleteOne({ uuid: starter });
        const started = await as(sam).put(`/assignment/start/${uuid}`);
        expect(started.status).toBe(200);
        expect((await ctx.SavedState.findOne({ uuid: started.body.project }).lean()).blocklyXml).toContain('setup_loop_structure');
    });

    it('hands in a copy that later changes do not touch, and replaces it when handed in again', async () => {
        const group = await classOfTess();
        const uuid = await assignment(group);
        expect((await as(sam).put(`/assignment/handin/${uuid}`)).status).toBe(400); // not started
        const { project } = (await as(sam).put(`/assignment/start/${uuid}`)).body;
        const save = (text) => as(sam).post('/savedstates/save', { ...program('x'), uuid: project, blocklyXml: XML.replace('id="a"', `id="${text}"`) });
        expect((await save('first')).status).toBe(200);

        const handed = await as(sam).put(`/assignment/handin/${uuid}`);
        expect(handed.status).toBe(200);
        expect(handed.body.late).toBe(false);
        const { HandIn } = await import('../../../../backend/models/hand_in.model');
        expect((await HandIn.find({}).lean()).map((h) => h.content.blocklyXml.includes('id="first"'))).toEqual([true]);

        await save('second');
        expect((await HandIn.findOne({}).lean()).content.blocklyXml).toContain('id="first"');
        const mine = (await as(sam).get('/assignment/mine')).body[0];
        expect(mine.handedInAt).toBe(handed.body.handedInAt);
        expect((await as(tess).get(`/assignment/all/${group.uuid}`)).body[0].handedIn).toBe(1);

        await as(sam).put(`/assignment/handin/${uuid}`);
        const all = await HandIn.find({}).lean();
        expect(all.length).toBe(1);
        expect(all[0].content.blocklyXml).toContain('id="second"');
        expect(String(all[0].student)).toBe(String(sam._id));
    });

    it('marks work handed in after the deadline as late, and still takes it', async () => {
        const group = await classOfTess();
        const uuid = await assignment(group, { deadline: '2020-01-01T00:00:00.000Z' });
        await as(sam).put(`/assignment/start/${uuid}`);
        const handed = await as(sam).put(`/assignment/handin/${uuid}`);
        expect([handed.status, handed.body.late]).toEqual([200, true]);
        expect((await as(sam).get('/assignment/mine')).body[0].late).toBe(true);
    });

    it('removes what was handed in with the assignment and with the account; the pupil keeps the project', async () => {
        const group = await classOfTess();
        const uuid = await assignment(group);
        const other = await assignment(group);
        const { HandIn } = await import('../../../../backend/models/hand_in.model');
        for (const pupil of [sam, sara]) {
            for (const a of [uuid, other]) {
                await as(pupil).put(`/assignment/start/${a}`);
                await as(pupil).put(`/assignment/handin/${a}`);
            }
        }
        expect(await HandIn.countDocuments({})).toBe(4);
        expect((await as(tess).delete(`/assignment/${uuid}`)).status).toBe(200);
        expect(await HandIn.countDocuments({})).toBe(2);
        expect(await ctx.SavedState.countDocuments({ user: sam._id })).toBe(2);
        // the project of the deleted assignment opens as an ordinary project
        const orphan = (await ctx.SavedState.find({ user: sam._id }).lean()).find((p) => true);
        expect((await as(sam).get(`/savedstates/open?uuid=${orphan.uuid}`)).status).toBe(200);

        expect((await as(sam).delete('/user/account', { confirm: 'DELETE' })).status).toBe(200);
        const left = await HandIn.find({}).lean();
        expect(left.map((h) => String(h.student))).toEqual([String(sara._id)]);
    });

    it("gives the teacher an overview of every pupil, and the handed-in copy to open; no one else", async () => {
        const group = await classOfTess();
        const uuid = await assignment(group);
        const { project } = (await as(sam).put(`/assignment/start/${uuid}`)).body;
        await as(sam).post('/savedstates/save', { ...program('x'), uuid: project, blocklyXml: XML.replace('id="a"', 'id="handed"') });
        await as(sam).put(`/assignment/handin/${uuid}`);

        const overview = await as(tess).get(`/assignment/overview/${uuid}`);
        expect(overview.status).toBe(200);
        expect(overview.body.name).toBe('Traffic light');
        const [ofSam, ofSara] = ['sam', 'sara'].map((n) => overview.body.pupils.find((p) => p.firstname === n));
        expect(ofSara).toEqual({ uuid: sara.uuid, firstname: 'sara', lastname: 'Test', savedAt: null, handedInAt: null, late: false, handIn: null, changedSince: false, left: false, feedback: null, circuit: null });
        expect(ofSam.handIn).toEqual(expect.any(String));
        expect([!!ofSam.savedAt, !!ofSam.handedInAt, ofSam.changedSince, ofSam.left]).toEqual([true, true, false, false]);
        expect(JSON.stringify(overview.body)).not.toContain(project); // no way to the pupil's own project
        expect(ofSam.circuit).toBe(null); // no breadboard in this project

        // a later save: the teacher is told the copy is older, and still gets the copy
        await new Promise((r) => setTimeout(r, 15));
        await as(sam).post('/savedstates/save', { ...program('x'), uuid: project, blocklyXml: XML.replace('id="a"', 'id="later"') });
        expect((await as(tess).get(`/assignment/overview/${uuid}`)).body.pupils.find((p) => p.firstname === 'sam').changedSince).toBe(true);
        const page = await as(tess).get(`/assignment/handedin/${ofSam.handIn}`);
        expect(page.status).toBe(200);
        expect(page.headers['cache-control']).toBe('no-store');
        expect(page.text).toContain('handed');
        expect(page.text).not.toContain('id=\\"later');
        expect(page.text).toContain('sam Test');

        for (const other of [tom, sam, sara]) {
            expect((await as(other).get(`/assignment/overview/${uuid}`)).status).toBe(other === tom ? 404 : 403);
            expect((await as(other).get(`/assignment/handedin/${ofSam.handIn}`)).status).toBe(other === tom ? 404 : 403);
        }
        expect((await request(app()).get(`/assignment/handedin/${ofSam.handIn}`)).status).toBe(401);
        expect((await as(tess).get('/assignment/handedin/nothing')).status).toBe(404);

        // a pupil who handed in and left stays in the overview, marked
        await as(sam).delete(`/classgroup/leave/${group.uuid}`);
        const after = (await as(tess).get(`/assignment/overview/${uuid}`)).body.pupils.find((p) => p.firstname === 'sam');
        expect([after.left, !!after.handIn, after.savedAt]).toEqual([true, true, expect.any(String)]);
    });

    it("keeps the teacher's note with the handed-in work, and shows it to the pupil alone (A15.12)", async () => {
        const group = await classOfTess();
        const uuid = await assignment(group);
        for (const pupil of [sam, sara]) {
            await as(pupil).put(`/assignment/start/${uuid}`);
            await as(pupil).put(`/assignment/handin/${uuid}`);
        }
        const handInOf = async (name) => (await as(tess).get(`/assignment/overview/${uuid}`)).body.pupils.find((p) => p.firstname === name);
        const sams = (await handInOf('sam')).handIn;
        expect((await handInOf('sam')).feedback).toBe(null);

        const given = await as(tess).put(`/assignment/handedin/${sams}/feedback`, { text: '  Nice. Add a wait block.  ', improve: true });
        expect(given.status).toBe(200);
        expect(given.body.feedback).toEqual({ text: 'Nice. Add a wait block.', improve: true, givenAt: expect.any(String), read: false, current: true });
        // the overview has the note without its text
        expect((await handInOf('sam')).feedback).toEqual({ improve: true, givenAt: expect.any(String), read: false, current: true });
        expect((await handInOf('sara')).feedback).toBe(null);
        // the teacher finds it again with the work
        expect((await as(tess).get(`/assignment/handedin/${sams}`)).text).toContain('Add a wait block');

        // the pupil sees it, in the list and in the IDE; another pupil does not
        const mine = (await as(sam).get('/assignment/mine')).body[0];
        expect(mine.feedback.text).toBe('Nice. Add a wait block.');
        expect((await as(sam).get(`/savedstates/open?uuid=${mine.project}`)).text).toContain('Add a wait block');
        expect((await as(sara).get('/assignment/mine')).body[0].feedback).toBe(null);

        // reading it is told to the teacher; a changed note is unread again
        expect((await as(sam).put(`/assignment/feedback/${uuid}/read`)).status).toBe(200);
        expect((await handInOf('sam')).feedback.read).toBe(true);
        expect((await as(sara).put(`/assignment/feedback/${uuid}/read`)).status).toBe(200); // nothing to read: no error
        await as(tess).put(`/assignment/handedin/${sams}/feedback`, { text: 'Changed', improve: false });
        expect((await handInOf('sam')).feedback).toEqual({ improve: false, givenAt: expect.any(String), read: false, current: true });

        // handing in again keeps the note as an older one
        await new Promise((r) => setTimeout(r, 15));
        await as(sam).put(`/assignment/handin/${uuid}`);
        const after = await handInOf('sam');
        expect(after.handIn).toBe(sams);
        expect(after.feedback.current).toBe(false);
        expect((await as(sam).get('/assignment/mine')).body[0].feedback).toMatchObject({ text: 'Changed', current: false });

        // an empty note without the request takes it away
        expect((await as(tess).put(`/assignment/handedin/${sams}/feedback`, { text: ' ', improve: false })).body).toEqual({ feedback: null });
        expect((await handInOf('sam')).feedback).toBe(null);
    });

    it('takes feedback only from the teacher of the class, and within its limits', async () => {
        const group = await classOfTess();
        const uuid = await assignment(group);
        await as(sam).put(`/assignment/start/${uuid}`);
        await as(sam).put(`/assignment/handin/${uuid}`);
        const sams = (await as(tess).get(`/assignment/overview/${uuid}`)).body.pupils.find((p) => p.firstname === 'sam').handIn;
        expect((await as(tom).put(`/assignment/handedin/${sams}/feedback`, { text: 'x' })).status).toBe(404);
        expect((await as(sam).put(`/assignment/handedin/${sams}/feedback`, { text: 'x' })).status).toBe(403);
        expect((await as(sara).put(`/assignment/handedin/${sams}/feedback`, { text: 'x' })).status).toBe(403);
        expect((await request(app()).put(`/assignment/handedin/${sams}/feedback`).send({ text: 'x' })).status).toBe(401);
        expect((await as(tess).put(`/assignment/handedin/${sams}/feedback`, { text: 'x'.repeat(5001) })).status).toBe(400);
        expect((await as(tess).put(`/assignment/handedin/${sams}/feedback`, { text: 5 })).status).toBe(400);
        expect((await as(otto).put(`/assignment/feedback/${uuid}/read`)).status).toBe(404);
        expect((await as(tess).get(`/assignment/overview/${uuid}`)).body.pupils.find((p) => p.firstname === 'sam').feedback).toBe(null);
    });

    it("gives the teacher of the class all handed-in copies at once, and no one else (A15.14)", async () => {
        const group = await classOfTess();
        const uuid = await assignment(group);
        const { project } = (await as(sam).put(`/assignment/start/${uuid}`)).body;
        await as(sam).post('/savedstates/save', { ...program('x'), uuid: project, blocklyXml: XML });
        await as(sam).put(`/assignment/handin/${uuid}`);
        // changed after handing in: the copy stays what was handed in
        await as(sam).post('/savedstates/save', { ...program('x'), uuid: project, blocklyXml: '<xml><!-- later --></xml>' });
        await as(sara).put(`/assignment/start/${uuid}`); // started, not handed in

        const work = await as(tess).get(`/assignment/work/${uuid}`);
        expect(work.status).toBe(200);
        expect(work.headers['cache-control']).toBe('no-store');
        expect(work.body.handIns).toHaveLength(1);
        const ofSam = (await as(tess).get(`/assignment/overview/${uuid}`)).body.pupils.find((p) => p.firstname === 'sam');
        expect(work.body.handIns[0].uuid).toBe(ofSam.handIn);
        expect(work.body.handIns[0].content.blocklyXml).toBe(XML);
        // nothing that says whose account or project it is
        expect(Object.keys(work.body.handIns[0]).sort()).toEqual(['content', 'uuid']);
        expect(JSON.stringify(work.body)).not.toContain(project);

        expect((await as(sam).get(`/assignment/work/${uuid}`)).status).toBe(403);
        expect((await as(tom).get(`/assignment/work/${uuid}`)).status).not.toBe(200); // a teacher of another class
        expect((await request(app()).get(`/assignment/work/${uuid}`)).status).toBe(401);
    });

    it("gives the automatic checks of the starter project to every copy, and to the teacher as the teacher wrote them (A15.16)", async () => {
        const group = await classOfTess();
        const starter = await projectOf(tess, 'Blink');
        const checks = { items: [{ id: 'a', kind: 'blinks', pin: 'LED13', seconds: 1 }, { id: 'b', kind: 'block', block: 'dwenguino_delay' }] };
        // a check that is no check is refused, and nothing is saved
        expect((await as(tess).post('/savedstates/save', { ...program('Blink'), uuid: starter, blocklyXml: XML, checks: { items: [{ id: 'a', kind: 'blinks', pin: 'LED13', seconds: -1 }] } })).status).toBe(400);
        expect((await as(tess).post('/savedstates/save', { ...program('Blink'), uuid: starter, blocklyXml: XML, checks })).status).toBe(200);
        // a save that names no checks keeps them
        expect((await as(tess).post('/savedstates/save', { ...program('Blink'), uuid: starter, blocklyXml: XML })).status).toBe(200);
        const uuid = await assignment(group, { starter });

        const overview = async () => (await as(tess).get(`/assignment/overview/${uuid}`)).body;
        expect((await overview()).checks).toEqual(checks.items);
        // the pupil's copy has them as given
        const { project } = (await as(sam).put(`/assignment/start/${uuid}`)).body;
        const opened = await as(sam).get(`/savedstates/open?uuid=${project}`);
        expect(opened.text).toContain('"given":true');
        expect(opened.text).toContain('dwenguino_delay');
        // a pupil who changes the checks in the own copy changes nothing for the teacher
        const easy = { items: [{ id: 'z', kind: 'sound' }] };
        expect((await as(sam).post('/savedstates/save', { ...program('x'), uuid: project, blocklyXml: XML, checks: easy })).status).toBe(200);
        await as(sam).put(`/assignment/handin/${uuid}`);
        const data = await overview();
        expect(data.checks).toEqual(checks.items);
        const work = await as(tess).get(`/assignment/handedin/${data.pupils.find((p) => p.firstname === 'sam').handIn}`);
        expect(work.text).toContain('"kind":"blinks"');
        expect(work.text).not.toContain('"kind":"sound"');
        // the teacher takes the checks away: the handed-in work has none then
        expect((await as(tess).post('/savedstates/save', { ...program('Blink'), uuid: starter, blocklyXml: XML, checks: null })).status).toBe(200);
        expect((await overview()).checks).toEqual([]);
        const without = await as(tess).get(`/assignment/handedin/${data.pupils.find((p) => p.firstname === 'sam').handIn}`);
        expect(without.text).not.toContain('"kind":"sound"');
        // an assignment without a starter project has no checks
        expect((await as(tess).get(`/assignment/overview/${await assignment(group)}`)).body.checks).toEqual([]);
    });

    describe("earlier versions of a project (A15.15)", () => {
        const withText = (text) => XML.replace('></block>', `><!-- ${text} --></block>`);
        const save = (user, uuid, text) => as(user).post('/savedstates/save', { ...program('x'), uuid, blocklyXml: withText(text) });
        const versions = async (user, uuid) => (await as(user).get(`/savedstates/versions/${uuid}`)).body.versions;
        /** Makes the versions of a project so many minutes older, as if time went by. */
        async function later(minutes: number) {
            const all = await ProjectVersion.find({});
            for (const version of all) {
                version.savedAt = new Date(version.savedAt.getTime() - minutes * 60000);
                await version.save();
            }
        }

        it("keeps a version at most every ten minutes, and never the same content twice", async () => {
            const uuid = await projectOf(sam, 'own');
            expect(await versions(sam, uuid)).toEqual([]);
            await save(sam, uuid, 'one');
            await save(sam, uuid, 'two');   // seconds later: no version
            expect(await versions(sam, uuid)).toHaveLength(1);
            await later(11);
            await save(sam, uuid, 'three');
            const list = await versions(sam, uuid);
            expect(list).toHaveLength(2);
            expect(list[0]).toEqual({ uuid: expect.any(String), savedAt: expect.any(String), size: { blocks: 1, codeLines: 0, parts: 0, wires: 0 }, handedIn: false });
            expect(new Date(list[0].savedAt).getTime()).toBeGreaterThan(new Date(list[1].savedAt).getTime());
            await later(11);
            await save(sam, uuid, 'three'); // the same again: nothing new to keep
            expect(await versions(sam, uuid)).toHaveLength(2);
            const whole = (await as(sam).get(`/savedstates/versions/${uuid}`));
            expect(whole.headers['cache-control']).toBe('no-store');
            expect(whole.body.current.size.blocks).toBe(1);
        });

        it("shows the versions to the owner only, and opens one without touching the project", async () => {
            const uuid = await projectOf(sam, 'own');
            await save(sam, uuid, 'one');
            const [version] = await versions(sam, uuid);
            for (const other of [sara, tess]) {
                expect((await as(other).get(`/savedstates/versions/${uuid}`)).status).toBe(404);
                expect((await as(other).get(`/savedstates/version/${version.uuid}`)).status).toBe(404);
                expect((await as(other).put(`/savedstates/version/${version.uuid}/restore`)).status).toBe(404);
            }
            expect((await request(app()).get(`/savedstates/versions/${uuid}`)).status).toBe(401);
            const page = await as(sam).get(`/savedstates/version/${version.uuid}`);
            expect(page.status).toBe(200);
            expect(page.headers['cache-control']).toBe('no-store');
            expect(page.text).toContain('one --');
            expect(page.text).toContain(`version-${version.uuid}`);
        });

        it("goes back to a version, and keeps what there was so that it can be undone", async () => {
            const uuid = await projectOf(sam, 'own');
            await save(sam, uuid, 'one');
            await save(sam, uuid, 'two');
            const [first] = await versions(sam, uuid);
            const back = await as(sam).put(`/savedstates/version/${first.uuid}/restore`);
            expect(back.status).toBe(200);
            expect(back.body).toEqual({ uuid });
            const opened = await as(sam).get(`/savedstates/open?uuid=${uuid}`);
            expect(opened.text).toContain('one --');
            expect(opened.text).not.toContain('two --');
            // "two" is a version now
            const list = await versions(sam, uuid);
            expect(list).toHaveLength(2);
            expect((await as(sam).get(`/savedstates/version/${list[0].uuid}`)).text).toContain('two --');
            // a window that still had "two" open is told, and does not save over it unasked
            expect((await as(sam).post('/savedstates/save', { ...program('x'), uuid, blocklyXml: withText('stale'), baseRevision: 'old' })).status).toBe(409);
        });

        it("never keeps more than the limit, and keeps the first and the last", async () => {
            const uuid = await projectOf(sam, 'own');
            await save(sam, uuid, 'first');
            for (let n = 0; n < MAX_VERSIONS + 3; n++) {
                await later(11);
                await save(sam, uuid, `v${n}`);
            }
            const list = await versions(sam, uuid);
            expect(list).toHaveLength(MAX_VERSIONS);
            expect((await as(sam).get(`/savedstates/version/${list[0].uuid}`)).text).toContain(`v${MAX_VERSIONS + 2} --`);
            expect((await as(sam).get(`/savedstates/version/${list[list.length - 1].uuid}`)).text).toContain('first --');
        }, 60000);

        it("goes with the project", async () => {
            const uuid = await projectOf(sam, 'own');
            await save(sam, uuid, 'one');
            expect(await ProjectVersion.countDocuments({})).toBe(1);
            await as(sam).delete(`/savedstates/delete/${uuid}`);
            expect(await ProjectVersion.countDocuments({})).toBe(0);
        });

        it("shows the teacher the versions up to the hand-in, and nothing of later work", async () => {
            const group = await classOfTess();
            const uuid = await assignment(group);
            const { project } = (await as(sam).put(`/assignment/start/${uuid}`)).body;
            await save(sam, project, 'early');
            await later(11);
            await save(sam, project, 'final');
            await later(1);
            await as(sam).put(`/assignment/handin/${uuid}`);
            const handIn = (await as(tess).get(`/assignment/overview/${uuid}`)).body.pupils.find((p) => p.firstname === 'sam').handIn;
            // after the hand-in the pupil works on
            await later(11);
            await save(sam, project, 'afterwards');
            expect(await versions(sam, project)).toHaveLength(3);

            const seen = await as(tess).get(`/assignment/handedin/${handIn}/versions`);
            expect(seen.status).toBe(200);
            expect(seen.body.current).toBeUndefined();
            expect(seen.body.versions.map((v) => v.handedIn)).toEqual([true, false]);
            const texts = await Promise.all(seen.body.versions.map(async (v) => (await as(tess).get(`/assignment/handedin/${handIn}/version/${v.uuid}`)).text));
            expect(texts[0]).toContain('final --');
            expect(texts[1]).toContain('early --');
            // the later version: not for the teacher, by its id either
            const laterVersion = (await versions(sam, project))[0];
            expect((await as(tess).get(`/assignment/handedin/${handIn}/version/${laterVersion.uuid}`)).status).toBe(404);
            // the teacher reaches versions only through handed-in work of an own class
            expect((await as(tess).get(`/savedstates/version/${laterVersion.uuid}`)).status).toBe(404);
            expect((await as(tom).get(`/assignment/handedin/${handIn}/versions`)).status).toBe(404);
            expect((await as(sara).get(`/assignment/handedin/${handIn}/versions`)).status).toBe(403);
        });
    });

    it("gives the overview the breadboard of handed-in work, for the circuit report (A15.13)", async () => {
        const group = await classOfTess();
        const uuid = await assignment(group);
        const { project } = (await as(sam).put(`/assignment/start/${uuid}`)).body;
        const breadboard = { version: 1, data: { parts: [{ id: 'p1', type: 'led', at: ['c5', 'c6'], props: { color: 'red' } }], wires: [] } };
        const saved = await as(sam).post('/savedstates/save', { ...program('x'), uuid: project, blocklyXml: XML, board: 'dwenguino_v3', scenarioDocuments: { breadboard } });
        expect(saved.status).toBe(200);
        // not handed in: nothing of the circuit
        expect((await as(tess).get(`/assignment/overview/${uuid}`)).body.pupils.find((p) => p.firstname === 'sam').circuit).toBe(null);
        await as(sam).put(`/assignment/handin/${uuid}`);
        const ofSam = (await as(tess).get(`/assignment/overview/${uuid}`)).body.pupils.find((p) => p.firstname === 'sam');
        expect(ofSam.circuit).toEqual({ board: 'dwenguino_v3', ...breadboard });
        expect(JSON.stringify(ofSam)).not.toContain('setup_loop_structure'); // the blocks stay with the work
    });

    it('no longer shows the assignment in the IDE to a pupil who left the class', async () => {
        const group = await classOfTess();
        const uuid = await assignment(group);
        const { project } = (await as(sam).put(`/assignment/start/${uuid}`)).body;
        await as(sam).delete(`/classgroup/leave/${group.uuid}`);
        const page = await as(sam).get(`/savedstates/open?uuid=${project}`);
        expect(page.status).toBe(200);
        expect(page.text).not.toContain('Make it blink');
        expect((await as(sam).put(`/assignment/handin/${uuid}`)).status).toBe(404);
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
