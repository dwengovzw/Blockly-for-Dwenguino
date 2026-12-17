/**
 * @jest-environment node
 */
// The download of all handed-in work (A15.14): names, the class list and the zip file.
import { describe, expect, it } from '@jest/globals';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { csvSeparator, csvText, fileBaseNames, sheetMoment, zipFileName }
    from '../../../../../../../../Blockly-for-Dwenguino/dashboards/js/src/components/assignments/download_model';
import { crc32, zip } from '../../../../../../../../Blockly-for-Dwenguino/dashboards/js/src/components/assignments/zip';

const pupil = (lastname, firstname, late = false) => ({ lastname, firstname, late });

describe('the file names of handed-in work', () => {
    it('are the pupil\'s name, last name first, with late work marked', () => {
        expect(fileBaseNames([pupil('Peeters', 'Jana'), pupil('Maes', 'Raf', true)], 'te laat')).toEqual(['Peeters Jana', 'Maes Raf (te laat)']);
    });

    it('differ for two pupils with the same name, also when only capitals differ', () => {
        expect(fileBaseNames([pupil('Maes', 'Raf'), pupil('maes', 'raf'), pupil('Maes', 'Raf', true)], 'late'))
            .toEqual(['Maes Raf', 'maes raf 2', 'Maes Raf 3 (late)']);
    });

    it('hold nothing that leaves the folder or that a file name cannot have', () => {
        const names = fileBaseNames([pupil('../../etc', 'pass/wd'), pupil('a:b*c?', '<x>|"y"'), pupil('', ''), pupil('...', '.')], 'late');
        for (const name of names) {
            expect(name).not.toMatch(/[\\/:*?"<>|]|^\.|\.$/);
            expect(name.length).toBeGreaterThan(0);
        }
        expect(names[2]).toBe('pupil');
    });

    it('name the zip file after the assignment', () => {
        expect(zipFileName('Blink: les 3')).toBe('Blink les 3.zip');
        expect(zipFileName('///')).toBe('assignment.zip');
    });
});

describe('the class list', () => {
    it('is CSV with quotes where needed and a byte order mark', () => {
        expect(csvText([['Name', 'State'], ['Maes; Raf', 'said "hi"'], ['Ann', 'two\nlines']], ';'))
            .toBe('﻿Name;State\r\n"Maes; Raf";"said ""hi"""\r\nAnn;"two\nlines"\r\n');
    });

    it('keeps a name that looks like a formula as text', () => {
        expect(csvText([['=HYPERLINK("http://x")', '+1', '-2', '@a', 'a=b']], ',')).toBe('﻿"\'=HYPERLINK(""http://x"")",\'+1,\'-2,\'@a,a=b\r\n');
    });

    it('uses the separator of the computer\'s language', () => {
        expect(csvSeparator('nl-BE')).toBe(';');
        expect(csvSeparator('en-US')).toBe(',');
    });

    it('writes a moment as a spreadsheet reads it', () => {
        expect(sheetMoment(new Date(2026, 11, 6, 9, 5))).toBe('2026-12-06 09:05');
        expect(sheetMoment(null)).toBe('');
        expect(sheetMoment('nonsense')).toBe('');
    });
});

describe('the zip file', () => {
    it('has the known checksum of a text', () => {
        expect(crc32(new TextEncoder().encode('hello'))).toBe(0x3610a686);
    });

    it('is read by another program, with its names and contents', () => {
        const bytes = zip([
            { name: 'Peeters Jana.dwengo', data: new TextEncoder().encode('{"format":"dwengo-project"}') },
            { name: 'Çelik Zoë (te laat).png', data: new Uint8Array([137, 80, 78, 71, 0, 255]) },
            { name: 'leeg.csv', data: new Uint8Array(0) },
        ], new Date(2026, 11, 16, 17, 7, 30));
        const folder = mkdtempSync(join(tmpdir(), 'dwengo-zip-'));
        try {
            const file = join(folder, 'work.zip');
            writeFileSync(file, bytes);
            const script = 'import sys, json, zipfile\nz = zipfile.ZipFile(sys.argv[1])\nassert z.testzip() is None\nprint(json.dumps([[i.filename, list(z.read(i)), list(i.date_time)] for i in z.infolist()]))';
            const read = JSON.parse(execFileSync('python3', ['-c', script, file], { encoding: 'utf8' }));
            expect(read.map((entry) => entry[0])).toEqual(['Peeters Jana.dwengo', 'Çelik Zoë (te laat).png', 'leeg.csv']);
            expect(Buffer.from(read[0][1]).toString()).toBe('{"format":"dwengo-project"}');
            expect(read[1][1]).toEqual([137, 80, 78, 71, 0, 255]);
            expect(read[2][1]).toEqual([]);
            expect(read[0][2]).toEqual([2026, 12, 16, 17, 7, 30]);
        } finally {
            rmSync(folder, { recursive: true, force: true });
        }
    });
});
