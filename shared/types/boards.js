// shared/types/boards.ts
//
// The boards a program can be compiled for. Shared by the frontend (board selector,
// download file name) and the backend (compilation routes).
export const BOARDS = {
    dwenguino: {
        key: "dwenguino",
        label: "Dwenguino",
        compilationRoute: "/utilities/getDwenguinoBinary",
        fileExtension: ".dw",
    },
    dwenguino_v3: {
        key: "dwenguino_v3",
        label: "Dwenguino V3",
        compilationRoute: "/utilities/getDwenguinoV3Binary",
        fileExtension: ".uf2",
        uf2Drive: "DWENGUINO3",
    },
    halberd: {
        key: "halberd",
        label: "Halberd",
        compilationRoute: "/utilities/getHalberdBinary",
        fileExtension: ".uf2",
        uf2Drive: "HALBERD",
    },
};
export const DEFAULT_BOARD = "dwenguino";
export function isBoardKey(value) {
    return typeof value === "string" && Object.prototype.hasOwnProperty.call(BOARDS, value);
}
//# sourceMappingURL=boards.js.map