/**
 * @jest-environment node
 */

// The test users and demo data (REFACTORING_PLAN.md A10.4) can be created again and again
// without piling up.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

let mongo: MongoMemoryServer;
let seed: typeof import('../../../../backend/utils/add_mock_database_data');
let User: any;

beforeAll(async () => {
    process.env.NODE_ENV = 'development'; // test logins, and so the test platform, on by default
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri('seed'));
    seed = await import('../../../../backend/utils/add_mock_database_data');
    ({ User } = await import('../../../../backend/models/user.model'));
    await User.init(); // the unique index on platform + userId
});
afterAll(async () => {
    await mongoose.disconnect();
    await mongo.stop();
});
beforeEach(async () => {
    await mongoose.connection.db.dropDatabase();
    await User.syncIndexes();
});

async function counts() {
    const result: Record<string, number> = {};
    for (const { name } of await mongoose.connection.db.listCollections().toArray()) {
        result[name] = await mongoose.connection.db.collection(name).countDocuments();
    }
    return result;
}

describe('mock data', () => {
    it('creates the test users and the demo data on an empty database', async () => {
        expect(await seed.mockDatabaseData()).toEqual({ createdUsers: seed.TEST_USERS.length, demoData: true });
        const c = await counts();
        expect(c.users).toBe(seed.TEST_USERS.length);
        expect(c.portfolios).toBe(3);
        expect(c.classgroups).toBe(2);
        expect(c.assignmentgroups).toBe(2);
        const admin = await User.findOne({ platform: 'test', userId: 'admin' });
        expect(admin.roles.map((r: any) => r.name)).toEqual(['user', 'teacher', 'student', 'admin']);
        expect(admin.portfolios).toHaveLength(1);
    });

    it('changes nothing when it runs again', async () => {
        await seed.mockDatabaseData();
        const first = await counts();
        expect(await seed.mockDatabaseData()).toEqual({ createdUsers: 0, demoData: false });
        expect(await counts()).toEqual(first);
    });

    it('keeps what a tester changed', async () => {
        await seed.mockDatabaseData();
        await User.updateOne({ platform: 'test', userId: 'teacher1' }, { acceptedTerms: true, firstname: 'Changed' });
        await seed.mockDatabaseData();
        const teacher = await User.findOne({ platform: 'test', userId: 'teacher1' });
        expect(teacher).toMatchObject({ acceptedTerms: true, firstname: 'Changed' });
    });

    it('only adds the missing users, without demo data, when some exist', async () => {
        await User.create({ platform: 'test', userId: 'teacher1', portfolios: [], roles: [{ name: 'teacher' }] });
        expect(await seed.mockDatabaseData()).toEqual({ createdUsers: seed.TEST_USERS.length - 1, demoData: false });
        const c = await counts();
        expect(c.users).toBe(seed.TEST_USERS.length);
        expect(c.portfolios ?? 0).toBe(0);
    });
});
