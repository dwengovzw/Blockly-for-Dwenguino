/**
 * What the board does to the circuit on its shield (REFACTORING_PLAN.md A12.8): the voltages it
 * supplies, and what each of its pins does. The solver reads only this of the board.
 */
import { BOARD_PINS } from "../../../../../../../shared/types/board_pins.ts";
import type { BoardKey } from "../../../../../../../shared/types/boards.ts";

/** What a pin of the board does: it gives a voltage, or it only measures. */
export type PinState =
    | { mode: "output"; volt: number }
    | { mode: "input"; pullup?: boolean };

export interface BoardConditions {
    /** The voltage of the sockets that supply: the socket's net (VCC, 5V, 3V3, IOREF) → volt. GND is 0. */
    rails: Record<string, number>;
    /** The voltage of a pin that is high, and the most an input pin may get. */
    pinVolt: number;
    /** The resistance inside a pin that gives a voltage, in ohm. */
    pinOhm: number;
    /** The pull-up resistor inside a pin, in ohm. */
    pullupOhm: number;
    /** The current a pin is made for, in ampere. */
    pinMaxAmp: number;
    /** What the pins do, by their net on the shield (D13, A0). A pin that is not named measures. */
    pins: Record<string, PinState>;
}

/** The current a pin of every board is made for (decided 15 December 2026: 20 mA). */
export const PIN_MAX_AMP = 0.02;

/**
 * The conditions of a board whose pins all measure. "+" of the extension connector is the
 * board's own voltage: 5 V on the Dwenguino, 3.3 V on the Dwenguino V3. The sockets "5V" and
 * "3.3V" give what their print says on every board.
 */
export function boardConditions(board: BoardKey, pins: Record<string, PinState> = {}): BoardConditions {
    const volt = BOARD_PINS[board].voltage;
    return {
        rails: { VCC: volt, IOREF: volt, "5V": 5, "3V3": 3.3 },
        pinVolt: volt,
        // From the data sheets, at room temperature: an ATmega pin drops about 0.5 V at 20 mA
        // (25 ohm) and pulls up with 20 to 50 kilo-ohm; an ESP32-S3 pin has about 30 ohm and 45 kilo-ohm.
        pinOhm: volt === 5 ? 25 : 30,
        pullupOhm: volt === 5 ? 35000 : 45000,
        pinMaxAmp: PIN_MAX_AMP,
        pins,
    };
}
