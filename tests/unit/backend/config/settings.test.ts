/**
 * @jest-environment node
 */

// The web app's settings (REFACTORING_PLAN.md A10.1): defaults per NODE_ENV, separate switches,
// and the checks that stop the app from starting.

import { describe, expect, it } from '@jest/globals';
import { loadSettings } from '../../../../backend/config/settings';

const base = { SERVER_URL: 'https://blockly.example.org/', JWT_SECRET: 'j', COOKIE_SECRET: 'c', MONGODB_URI: 'mongodb://db/x' };

describe('defaults', () => {
    it('production: safe defaults', () => {
        const s = loadSettings({ ...base, NODE_ENV: 'production' });
        expect(s.problems).toEqual([]);
        expect(s).toMatchObject({
            testLogins: false, seedMockData: false, classroomFeatures: false,
            securityHeaders: true, hsts: true, cookieSecure: true, serveSourceMaps: false, trustProxyHops: 1,
        });
        expect(s.serverUrl).toBe('https://blockly.example.org');
    });

    it('development: test logins, mock data and the classroom features, but still the security headers', () => {
        const s = loadSettings({ ...base, NODE_ENV: 'development' });
        expect(s.problems).toEqual([]);
        expect(s).toMatchObject({
            testLogins: true, seedMockData: true, classroomFeatures: true,
            securityHeaders: true, hsts: false, cookieSecure: false, serveSourceMaps: true,
        });
    });

    it('each switch can be set on its own', () => {
        const s = loadSettings({ ...base, NODE_ENV: 'development', TEST_LOGINS: 'false', SEED_MOCK_DATA: 'false', SECURITY_HEADERS: 'false', TRUST_PROXY_HOPS: '0' });
        expect(s).toMatchObject({ testLogins: false, seedMockData: false, classroomFeatures: true, securityHeaders: false, trustProxyHops: 0 });
    });

    it('offers no hidden scenario unless EXTRA_SCENARIOS names it', () => {
        expect(loadSettings({ ...base, NODE_ENV: 'production' }).extraScenarios).toEqual([]);
        expect(loadSettings({ ...base, NODE_ENV: 'development' }).extraScenarios).toEqual([]);
        const s = loadSettings({ ...base, NODE_ENV: 'production', EXTRA_SCENARIOS: ' conveyor, plotter ,conveyor,' });
        expect(s.problems).toEqual([]);
        expect(s.extraScenarios).toEqual(['conveyor', 'plotter']);
    });

    it('offers no hidden board unless EXTRA_BOARDS names it', () => {
        expect(loadSettings({ ...base, NODE_ENV: 'production' }).extraBoards).toEqual([]);
        expect(loadSettings({ ...base, NODE_ENV: 'development' }).extraBoards).toEqual([]);
        const s = loadSettings({ ...base, NODE_ENV: 'production', EXTRA_BOARDS: 'dwenguino_v3_python' });
        expect(s.problems).toEqual([]);
        expect(s.extraBoards).toEqual(['dwenguino_v3_python']);
        expect(loadSettings({ ...base, NODE_ENV: 'production', EXTRA_BOARDS: '<script>' }).problems.join(' ')).toMatch(/EXTRA_BOARDS must be a list/);
    });

    it('refuses an EXTRA_SCENARIOS that is no list of names', () => {
        for (const value of ['conveyor;plotter', '<script>', 'Conveyor', 'a'.repeat(41), Array(21).fill('x').map((x, i) => x + i).join(',')]) {
            const s = loadSettings({ ...base, NODE_ENV: 'production', EXTRA_SCENARIOS: value });
            expect(s.problems.join(' ')).toMatch(/EXTRA_SCENARIOS must be a list/);
            expect(s.extraScenarios).toEqual([]);
        }
    });

    it('uses a local database outside production', () => {
        const { MONGODB_URI, ...rest } = base;
        expect(loadSettings({ ...rest, NODE_ENV: 'development' }).mongodbUri).toMatch(/^mongodb:\/\/localhost\//);
    });
});

describe('settings that stop the start', () => {
    it('missing secrets and URL', () => {
        expect(loadSettings({ NODE_ENV: 'development' }).problems).toEqual([
            'SERVER_URL is not set.', 'JWT_SECRET is not set.', 'COOKIE_SECRET is not set.',
        ]);
    });

    it('test logins or mock data in production', () => {
        const problems = loadSettings({ ...base, NODE_ENV: 'production', TEST_LOGINS: 'true', SEED_MOCK_DATA: 'true' }).problems;
        expect(problems).toHaveLength(2);
        expect(problems[0]).toMatch(/^TEST_LOGINS/);
        expect(problems[1]).toMatch(/^SEED_MOCK_DATA/);
    });

    it('no database or example secrets in production', () => {
        const { MONGODB_URI, ...rest } = base;
        const problems = loadSettings({ ...rest, NODE_ENV: 'production', JWT_SECRET: 'change-me' }).problems;
        expect(problems.sort()).toEqual(['JWT_SECRET still has the example value.', 'MONGODB_URI is not set.']);
    });

    it('values that are not a number or a boolean', () => {
        const problems = loadSettings({ ...base, PORT: 'eighty', TEST_LOGINS: 'yes' }).problems;
        expect(problems).toHaveLength(2);
    });

    it('ERASE_DATABASE_ON_SYNC only with the exact value true', () => {
        expect(loadSettings({ ...base, ERASE_DATABASE_ON_SYNC: 'true' }).eraseDatabaseOnSync).toBe(true);
        expect(loadSettings({ ...base, ERASE_DATABASE_ON_SYNC: '1' }).eraseDatabaseOnSync).toBe(false);
    });
});

describe('OAuth', () => {
    it('reads the new secret names', () => {
        const s = loadSettings({ ...base, GITHUB_OAUTH_CLIENT_SECRET: 'new' });
        expect(s.oauth.github.clientSecret).toBe('new');
        expect(s.warnings).toEqual([]);
    });

    it('still reads the old names, with a warning', () => {
        const s = loadSettings({ ...base, LEERID_OAUTH_APPLICATION_TEST_SECRET: 'old' });
        expect(s.oauth.leerId.clientSecret).toBe('old');
        expect(s.warnings).toEqual(['LEERID_OAUTH_APPLICATION_TEST_SECRET is an old name: rename it to LEERID_OAUTH_CLIENT_SECRET.']);
    });

    it('ACM uses the LeerID user info URL unless its own is set', () => {
        expect(loadSettings({ ...base, LEERID_OAUTH_USERINFO_URL: 'https://l/u' }).oauth.beACM.userinfoUrl).toBe('https://l/u');
        expect(loadSettings({ ...base, LEERID_OAUTH_USERINFO_URL: 'https://l/u', ACM_OAUTH_USERINFO_URL: 'https://a/u' }).oauth.beACM.userinfoUrl).toBe('https://a/u');
    });
});
