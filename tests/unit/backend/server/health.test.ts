/**
 * @jest-environment node
 */

// Tests for A2 (REFACTORING_PLAN.md): health check and compiler home folder.

import { beforeAll, describe, expect, it } from '@jest/globals';
import request from 'supertest';
import { buildCompilerEnv } from '../../../../backend/dist/controllers/compile_guard';

describe('GET /healthz', () => {
    let app;
    beforeAll(async () => {
        // The server needs a cookie secret to start; tests have no .env.
        process.env.COOKIE_SECRET = process.env.COOKIE_SECRET || 'test-cookie-secret';
        ({ app } = await import('../../../../backend/dist/server'));
    });

    it('answers 503 while the database is not connected', async () => {
        const res = await request(app).get('/healthz');
        expect(res.status).toBe(503);
        expect(res.body).toEqual({ status: 'database unavailable' });
    });
});

describe('compiler home folder', () => {
    it('uses COMPILE_HOME as HOME for the compile user', () => {
        const env = buildCompilerEnv({}, { HOME: '/root', COMPILE_HOME: '/home/compiler', PATH: '/bin' });
        expect(env.HOME).toBe('/home/compiler');
        expect(env).not.toHaveProperty('COMPILE_HOME');
    });

    it('keeps HOME when COMPILE_HOME is not set', () => {
        expect(buildCompilerEnv({}, { HOME: '/root' }).HOME).toBe('/root');
    });
});
