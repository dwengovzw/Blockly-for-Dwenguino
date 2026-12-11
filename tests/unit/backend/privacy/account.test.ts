// Tests for A6 (REFACTORING_PLAN.md): exporting and deleting a user's own data, and the indexes.

import { beforeEach, describe, expect, it } from '@jest/globals';
import mongoose from 'mongoose';
import request from 'supertest';
import { createUser, ctx, loginCookie, program, useApp } from '../routes/route_helpers';

useApp('production');

let models: Record<string, any>;
let pupil: any, classmate: any, teacher: any, coTeacher: any, other: any;
let data: Record<string, any>;

/** A portfolio with an item that has a child item. */
async function portfolioWithItems(name: string, extra: object = {}) {
    const child = await models.PortfolioItem.create({ name: `${name} child` });
    const parent = await models.PortfolioItem.create({ name: `${name} parent`, children: [child._id] });
    const portfolio = await models.Portfolio.create({ name, items: [parent._id], ...extra });
    return { portfolio, items: [parent, child] };
}

const log = (userId: any, eventName: string) => models.LogItem.create({ timestamp: new Date(), userId, eventName, sessionId: 's' });

beforeEach(async () => {
    models ??= {
        User: ctx.User, SavedState: ctx.SavedState, Portfolio: ctx.Portfolio,
        LogItem: (await import('../../../../backend/models/logitem.model')).default,
        PortfolioItem: (await import('../../../../backend/models/portfolio_items/portfolio_item.model')).PortfolioItem,
        ClassGroup: (await import('../../../../backend/models/class_group.model')).ClassGroup,
        AssignmentGroup: (await import('../../../../backend/models/assignment_group.model')).AssignmentGroup,
        StudentTeam: (await import('../../../../backend/models/student_team.model')).StudentTeam,
    };
    pupil = await createUser('pupil', ['student']);
    classmate = await createUser('classmate', ['student']);
    teacher = await createUser('teacher', ['teacher']);
    coTeacher = await createUser('coteacher', ['teacher']);
    other = await createUser('other', ['student']);
    pupil.emailConfirmationCode = 'secret-code';

    const own = await portfolioWithItems('own');
    pupil.portfolios = [own.portfolio._id];
    await pupil.save();
    const sharedWithPupil = await portfolioWithItems('shared', { sharedWith: [pupil._id] });
    classmate.portfolios = [sharedWithPupil.portfolio._id];
    await classmate.save();

    const team = await portfolioWithItems('team');
    const studentTeam = await models.StudentTeam.create({ students: [pupil._id, classmate._id], portfolio: team.portfolio._id });
    const ownClass = await models.ClassGroup.create({ name: 'own class', sharingCode: 'A', ownedBy: [teacher._id], students: [pupil._id, classmate._id] });
    const assignmentGroup = await models.AssignmentGroup.create({ name: 'project', inClassGroup: ownClass._id, studentTeams: [studentTeam._id] });
    const sharedClass = await models.ClassGroup.create({ name: 'shared class', sharingCode: 'B', ownedBy: [teacher._id, coTeacher._id], awaitingStudents: [pupil._id] });
    const assignment = await models.PortfolioItem.collection.insertOne({ name: 'assignment', children: [], ownedBy: teacher._id });

    await models.SavedState.create([{ ...program('mine 1'), user: pupil._id, savedAt: new Date() }, { ...program('mine 2'), user: pupil._id, savedAt: new Date() }, { ...program('theirs'), user: other._id, savedAt: new Date() }]);
    await log(pupil._id, 'pupil event 1');
    await log(pupil._id, 'pupil event 2');
    await log(other._id, 'other event');
    await log(undefined, 'anonymous event');

    data = { own, sharedWithPupil, team, studentTeam, ownClass, assignmentGroup, sharedClass, assignmentId: assignment.insertedId };
});

const exportAs = (user: any) => request(ctx.app).get('/user/export').set('Cookie', loginCookie(user));
// Over HTTPS, as behind the production proxy: the session cookie is secure in production.
const deleteAs = (user: any, body: object = { confirm: 'DELETE' }) =>
    request(ctx.app).delete('/user/account').set('Cookie', loginCookie(user)).set('X-Forwarded-Proto', 'https').send(body);

describe('GET /user/export', () => {
    it('needs a login', async () => {
        expect((await request(ctx.app).get('/user/export')).status).toBe(401);
    });

    it("gives everything stored about the user, as a JSON download, and nothing of others", async () => {
        const res = await exportAs(pupil);
        expect(res.status).toBe(200);
        expect(res.headers['content-disposition']).toContain('dwengo-data.json');
        const exported = JSON.parse(res.text);
        expect(exported.profile).toMatchObject({ userId: 'pupil', platform: 'github', firstname: 'pupil', roles: ['student'] });
        expect(exported.savedPrograms.map((p: any) => p.name).sort()).toEqual(['mine 1', 'mine 2']);
        expect(exported.portfolios.map((p: any) => p.name)).toEqual(['own']);
        expect(exported.portfolioItems.map((i: any) => i.name).sort()).toEqual(['own child', 'own parent']);
        expect(exported.classGroups.map((g: any) => [g.name, g.as]).sort()).toEqual([
            ['own class', 'student'], ['shared class', 'waiting for approval']]);
        expect(exported.studentTeams).toHaveLength(1);
        expect(exported.logs.map((l: any) => l.eventName)).toEqual(['pupil event 1', 'pupil event 2']);
        expect(res.text).not.toContain('secret-code');
        expect(res.text).not.toContain('other event');
        expect(res.text).not.toContain('theirs');
        expect(res.text).not.toContain('__v');
    });

    it('gives a valid file for a user without logs', async () => {
        const res = await exportAs(coTeacher);
        expect(JSON.parse(res.text)).toMatchObject({ logs: [], classGroups: [{ name: 'shared class', as: 'teacher' }] });
    });
});

