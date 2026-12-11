// shared/types/boards.ts
//
// The boards a program can be compiled for. Shared by the frontend (board selector,
// download file name) and the backend (compilation routes).

export interface BoardInfo {
  /** Key stored in saved programs and in the board selector. */
  key: string;
  /** Name shown to the user. */
  label: string;
  /** Route (relative to the server URL) that compiles code for this board. */
  compilationRoute: string;
  /** Extension of the compiled file the user downloads. */
  fileExtension: string;
  /** For UF2 boards: name of the USB drive the bootloader shows. */
  uf2Drive?: string;
}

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
} as const satisfies Record<string, BoardInfo>;

export type BoardKey = keyof typeof BOARDS;

export const DEFAULT_BOARD: BoardKey = "dwenguino";

export function isBoardKey(value: unknown): value is BoardKey {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(BOARDS, value);
}
