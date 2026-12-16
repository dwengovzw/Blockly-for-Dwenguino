import { describe, expect, it } from '@jest/globals';
import { SHARING_CODE, joinLink, qrPath } from '../../../../../../../../Blockly-for-Dwenguino/dashboards/js/src/components/classes/join_link_model';

describe('the link to join a class', () => {
    it('leads to the join page of the dashboard, in the language of the teacher', () => {
        expect(joinLink('ABCD1234', 'https://example.org/app', 'nl'))
            .toBe('https://example.org/app/dashboard/join/ABCD1234?lang=nl');
    });

    it('accepts a sharing code and nothing that could change a path', () => {
        expect(SHARING_CODE.test('ABCD1234')).toBe(true);
        for (const wrong of ['', 'abc', '../all', 'ABCD 1234', 'ABCD1234/x', 'A'.repeat(17)]) {
            expect(SHARING_CODE.test(wrong)).toBe(false);
        }
    });
});

describe('the QR code of a link', () => {
    const { path, size } = qrPath(joinLink('ABCD1234', 'https://example.org', 'nl'));
    const dark = new Set([...path.matchAll(/M(\d+) (\d+)h1v1h-1z/g)].map((m) => `${m[1]},${m[2]}`));

    it('is a square of a size a QR code can have', () => {
        expect(size).toBeGreaterThanOrEqual(21);
        expect((size - 17) % 4).toBe(0);
        expect(dark.size).toBeGreaterThan(size);
    });

    it('has the three finder patterns in its corners', () => {
        const finder = (x0, y0) => {
            for (let y = 0; y < 7; y++) {
                for (let x = 0; x < 7; x++) {
                    const ring = Math.max(Math.abs(x - 3), Math.abs(y - 3));
                    expect(dark.has(`${x0 + x},${y0 + y}`)).toBe(ring !== 2);
                }
            }
        };
        finder(0, 0);
        finder(size - 7, 0);
        finder(0, size - 7);
    });

    it('differs for another link', () => {
        expect(qrPath(joinLink('ABCD1235', 'https://example.org', 'nl')).path).not.toBe(path);
    });
});
