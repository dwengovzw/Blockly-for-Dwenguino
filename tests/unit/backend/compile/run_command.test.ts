// Tests for A5.1 (REFACTORING_PLAN.md): running toolchain commands and the compile queue.

import { describe, expect, it } from '@jest/globals';
import { runCommand } from '../../../../backend/compile/run_command';
import { CompileQueue, QueueFullError } from '../../../../backend/compile/compile_queue';
import { signDwenguinoProgram } from '../../../../backend/compile/compiler';

const isRunning = (pid: number) => {
    try {
        process.kill(pid, 0);
        return true;
    } catch {
        return false;
    }
};

describe('runCommand', () => {
    it('returns the exit code and the output', async () => {
        const result = await runCommand('sh', ['-c', 'echo out; echo err >&2; exit 3'], { timeoutMs: 10000 });
        expect(result).toMatchObject({ code: 3, killed: false, stdout: 'out\n', stderr: 'err\n' });
    });

    it('passes arguments without a shell', async () => {
        const result = await runCommand('echo', ['$HOME; rm -rf /'], { timeoutMs: 10000 });
        expect(result.stdout).toBe('$HOME; rm -rf /\n');
    });

    it('kills the whole process group on timeout, also what the program started', async () => {
        const started = Date.now();
        // The shell starts a background sleep and prints its pid, then waits itself.
        const result = await runCommand('sh', ['-c', 'sleep 30 & echo $!; sleep 30'], { timeoutMs: 500 });
        expect(Date.now() - started).toBeLessThan(5000);
        expect(result.killed).toBe(true);
        expect(result.signal).toBe('SIGKILL');
        const backgroundPid = parseInt(result.stdout, 10);
        expect(backgroundPid).toBeGreaterThan(0);
        await new Promise((r) => setTimeout(r, 100));
        expect(isRunning(backgroundPid)).toBe(false);
    });

    it('kills a program that writes too much output', async () => {
        const result = await runCommand('sh', ['-c', 'yes'], { timeoutMs: 10000, maxOutputBytes: 64 * 1024 });
        expect(result.killed).toBe(true);
        expect(result.stdout.length).toBeLessThanOrEqual(64 * 1024);
    });

    it('reports a program that does not exist', async () => {
        const result = await runCommand('/nonexistent/program', [], { timeoutMs: 10000 });
        expect(result.code).toBeNull();
        expect(result.stderr).toContain('ENOENT');
    });
});

describe('CompileQueue', () => {
    const later = () => {
        let resolve!: () => void;
        const promise = new Promise<void>((r) => (resolve = r));
        return { promise, resolve };
    };

    it('runs at most `concurrency` tasks at once, the rest in order', async () => {
        const queue = new CompileQueue(2, 10);
        const gates = [later(), later(), later()];
        const order: number[] = [];
        const tasks = gates.map((gate, i) => queue.run(async () => {
            order.push(i);
            await gate.promise;
            return i;
        }));
        await new Promise((r) => setTimeout(r, 10));
        expect(order).toEqual([0, 1]);
        expect(queue.stats).toEqual({ running: 2, waiting: 1 });
        gates[0].resolve();
        await tasks[0];
        await new Promise((r) => setTimeout(r, 10));
        expect(order).toEqual([0, 1, 2]);
        gates[1].resolve();
        gates[2].resolve();
        expect(await Promise.all(tasks)).toEqual([0, 1, 2]);
        expect(queue.stats).toEqual({ running: 0, waiting: 0 });
    });

    it('refuses a task when the line is full', async () => {
        const queue = new CompileQueue(1, 1);
        const gate = later();
        const first = queue.run(() => gate.promise);
        const second = queue.run(async () => 'second');
        await expect(queue.run(async () => 'third')).rejects.toBeInstanceOf(QueueFullError);
        gate.resolve();
        await first;
        expect(await second).toBe('second');
    });

    it('frees the place when a task fails', async () => {
        const queue = new CompileQueue(1, 5);
        await expect(queue.run(async () => { throw new Error('broken'); })).rejects.toThrow('broken');
        expect(await queue.run(async () => 'next')).toBe('next');
        expect(queue.stats).toEqual({ running: 0, waiting: 0 });
    });
});

describe('signDwenguinoProgram', () => {
    it('puts the 512-byte header with signature and sector count before the program', () => {
        const program = Buffer.alloc(1300, 0xab);
        const signed = signDwenguinoProgram(program);
        expect(signed.length).toBe(512 + 1300);
        expect([...signed.subarray(0, 5)]).toEqual([0x74, 0x08, 0xcc, 0x96, 3]);
        expect(signed.subarray(5, 512).every((b) => b === 0)).toBe(true);
        expect(signed.subarray(512).equals(program)).toBe(true);
    });
});
