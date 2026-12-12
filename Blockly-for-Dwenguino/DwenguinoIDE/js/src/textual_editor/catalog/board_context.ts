import { DEFAULT_BOARD, isBoardKey } from "../../../../../../shared/types/boards.js";
import type { IntelliSenseContext } from "./intellisense";
import type { BoardKey, BoardPin } from "./types";

/** The part of DwenguinoPins (blockly/blocks/dwenguino_pins.js) IntelliSense reads. */
interface PinsModule {
    BOARDS: Record<string, { order: string[]; pins: Record<string, Record<string, boolean>> }>;
    getBoardKey(): string;
    cppName(pin: string): string;
}

function pinsModule(): PinsModule | undefined {
    return (globalThis as { DwenguinoPins?: PinsModule }).DwenguinoPins;
}

/** The board the board selector shows (DwenguinoBlockly.setCurrentBoard passes it to DwenguinoPins). */
export function currentBoard(): BoardKey {
    const key = pinsModule()?.getBoardKey();
    return key && isBoardKey(key) ? key : DEFAULT_BOARD;
}

/** The board's pins by their C++ names, with what each can do. */
export function boardPins(board: BoardKey): BoardPin[] {
    const pins = pinsModule();
    const entry = pins?.BOARDS[board];
    if (!pins || !entry) {
        return [];
    }
    return entry.order.map((name) => ({
        name: pins.cppName(name),
        capabilities: Object.keys(entry.pins[name]).filter((c) => entry.pins[name][c]),
    }));
}

/** The context of a request, read when it is made, so that it follows the board selector. */
export function currentContext(): IntelliSenseContext {
    const board = currentBoard();
    return { board, pins: boardPins(board), text: (id) => DwengoUI.t(id) };
}
