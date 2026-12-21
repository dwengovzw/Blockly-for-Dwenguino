/**
 * @jest-environment node
 */

// Tests for the A1 security fixes (REFACTORING_PLAN.md).

import { describe, expect, it, jest } from '@jest/globals';
import { buildCompilerEnv, compilerUserOptions, validateSketchSource, hideServerPaths, MAX_SOURCE_LENGTH }
    from '../../../../backend/controllers/compile_guard';
import { runCommand } from '../../../../backend/compile/run_command';
import { jsonForInlineScript } from '../../../../backend/utils/safe_json';
import { findOperatorKey, rejectOperatorKeys } from '../../../../backend/middleware/reject_operator_keys';
import { isBlockedStaticPath } from '../../../../backend/middleware/static_file_guard';

describe('compiler environment', () => {
    const serverEnv = {
        PATH: '/usr/bin',
        HOME: '/home/node',
        LANG: 'C.UTF-8',
        ARDUINO_DATA_DIR: '/arduino',
        JWT_SECRET: 'jwt-secret-value',
        COOKIE_SECRET: 'cookie-secret-value',
        MONGODB_URI: 'mongodb://user:pass@db/blockly',
        LEERID_CLIENT_SECRET: 'oauth-secret-value',
    };

    it('keeps only what the toolchain needs', () => {
        expect(buildCompilerEnv({}, serverEnv)).toEqual({
            PATH: '/usr/bin', HOME: '/home/node', LANG: 'C.UTF-8', ARDUINO_DATA_DIR: '/arduino',
        });
    });

    it('adds the extra variables of a compile', () => {
        expect(buildCompilerEnv({ ARDUINO_DIRECTORIES_USER: '/tmp/sketch' }, serverEnv).ARDUINO_DIRECTORIES_USER)
            .toBe('/tmp/sketch');
    });

    it('never gives the compiler process the server secrets', async () => {
        process.env.JWT_SECRET = 'jwt-secret-value-for-test';
        const output = (await runCommand('env', [], { timeoutMs: 10000 })).stdout;
        expect(output).toContain('PATH=');
        expect(output).not.toContain('jwt-secret-value-for-test');
        expect(output).not.toContain('JWT_SECRET');
    });

    it('runs the compiler as another user only when COMPILE_UID and COMPILE_GID are set', () => {
        expect(compilerUserOptions({})).toEqual({});
        expect(compilerUserOptions({ COMPILE_UID: '1000' })).toEqual({});
        expect(compilerUserOptions({ COMPILE_UID: '1000', COMPILE_GID: '1000' })).toEqual({ uid: 1000, gid: 1000 });
    });
});

describe('validateSketchSource', () => {
    const program = (extra: string) => `#include <Arduino.h>\n${extra}\nvoid setup(){}\nvoid loop(){}\n`;

    it.each([
        ['a block program', program('#include <Servo.h>\n#include "LiquidCrystal.h"\nServo s;')],
        ['a local header', program('#include "utils/helpers.h"')],
        ['code with comments and strings', program('// asmx is fine in a name\nint asmCount = 0; /* # include */ char c = \'#\';\nconst char* s = "/etc/passwd";')],
        ['digit separators', program('long big = 1\'000\'000;')],
    ])('accepts %s', (_name, code) => {
        expect(validateSketchSource(code)).toBeNull();
    });

    it.each([
        ['no code', undefined],
        ['code that is not text', { code: 'x' }],
        ['a huge program', 'x'.repeat(MAX_SOURCE_LENGTH + 1)],
        ['an absolute include', program('#include "/home/node/deploy/backend/.env"')],
        ['an absolute system include', program('#include </proc/self/environ>')],
        ['a parent-folder include', program('#include "../../.env"')],
        ['a hidden parent-folder include', program('#include <hardware/../../../.env>')],
        ['include_next', program('#include_next "/etc/passwd"')],
        ['#import', program('#import "/etc/passwd"')],
        ['#embed', program('const char d[] = {\n#embed "/etc/passwd"\n};')],
        ['a computed include', program('#define F "/etc/passwd"\n#include F')],
        ['an include split over lines', program('#inc\\\nlude "/etc/passwd"')],
        ['a comment inside the directive', program('#/**/include "/etc/passwd"')],
        ['a comment before the directive', program('/**/#include "/etc/passwd"')],
        ['a comment after include', program('#include/**/"/etc/passwd"')],
        ['a digraph directive', program('%:include "/etc/passwd"')],
        ['inline assembly', program('asm(".incbin \\"/proc/self/environ\\"");')],
        ['__asm__', program('__asm__ volatile ("nop");')],
        ['incbin built from strings', program('void f(){ __asm(".inc" "bin \\"/x\\""); }')],
        ['token pasting', program('#define A(x,y) x##y\nA(as,m)(".inc" "bin \\"/x\\"");')],
        ['a raw string', program('const char* s = R"x( " /* )x";\n#include "/etc/passwd"\n')],
        ['a digit-separator trick', program('int x = 1\'0 + \'"\'; const char* s = "/*";\n/**/#include "/etc/passwd"\n')],
    ])('refuses %s', (_name, code) => {
        expect(validateSketchSource(code)).toEqual(expect.any(String));
    });
});

