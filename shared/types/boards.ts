// shared/types/boards.ts
//
// The boards the editor offers. Shared by the frontend (board selector, download file name)
// and the backend (compilation routes, saved programs). boards.js next to this file is its
// compiled copy, which the IDE bundle reads first: change both.

/** The language a board is programmed in: C++ compiled by the server, or Python sent to MicroPython on the board. */
export type BoardLanguage = "cpp" | "micropython";

export interface BoardInfo {
  /** Key stored in saved programs and in the board selector. */
  key: string;
  /** Name shown to the user. */
  label: string;
  /** The language of its programs. */
  language: BoardLanguage;
  /**
   * For an entry that is another entry's board with another language: that entry's key. Its
   * pins, picture and simulation are that board's (see hardwareOf).
   */
  hardware?: string;
  /** For a C++ board: route (relative to the server URL) that compiles code for it. */
  compilationRoute?: string;
  /** Extension of the compiled file the user downloads. */
  fileExtension?: string;
  /** For UF2 boards: name of the USB drive the bootloader shows. */
  uf2Drive?: string;
  /**
   * For a MicroPython board: the folder of its firmware, relative to the IDE's folder
   * (DwenguinoIDE/). It holds firmware.json, the .uf2 and the description of the dwenguino module.
   */
  firmware?: string;
  /**
   * For a MicroPython board: the USB ids its serial port has while MicroPython runs. The editor
   * offers only such a port for an upload, so it never opens a board that runs a C++ program.
   */
  usb?: readonly { vendorId: number; productId: number }[];
  /** Not offered, unless the site's setting EXTRA_BOARDS names it (see isBoardOffered). */
  hidden?: boolean;
}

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
} as const satisfies Record<string, BoardInfo>;

export type BoardKey = keyof typeof BOARDS;

/** The boards that are a board of their own: the ones with pins, a picture and a simulation. */
export type HardwareKey = { [K in BoardKey]: (typeof BOARDS)[K] extends { hardware: string } ? never : K }[BoardKey];

export const DEFAULT_BOARD: BoardKey = "dwenguino";

export function isBoardKey(value: unknown): value is BoardKey {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(BOARDS, value);
}

/** The board whose pins, picture and simulation a board has: itself, unless it names another. */
export function hardwareOf(key: BoardKey): HardwareKey {
  const board: BoardInfo = BOARDS[key] || BOARDS[DEFAULT_BOARD];
  return (board.hardware ?? board.key) as HardwareKey;
}

/** The language of a board's programs. */
export function languageOf(key: BoardKey): BoardLanguage {
  return (BOARDS[key] || BOARDS[DEFAULT_BOARD]).language;
}

/** True when the user can choose the board: it is not hidden, or the site's EXTRA_BOARDS names it. */
export function isBoardOffered(key: BoardKey, extra: readonly string[] = []): boolean {
  const board: BoardInfo = BOARDS[key];
  return !!board && (!board.hidden || extra.includes(key));
}