describe('DELETE /user/account', () => {
    it('needs a login and an explicit confirmation', async () => {
        expect((await request(ctx.app).delete('/user/account').send({ confirm: 'DELETE' })).status).toBe(401);
        expect((await deleteAs(pupil, {})).status).toBe(400);
        expect((await deleteAs(pupil, { confirm: true })).status).toBe(400);
        expect(await models.User.countDocuments({ _id: pupil._id })).toBe(1);
    });

    it("deletes a pupil's account and data, and leaves everyone else's alone", async () => {
        const res = await deleteAs(pupil);
        expect(res.status).toBe(200);
        // The session cookie is cleared.
        expect(String(res.headers['set-cookie'])).toMatch(/expires=Thu, 01 Jan 1970/i);

        expect(await models.User.countDocuments({ _id: pupil._id })).toBe(0);
        expect(await models.SavedState.countDocuments({ user: pupil._id })).toBe(0);
        expect(await models.LogItem.countDocuments({ userId: pupil._id })).toBe(0);
        expect(await models.Portfolio.countDocuments({ _id: data.own.portfolio._id })).toBe(0);
        expect(await models.PortfolioItem.countDocuments({ _id: { $in: data.own.items.map((i: any) => i._id) } })).toBe(0);

        const shared = await models.Portfolio.findById(data.sharedWithPupil.portfolio._id);
        expect(shared.sharedWith).toEqual([]);
        expect((await models.ClassGroup.findById(data.ownClass._id)).students).toEqual([classmate._id]);
        expect((await models.ClassGroup.findById(data.sharedClass._id)).awaitingStudents).toEqual([]);
        expect((await models.StudentTeam.findById(data.studentTeam._id)).students).toEqual([classmate._id]);
        // The team's portfolio belongs to the classmate too.
        expect(await models.Portfolio.countDocuments({ _id: data.team.portfolio._id })).toBe(1);

        expect(await models.User.countDocuments()).toBe(4);
        expect(await models.SavedState.countDocuments({ user: other._id })).toBe(1);
        expect(await models.LogItem.countDocuments()).toBe(2); // the other user's and the anonymous one
        expect(await models.PortfolioItem.countDocuments({ _id: { $in: data.sharedWithPupil.items.map((i: any) => i._id) } })).toBe(2);
    });

    it("deletes the class groups a teacher owns alone, and keeps the ones shared with another teacher", async () => {
        expect((await deleteAs(teacher)).status).toBe(200);
        expect(await models.ClassGroup.countDocuments({ _id: data.ownClass._id })).toBe(0);
        expect(await models.AssignmentGroup.countDocuments({ _id: data.assignmentGroup._id })).toBe(0);
        expect(await models.StudentTeam.countDocuments({ _id: data.studentTeam._id })).toBe(0);
        expect(await models.Portfolio.countDocuments({ _id: data.team.portfolio._id })).toBe(0);
        expect(await models.PortfolioItem.countDocuments({ _id: { $in: data.team.items.map((i: any) => i._id) } })).toBe(0);

        expect((await models.ClassGroup.findById(data.sharedClass._id)).ownedBy).toEqual([coTeacher._id]);
        // The assignment the teacher made stays, without an owner.
        const assignment = await models.PortfolioItem.collection.findOne({ _id: data.assignmentId });
        expect(assignment).not.toBeNull();
        expect(assignment.ownedBy).toBeUndefined();
        // The pupils keep their accounts and own portfolios.
        expect(await models.User.countDocuments({ _id: pupil._id })).toBe(1);
        expect(await models.Portfolio.countDocuments({ _id: data.own.portfolio._id })).toBe(1);
    });

    it('can run again after a partial failure', async () => {
        const AccountController = (await import('../../../../backend/controllers/account.controller')).default;
        await AccountController.deleteUserData(pupil._id, pupil.portfolios);
        await AccountController.deleteUserData(pupil._id, pupil.portfolios);
        expect(await models.User.countDocuments({ _id: pupil._id })).toBe(0);
    });
});

describe('indexes', () => {
    it('allow one account per platform and userId', async () => {
        await models.User.syncIndexes();
        await expect(models.User.create({ userId: 'pupil', platform: 'github' })).rejects.toThrow(/duplicate key/);
        await expect(models.User.create({ userId: 'pupil', platform: 'leerId' })).resolves.toBeDefined();
    });

    it('exist for the logs by time and by user', async () => {
        await models.LogItem.syncIndexes();
        const keys = (await mongoose.connection.db.collection('loggings').indexes()).map((index) => index.key);
        expect(keys).toEqual(expect.arrayContaining([{ timestamp: 1 }, { userId: 1 }]));
    });
});
