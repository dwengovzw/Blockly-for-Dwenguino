// Earlier versions of a project (A15.15): the size of one, and which goes when there are too many.
import { describe, expect, it } from '@jest/globals';
import { versionSize, versionToThin } from '../../../../shared/types/project_version';

describe('the size of a version', () => {
    it('counts the blocks of a project in blocks, shadow values not', () => {
        const blocklyXml = '<xml><block type="a"><value name="X"><shadow type="n"></shadow><block type="b"></block></value><next><block type="c"/></next></block></xml>';
        expect(versionSize({ view: 'blocks', blocklyXml, cppCode: [{ cppCode: 'int x;' }] })).toEqual({ blocks: 3, codeLines: 0, parts: 0, wires: 0 });
    });

    it('counts the lines with something on them of a project of code', () => {
        const cppCode = [{ cppCode: 'void setup(){\n\n}\n' }, { cppCode: '  \nint x;' }];
        expect(versionSize({ view: 'text', blocklyXml: '<xml><block type="a"></block></xml>', cppCode })).toEqual({ blocks: 0, codeLines: 3, parts: 0, wires: 0 });
    });

    it('counts what is on the breadboard', () => {
        const scenarioDocuments = { breadboard: { version: 1, data: { parts: [{}, {}], wires: [{}, {}, {}] } } };
        expect(versionSize({ view: 'blocks', blocklyXml: '', scenarioDocuments })).toMatchObject({ parts: 2, wires: 3 });
    });

    it('takes anything without failing', () => {
        for (const content of [null, undefined, {}, { blocklyXml: 5, cppCode: 'x', scenarioDocuments: { breadboard: { data: { parts: 'many' } } } }]) {
            expect(versionSize(content)).toEqual({ blocks: 0, codeLines: 0, parts: 0, wires: 0 });
        }
    });
});

describe('which version goes when there are too many', () => {
    const at = (minutes, handedIn = false) => ({ savedAt: new Date(2026, 0, 1, 0, minutes), handedIn });

    it('is the one closest to its neighbours', () => {
        expect(versionToThin([at(0), at(10), at(20), at(22), at(40), at(90)])).toBe(2); // between 10 and 22
    });

    it('is never the first, the last or one that was handed in', () => {
        expect(versionToThin([at(0), at(1, true), at(2), at(50)])).toBe(2);
        expect(versionToThin([at(0), at(1, true), at(2, true), at(3)])).toBe(null);
        expect(versionToThin([at(0), at(1)])).toBe(null);
        expect(versionToThin([])).toBe(null);
    });

    it('keeps the list spread out when it is used again and again', () => {
        let versions = Array.from({ length: 60 }, (_, n) => at(n * 10));
        while (versions.length > 20) {
            versions.splice(versionToThin(versions), 1);
        }
        const gaps = versions.slice(1).map((version, n) => (version.savedAt - versions[n].savedAt) / 60000);
        expect(versions[0]).toEqual(at(0));
        expect(versions[versions.length - 1]).toEqual(at(590));
        expect(Math.max(...gaps)).toBeLessThanOrEqual(60);
    });
});
