// shared/types/boards.ts
//
// The boards the editor offers. Shared by the frontend (board selector, download file name)
// and the backend (compilation routes, saved programs). boards.js next to this file is its
// compiled copy, which the IDE bundle reads first: change both.
export const BOARDS = {
    dwenguino: {
        key: "dwenguino",
        label: "Dwenguino",
        language: "cpp",
        compilationRoute: "/utilities/getDwenguinoBinary",
        fileExtension: ".dw",
    },
    dwenguino_v3: {
        key: "dwenguino_v3",
        label: "Dwenguino V3",
        language: "cpp",
        compilationRoute: "/utilities/getDwenguinoV3Binary",
        fileExtension: ".uf2",
        uf2Drive: "DWENGUINO3",
    },
    // The Dwenguino V3 with MicroPython on it (REFACTORING_PLAN.md A18): nothing is compiled, the
    // program goes to the board over USB. Hidden until A18.7.
    dwenguino_v3_python: {
        key: "dwenguino_v3_python",
        label: "Dwenguino V3 (Python)",
        language: "micropython",
        hardware: "dwenguino_v3",
        uf2Drive: "DWENGUINO3",
        firmware: "firmware/dwenguino_v3_micropython",
        usb: [{ vendorId: 0x303a, productId: 0x844a }], // as in the firmware's mpconfigboard.h
        hidden: true,
    },
    halberd: {
        key: "halberd",
        label: "Halberd",
        language: "cpp",
        compilationRoute: "/utilities/getHalberdBinary",
        fileExtension: ".uf2",
        uf2Drive: "HALBERD",
    },
};
export const DEFAULT_BOARD = "dwenguino";
export function isBoardKey(value) {
    return typeof value === "string" && Object.prototype.hasOwnProperty.call(BOARDS, value);
}
/** The board whose pins, picture and simulation a board has: itself, unless it names another. */
export function hardwareOf(key) {
    const board = BOARDS[key] || BOARDS[DEFAULT_BOARD];
    return (board.hardware ?? board.key);
}
/** The language of a board's programs. */
export function languageOf(key) {
    return (BOARDS[key] || BOARDS[DEFAULT_BOARD]).language;
}
/** True when the user can choose the board: it is not hidden, or the site's EXTRA_BOARDS names it. */
export function isBoardOffered(key, extra = []) {
    const board = BOARDS[key];
    return !!board && (!board.hidden || extra.includes(key));
}
//# sourceMappingURL=boards.js.map