describe('hideServerPaths', () => {
    it('removes server folders from compiler output', () => {
        const folder = '/home/node/deploy/backend/compilation';
        const output = `${folder}/sketch-AbC123/sketch.cpp:3:1: error: 'x' was not declared\n`
            + `${folder}/sketch-AbC123/build-AbC123/sketch.cpp.o: in function loop\n`
            + `${folder}/hardware/dwengo/avr/cores/Arduino.h:10: note`;
        const hidden = hideServerPaths(output, folder);
        expect(hidden).not.toContain('/home/node');
        expect(hidden).toContain("sketch.cpp:3:1: error: 'x' was not declared");
    });
});

describe('jsonForInlineScript', () => {
    it('cannot close the script element or open a comment', () => {
        const json = jsonForInlineScript({ cppCode: '</script><script>alert(1)</script><!--' });
        expect(json).not.toMatch(/<|>/);
        expect(JSON.parse(json)).toEqual({ cppCode: '</script><script>alert(1)</script><!--' });
    });

    it('escapes line separators that end a JavaScript string', () => {
        expect(jsonForInlineScript('a\u2028b\u2029c')).toBe('"a\\u2028b\\u2029c"');
    });
});

describe('rejectOperatorKeys', () => {
    it('finds MongoDB operators at any depth', () => {
        expect(findOperatorKey({ uuid: { $ne: 'x' } })).toBe('$ne');
        expect(findOperatorKey({ a: [{ b: { $gt: '' } }] })).toBe('$gt');
        expect(findOperatorKey({ uuid: 'abc', cppCode: [{ filename: 'a.cpp', cppCode: 'x = $y' }] })).toBeNull();
    });

    it('answers 400 to ?uuid[$ne]=x and passes normal requests on', () => {
        const res: any = { status: jest.fn().mockReturnThis(), send: jest.fn() };
        const next = jest.fn();
        rejectOperatorKeys({ query: { uuid: { $ne: 'x' } }, body: {}, params: {} } as any, res, next);
        expect(res.status).toHaveBeenCalledWith(400);
        expect(next).not.toHaveBeenCalled();

        rejectOperatorKeys({ query: { uuid: 'abc' }, body: { xml: '<xml/>' }, params: {} } as any, res, next);
        expect(next).toHaveBeenCalled();
    });
});

describe('static file guard', () => {
    it.each([
        '/DwenguinoIDE/js/dist/dwenguinoblockly.bundle.js',
        '/DwenguinoIDE/css/style.css',
        '/DwenguinoIDE/js/src/settings.js',
        '/DwenguinoIDE/js/dist/blockly/blockly.bundle.js',
        '/DwenguinoIDE/js/src/goog_shim.js',
        '/DwenguinoIDE/img/dwengo_logo.png',
        '/blockly/blocks/dwenguino_pins.js',
        '/blockly/generators/arduino/base.js',
        '/DwenguinoIDE/js/dist/blockly/msg/nl.js',
        '/dashboards/js/dist/dashboards.bundle.js',
        '/dashboards/js/dist/ide_i18n.bundle.js',
        '/dashboards/js/dist/locale-nl.chunk.js',
        '//DwenguinoIDE/levels/board.xml',
        '/DwenguinoIDE/models/gripper_kit.glb',
        '/DwenguinoIDE/firmware/dwenguino_v3_micropython/firmware.json',
        '/DwenguinoIDE/firmware/dwenguino_v3_micropython/dwenguino_v3_micropython-0.2.0.uf2',
        '/',
    ])('serves %s', (path) => {
        expect(isBlockedStaticPath(path, true)).toBe(false);
    });

    it.each([
        '/blockly/demos/index.html',
        '/blockly/tests/jsunit/index.html',
        '/admin.html',
        '/index.ejs',
        '/DwenguinoIDE/js/src/textual_editor/textual_editor.ts',
        '/DwenguinoIDE/js/src/scenario/gripper/docs/QUICK_REFERENCE.md',
        '/DwenguinoIDE/js/src/DwenguinoSimulation_backup2.js',
        '/DwenguinoIDE/js/dist/dwenguinoblockly.bundle.js.map',
        '/blockly/package.json',
        '/.gitignore',
        '/DwenguinoIDE/js/src/%2e%2e/x.ts',
        // Not on the allow-list
        '/DwenguinoIDE/js/src/dwenguino_blockly.js',
        '/DwenguinoIDE/js/src/scenario/gripper/descriptors/halberd_linkage_gripper_assembly_descriptor.json',
        '/blockly/core/blockly.js',
        '/blockly/blockly_compressed.js',
        '/blockly/msg/js/nl.js',
        '/DwenguinoIDE/msg/en.js',              // translations moved to @lit/localize (A8.6)
        '/DwenguinoIDE/js/src/language_select.js',
        '/blockly/blockly_uncompressed.js',
        '/blockly/build.py',
        '/dashboards/xliff/nl.xlf',
        '/declarations.d.ts',
        '/DwenguinoIDE/css/../js/src/dwenguino_blockly.js',
        '/DwenguinoIDE/css/%2e%2e/%2e%2e/blockly/build.py',
        '/DwenguinoIDE/css\\..\\x.js',
    ])('refuses %s in production', (path) => {
        expect(isBlockedStaticPath(path, true)).toBe(true);
    });

    it('serves source maps outside production', () => {
        expect(isBlockedStaticPath('/DwenguinoIDE/js/dist/dwenguinoblockly.bundle.js.map', false)).toBe(false);
    });
});
