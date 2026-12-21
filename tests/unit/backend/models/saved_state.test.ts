/**
 * @jest-environment node
 */
import { SavedState } from '../../../../backend/models/saved_state.model'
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
        for (const board of ["dwenguino", "dwenguino_v3", "dwenguino_v3_python", "halberd"]) {
            expect(savedState({ board }).validateSync()).toBeUndefined()
        }
    })
    it("rejects an unknown board", () => {
        expect(savedState({ board: "arduino_uno" }).validateSync()).toBeDefined()
    })
})

describe("SavedState file names", () => {
    it("keeps only the characters a file name may have", () => {
        const state = savedState({ cppCode: [{ filename: "<b onclick=x>Mijn programma (2).cpp</b>", cppCode: "" }] })
        expect(state.cppCode[0].filename).toBe("b onclickxMijn programma (2).cppb")
    })
    it("names a text program without a file name program.cpp", () => {
        expect(savedState({ cppCode: [{ cppCode: "" }] }).cppCode[0].filename).toBe("program.cpp")
        expect(savedState({ cppCode: [{ filename: "<>", cppCode: "" }] }).cppCode[0].filename).toBe("program.cpp")
    })
})
