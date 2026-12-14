/**
 * The board that is selected in the IDE. The pin block keeps it
 * (blockly/blocks/dwenguino_pins.js); the simulator simulates that board.
 */
import { BOARD_PINS, type BoardPins } from "../../../../../shared/types/board_pins.ts";
import { DEFAULT_BOARD, isBoardKey, type BoardKey } from "../../../../../shared/types/boards";

export function selectedBoard(): BoardKey {
    const pins = (globalThis as any).DwenguinoPins;
    const key = pins && typeof pins.getBoardKey === "function" ? pins.getBoardKey() : null;
    return isBoardKey(key) ? key : DEFAULT_BOARD;
}

/** The pin table of the selected board. */
export function selectedBoardPins(): BoardPins {
    return BOARD_PINS[selectedBoard()];
}
