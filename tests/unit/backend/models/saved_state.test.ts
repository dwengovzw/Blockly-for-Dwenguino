/**
 * @jest-environment node
 */
import { SavedState } from '../../../../backend/dist/models/saved_state.model'
import { describe, expect, it } from '@jest/globals';
import { Types } from 'mongoose';

function savedState(fields = {}) {
    return new SavedState({ name: "test", savedAt: new Date(), user: new Types.ObjectId(), ...fields })
}

describe("SavedState board", () => {
    it("defaults to the Dwenguino for programs saved without a board", () => {
        const state = savedState()
        expect(state.validateSync()).toBeUndefined()
        expect(state.board).toBe("dwenguino")
    })
    it("accepts every known board", () => {
        for (const board of ["dwenguino", "dwenguino_v3", "halberd"]) {
            expect(savedState({ board }).validateSync()).toBeUndefined()
        }
    })
    it("rejects an unknown board", () => {
        expect(savedState({ board: "arduino_uno" }).validateSync()).toBeDefined()
    })
})
