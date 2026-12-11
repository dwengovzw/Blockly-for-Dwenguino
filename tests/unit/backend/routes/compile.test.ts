/**
 * @jest-environment node
 */

// Compile route tests (REFACTORING_PLAN.md, A4.2) with the real toolchains.
// - Refused programs never reach a compiler, so those tests always run.
// - The Dwenguino tests need make and the bundled AVR toolchain (backend/compilation); they are
//   skipped, with a note, where those are missing.
// - The Halberd and Dwenguino V3 tests need the arduino-cli toolchains that
//   deploy/install_compilation_toolchains.sh installs (the Docker image has them) and take
//   minutes, so they only run with COMPILE_TESTS=all.
//   arduino-cli prefers a dwengo platform installed in its data folder (~/.arduino15 by
//   default) over the vendored one in backend/compilation/hardware/. An old one there makes
//   these tests fail (for example "'LED13' was not declared" on the Halberd); point
//   ARDUINO_DIRECTORIES_DATA at a folder with only the toolchains, as the Docker image does.

import { afterAll, describe, expect, it, jest } from '@jest/globals';
import { execSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';
import { ctx, useApp } from './route_helpers';
import { Compiler, getCompiler } from '../../../../backend/compile/compiler';

// Its own work folder: the default one may be in use by a server on this machine.
process.env.COMPILE_WORK_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'compile-test-'));

useApp('production');
jest.setTimeout(10 * 60 * 1000);
afterAll(() => fs.rmSync(process.env.COMPILE_WORK_DIR as string, { recursive: true, force: true }));

const BLINK = `#include <Wire.h>
#include <Dwenguino.h>
#include <LiquidCrystal.h>

void setup() {
  initDwenguino();
}

void loop() {
  digitalWrite(LED13, HIGH);
  delay(500);
  digitalWrite(LED13, LOW);
  delay(500);
}
`;

const BROKEN = BLINK.replace('delay(500);', 'delay(500)');

function hasDwenguinoToolchain(): boolean {
    try {
        execSync('make --version', { stdio: 'ignore' });
    } catch {
        return false;
    }
    return fs.existsSync(path.resolve('backend/compilation/hardware/tools/avr/bin/avr-gcc'));
}

/** POST a program; binary bodies are kept as a Buffer. */
function compile(route: string, code: unknown) {
    return request(ctx.app).post(`/utilities/${route}`).send({ code })
        .buffer(true).parse((res, done) => {
            const chunks: Buffer[] = [];
            res.on('data', (c) => chunks.push(c));
            res.on('end', () => done(null, Buffer.concat(chunks)));
        });
}

function errorReport(body: Buffer) {
    return JSON.parse(body.toString('utf8'));
}

describe('programs that are refused before compiling', () => {
    it.each([
        ['getDwenguinoBinary', '#include "/etc/passwd"\nvoid setup(){} void loop(){}'],
        ['getHalberdBinary', 'asm(".incbin \\"/proc/self/environ\\"");\nvoid setup(){} void loop(){}'],
        ['getDwenguinoV3Binary', undefined],
        ['getDwenguinoBinary', 42],
    ])('%s refuses %j', async (route, code) => {
        const res = await compile(route, code);
        expect(res.status).toBe(200);
        const report = errorReport(res.body);
        expect(report).toMatchObject({ status: 'error', info: 'The program was not compiled' });
        expect(report.trace.length).toBeGreaterThan(0);
    });
});

const dwenguino = hasDwenguinoToolchain() ? describe : describe.skip;
if (!hasDwenguinoToolchain()) {
    console.warn('Skipping the Dwenguino compile tests: make or the bundled AVR toolchain is missing.');
}

dwenguino('compiling for the Dwenguino', () => {
    it('returns a binary for a correct program', async () => {
        const res = await compile('getDwenguinoBinary', BLINK);
        expect(res.status).toBe(200);
        expect(res.headers['content-disposition']).toContain('program.dw');
        expect(res.body.length).toBeGreaterThan(1000);
    });

    it('returns the compiler errors, without server paths, for a broken program', async () => {
        const res = await compile('getDwenguinoBinary', BROKEN);
        expect(res.status).toBe(200);
        const report = errorReport(res.body);
        expect(report).toMatchObject({ status: 'error', info: 'An error occured during compilation' });
        expect(report.trace).toMatch(/error/i);
        expect(report.trace).not.toContain(path.resolve('backend/compilation'));
        expect(report.trace).not.toContain(getCompiler().config.workDir);
    });

    it('keeps a build folder in the work folder and never writes to the toolchain', async () => {
        const sketches = (dir: string) => fs.readdirSync(dir).filter((f) => f.startsWith('sketch'));
        const toolchainBefore = sketches('backend/compilation');
        await compile('getDwenguinoBinary', BLINK);
        await compile('getDwenguinoBinary', BROKEN);
        expect(sketches('backend/compilation')).toEqual(toolchainBefore);
        // Compiles one after the other share one slot.
        expect(sketches(getCompiler().config.workDir)).toEqual(['sketch-dwenguino0']);
    });

    it('compiles the next program in a slot after a compile error, and not the previous one', async () => {
        const other = BLINK.replace(/delay\(500\)/g, 'delay(250)'); // not in the cache yet
        const first = await compile('getDwenguinoBinary', BLINK.replace(/delay\(500\)/g, 'delay(750)'));
        expect(first.headers['content-disposition']).toContain('program.dw');
        expect(errorReport((await compile('getDwenguinoBinary', BROKEN)).body).status).toBe('error');
        const next = await compile('getDwenguinoBinary', other);
        expect(next.headers['content-disposition']).toContain('program.dw');
        expect(next.body.equals(first.body)).toBe(false);
    });

    it('throws a slot away when the compiler is killed', async () => {
        const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'compile-timeout-'));
        try {
            const compiler = new Compiler({ ...getCompiler().config, workDir, cacheBytes: 0,
                timeoutMs: { dwenguino: 200, halberd: 200, dwenguino_v3: 200 } });
            const result = await compiler.compile('dwenguino', BLINK);
            expect(result).toMatchObject({ ok: false, message: { killed: true } });
            expect(fs.readdirSync(workDir).filter((f) => f.startsWith('sketch'))).toEqual([]);
        } finally {
            fs.rmSync(workDir, { recursive: true, force: true });
        }
    });
});

const arduinoCli = process.env.COMPILE_TESTS === 'all' ? describe : describe.skip;

arduinoCli.each([
    ['Halberd', 'getHalberdBinary'],
    ['Dwenguino V3', 'getDwenguinoV3Binary'],
])('compiling for the %s', (board, route) => {
    it('returns a UF2 file for a correct program', async () => {
        const res = await compile(route, BLINK);
        expect(res.status).toBe(200);
        expect(res.headers['content-disposition']).toContain('.uf2');
        // Every UF2 block starts with the magic number 0x0A324655 ("UF2\n").
        expect(res.body.readUInt32LE(0)).toBe(0x0A324655);
    });

    it('returns the compiler errors for a broken program', async () => {
        const report = errorReport((await compile(route, BROKEN)).body);
        expect(report).toMatchObject({ status: 'error', info: 'An error occured during compilation' });
        expect(report.trace).not.toContain(path.resolve('backend/compilation'));
        expect(report.trace).not.toContain(getCompiler().config.workDir);
    });
});
