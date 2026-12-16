// Where a pupil stands with an assignment, and the deadline in a form (A15.10).
import { describe, expect, it } from '@jest/globals';
import { handInState, deadlineToField, deadlineFromField } from '../../../../shared/types/assignment';

describe('where a pupil stands with an assignment', () => {
    const now = new Date('2031-05-01T12:00:00Z');
    const before = '2031-05-02T12:00:00Z';
    const after = '2031-04-30T12:00:00Z';

    it('is open without a deadline and before it', () => {
        expect(handInState({ deadline: null, handedInAt: null, late: false }, now)).toBe('open');
        expect(handInState({ deadline: before, handedInAt: null, late: false }, now)).toBe('open');
    });

    it('is overdue after the deadline, until it is handed in', () => {
        expect(handInState({ deadline: after, handedInAt: null, late: false }, now)).toBe('overdue');
        expect(handInState({ deadline: after, handedInAt: '2031-05-01T11:00:00Z', late: true }, now)).toBe('handedInLate');
    });

    it('stays handed in on time when the deadline passes later', () => {
        expect(handInState({ deadline: after, handedInAt: '2031-04-29T11:00:00Z', late: false }, now)).toBe('handedIn');
    });

    it('is to improve while the teacher asks for it, until the pupil hands in again (A15.12)', () => {
        const handed = { deadline: null, handedInAt: '2031-04-29T11:00:00Z', late: false };
        const feedback = { text: 'x', improve: true, givenAt: '2031-04-30T08:00:00Z', read: false, current: true };
        expect(handInState({ ...handed, feedback }, now)).toBe('toImprove');
        expect(handInState({ ...handed, feedback: { ...feedback, current: false } }, now)).toBe('handedIn');
        expect(handInState({ ...handed, feedback: { ...feedback, improve: false } }, now)).toBe('handedIn');
        expect(handInState({ ...handed, late: true, feedback: { ...feedback, improve: false } }, now)).toBe('handedInLate');
    });

    it('reads a deadline that is no date as none', () => {
        expect(handInState({ deadline: 'soon', handedInAt: null, late: false }, now)).toBe('open');
    });
});

describe('the deadline in a form', () => {
    it('goes to the field and back without moving', () => {
        const iso = '2031-05-01T10:30:00.000Z';
        const field = deadlineToField(iso);
        expect(field).toMatch(/^2031-0[45]-\d\dT\d\d:\d\d$/);
        expect(deadlineFromField(field)).toBe(iso);
    });

    it('is empty for no deadline, and null for an empty field', () => {
        expect(deadlineToField(null)).toBe('');
        expect(deadlineToField('nonsense')).toBe('');
        expect(deadlineFromField('')).toBe(null);
        expect(deadlineFromField('nonsense')).toBe(null);
    });
});
