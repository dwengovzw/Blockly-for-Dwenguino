/**
 * @jest-environment node
 */
import { describe, expect, it } from '@jest/globals';
import { safeFileName, DEFAULT_FILE_NAME, MAX_FILE_NAME_LENGTH } from '../../../../shared/constants/file_names';

describe('safeFileName', () => {
    it('keeps letters in any script, digits, spaces and . _ - ( )', () => {
        for (const name of ['blocks.cpp', 'Mijn programma (2).cpp', 'één_twee-drie.cpp', 'Πρόγραμμα.cpp', 'برنامج.cpp']) {
            expect(safeFileName(name)).toBe(name);
        }
    });

    it('removes everything that could be markup or a path', () => {
        expect(safeFileName('<img src=x onerror="alert(1)">a.cpp')).toBe('img srcx onerroralert(1)a.cpp');
        expect(safeFileName('a&amp;b\'c"d`e.cpp')).toBe('aampbcde.cpp');
        expect(safeFileName('../../etc/passwd')).toBe('....etcpasswd');
        expect(safeFileName('a\nb\tc.cpp')).toBe('a b c.cpp');
    });

    it('shortens long names', () => {
        expect(safeFileName('a'.repeat(200) + '.cpp')).toHaveLength(MAX_FILE_NAME_LENGTH);
    });

    it('falls back to program.cpp when nothing usable is left', () => {
        for (const value of ['', '   ', '...', '<>', undefined, null, 42, {}, ['a.cpp']]) {
            expect(safeFileName(value)).toBe(DEFAULT_FILE_NAME);
        }
    });
});
