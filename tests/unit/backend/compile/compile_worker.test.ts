// Tests for A5.4 (REFACTORING_PLAN.md): the compile worker and the web app's client for it.
// The toolchain build is replaced by a stub; compile.test.ts runs the real toolchain.

import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import type { AddressInfo } from 'net';

process.env.COMPILE_WORK_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'compile-worker-test-'));
process.env.COMPILE_CACHE_MB = '0';

const { createWorkerServer } = await import('../../../../backend/compile_worker');
const { getCompiler } = await import('../../../../backend/compile/compiler');
const { RemoteCompiler } = await import('../../../../backend/compile/remote_compiler');

let server: http.Server;
let url: string;
const build = jest.fn(async (_board: string, code: string) => code.includes('broken')
    ? { ok: false, info: 'An error occured during compilation', message: { code: 1, killed: false }, trace: "sketch.cpp:1: error: 'x'" }
    : { ok: true, file: Buffer.from([0, 1, 2, 255]), filename: 'program.uf2' });

beforeAll(async () => {
    (getCompiler() as unknown as { build: typeof build }).build = build;
    server = createWorkerServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(process.env.COMPILE_WORK_DIR as string, { recursive: true, force: true });
});

describe('the web app compiling through the worker', () => {
    const remote = () => new RemoteCompiler(url, 10000);

    it('gets the compiled file and its name', async () => {
        const result = await remote().compile('halberd', 'void setup(){} void loop(){}');
        expect(result).toEqual({ ok: true, file: Buffer.from([0, 1, 2, 255]), filename: 'program.uf2' });
        expect(build).toHaveBeenLastCalledWith('halberd', 'void setup(){} void loop(){}');
    });

    it('gets the error report of a broken program', async () => {
        expect(await remote().compile('dwenguino', 'broken')).toEqual({
            ok: false, info: 'An error occured during compilation', message: { code: 1, killed: false }, trace: "sketch.cpp:1: error: 'x'",
        });
    });

    it('does not send a refused program', async () => {
        build.mockClear();
        const result = await new RemoteCompiler('http://127.0.0.1:1', 1000).compile('dwenguino', 'asm("nop");');
        expect(result).toMatchObject({ ok: false, info: 'The program was not compiled' });
    });

    it('reports a worker that cannot be reached', async () => {
        const result = await new RemoteCompiler('http://127.0.0.1:1', 1000).compile('dwenguino', 'void loop(){}');
        expect(result).toMatchObject({ ok: false, info: 'The compiler is not available' });
    });
});

describe('the worker', () => {
    const post = (body: string) => fetch(`${url}/compile`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });

    it('checks the board and the program itself', async () => {
        expect(await (await post(JSON.stringify({ board: 'uno', code: 'void loop(){}' }))).json())
            .toMatchObject({ ok: false, trace: 'Unknown board.' });
        expect(await (await post(JSON.stringify({ board: 'dwenguino', code: '#include "/etc/passwd"' }))).json())
            .toMatchObject({ ok: false, info: 'The program was not compiled' });
    });

    it('refuses a request that is not JSON or too large', async () => {
        expect((await post('not json')).status).toBe(400);
        expect((await post('x'.repeat(5 * 1024 * 1024))).status).toBe(413);
    });

    it('answers its health check and nothing else', async () => {
        const health = await fetch(`${url}/healthz`);
        expect(await health.json()).toEqual({ status: 'ok', running: 0, waiting: 0 });
        expect((await fetch(`${url}/compile`)).status).toBe(404);
    });
});
