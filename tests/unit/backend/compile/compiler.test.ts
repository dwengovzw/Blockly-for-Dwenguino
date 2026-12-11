// Tests for A5.2 (REFACTORING_PLAN.md): the cache of compiled programs and the compiler around
// it. The toolchain build is replaced by a stub; compile.test.ts runs the real toolchain.

import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { CompileCache } from '../../../../backend/compile/compile_cache';
import { Compiler, type CompileResult } from '../../../../backend/compile/compiler';

let dir: string;
beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'compile-test-'));
});
afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
});

const program = (text: string) => ({ file: Buffer.from(text), filename: 'program.dw' });

describe('CompileCache', () => {
    it('returns what was stored, by board and code', async () => {
        const cache = new CompileCache(dir, 1024);
        const key = CompileCache.key('dwenguino', 'void loop(){}');
        expect(await cache.get(key)).toBeNull();
        await cache.put(key, program('binary'));
        expect((await cache.get(key))?.file.toString()).toBe('binary');
        expect(CompileCache.key('halberd', 'void loop(){}')).not.toBe(key);
    });

    it('removes the least recently used programs past its size', async () => {
        const cache = new CompileCache(dir, 25);
        await cache.put('a', program('aaaaaaaaaa'));
        await cache.put('b', program('bbbbbbbbbb'));
        await cache.get('a'); // a is now used more recently than b
        await cache.put('c', program('cccccccccc'));
        expect(await cache.get('b')).toBeNull();
        expect(await cache.get('a')).not.toBeNull();
        expect(await cache.get('c')).not.toBeNull();
        expect(cache.stats).toEqual({ programs: 2, bytes: 20 });
        await new Promise((r) => setTimeout(r, 50));
        expect(fs.readdirSync(dir).sort()).toEqual(['a', 'c']);
    });

    it('starts empty, also when the folder holds files from before', async () => {
        fs.writeFileSync(path.join(dir, 'old'), 'from the previous image');
        const cache = new CompileCache(dir, 1024);
        await cache.put('new', program('x'));
        expect(fs.readdirSync(dir)).toEqual(['new']);
    });
});

describe('Compiler', () => {
    const compiler = (overrides: Partial<ConstructorParameters<typeof Compiler>[0]> = {}) => new Compiler({
        compilationDir: path.resolve('backend/compilation'),
        workDir: dir,
        concurrency: 1,
        maxWaiting: 10,
        timeoutMs: { dwenguino: 1000, halberd: 1000, dwenguino_v3: 1000 },
        cacheBytes: 1024 * 1024,
        ...overrides,
    });

    /** Replaces the toolchain build with a stub that returns result after an optional wait. */
    function stubBuild(c: Compiler, result: (code: string) => CompileResult, wait?: Promise<void>) {
        const build = jest.fn(async (_board: string, code: string) => {
            await wait;
            return result(code);
        });
        (c as unknown as { build: typeof build }).build = build;
        return build;
    }

    const success = (code: string): CompileResult => ({ ok: true, file: Buffer.from('bin:' + code), filename: 'program.dw' });
    const failed = (): CompileResult => ({ ok: false, info: 'An error occured during compilation', message: { code: 1 }, trace: 'error' });

    it('compiles a program once and then serves it from the cache', async () => {
        const c = compiler();
        const build = stubBuild(c, success);
        const first = await c.compile('dwenguino', 'void loop(){}');
        const second = await c.compile('dwenguino', 'void loop(){}');
        expect(build).toHaveBeenCalledTimes(1);
        expect(second).toEqual(first);
        await c.compile('halberd', 'void loop(){}');
        expect(build).toHaveBeenCalledTimes(2);
    });

    it('builds a program sent twice at the same time once', async () => {
        const c = compiler();
        let release!: () => void;
        const build = stubBuild(c, success, new Promise<void>((r) => (release = r)));
        const both = Promise.all([c.compile('dwenguino', 'same'), c.compile('dwenguino', 'same')]);
        await new Promise((r) => setTimeout(r, 10));
        release();
        const [a, b] = await both;
        expect(build).toHaveBeenCalledTimes(1);
        expect(a).toEqual(b);
    });

    it('does not cache failures', async () => {
        const c = compiler();
        const build = stubBuild(c, failed);
        await c.compile('dwenguino', 'broken');
        await c.compile('dwenguino', 'broken');
        expect(build).toHaveBeenCalledTimes(2);
    });

    it('compiles every time when the cache is off', async () => {
        const c = compiler({ cacheBytes: 0 });
        const build = stubBuild(c, success);
        await c.compile('dwenguino', 'x');
        await c.compile('dwenguino', 'x');
        expect(build).toHaveBeenCalledTimes(2);
        expect(c.cache).toBeNull();
    });

    it('refuses refused programs and unknown boards before building', async () => {
        const c = compiler();
        const build = stubBuild(c, success);
        expect(await c.compile('dwenguino', 'asm("nop");')).toMatchObject({ ok: false, info: 'The program was not compiled' });
        expect(await c.compile('uno' as never, 'void loop(){}')).toMatchObject({ ok: false, trace: 'Unknown board.' });
        expect(build).not.toHaveBeenCalled();
    });

    it('says the compiler is busy when the queue is full', async () => {
        const c = compiler({ concurrency: 1, maxWaiting: 1 });
        let release!: () => void;
        stubBuild(c, success, new Promise<void>((r) => (release = r)));
        const running = c.compile('dwenguino', 'one');
        const waiting = c.compile('dwenguino', 'two');
        expect(await c.compile('dwenguino', 'three')).toMatchObject({ ok: false, info: 'The compiler is busy' });
        release();
        expect((await running).ok).toBe(true);
        expect((await waiting).ok).toBe(true);
    });
});
