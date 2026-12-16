/**
 * The Dwengo expansion shield (v2.0) as the breadboard scenario shows it (REFACTORING_PLAN.md
 * A12.7): where every socket is, what is printed next to it, and what it is connected to.
 *
 * The shield has three groups of sockets:
 *  - the breadboard: 17 rows; in a row the five holes left of the gap (a to e) are one strip of
 *    metal, and so are the five right of it (f to j). It has no power rails.
 *  - the extension connector: two columns of 20 sockets with every free pin of the board, and
 *    its supply (+) and ground (-).
 *  - the two rows of sockets in the place of an Arduino Uno's: the pin an Arduino shield
 *    expects there is the pin of the same name of the board (SDA is D15, SCL is D14).
 *
 * Lengths are in pitches: the distance between two holes (2.54 mm). x goes right, y goes down.
 * This file knows nothing of the page: the editor draws from it and the solver (A12.8) makes
 * its nets from it. It is also read by the dashboards bundle, so it imports without ".ts".
 */

export type SocketGroup = "breadboard" | "extension" | "arduino";

export interface Socket {
    /** Its name in a circuit document: "c5" (column c, row 5), "xl3", "ad13", ... */
    id: string;
    x: number;
    y: number;
    group: SocketGroup;
    /** What is printed next to it on the shield; "" for a hole of the breadboard. */
    label: string;
    /**
     * What it is connected to. Sockets with the same net are one piece of metal: a pin of the
     * board by its name (D13, A0), GND, VCC (the supply of the board), 5V, 3V3, VIN, RESET, AREF,
     * IOREF, or a strip of the breadboard (row5L). null: connected to nothing.
     */
    net: string | null;
}

/** The size of the shield, in pitches. */
export const SHIELD = { width: 31, height: 24 } as const;

export const ROWS = 17;
export const LEFT_COLUMNS = ["a", "b", "c", "d", "e"] as const;
export const RIGHT_COLUMNS = ["f", "g", "h", "i", "j"] as const;

/** Where the groups are on the shield. */
export const LAYOUT = {
    breadboard: { x: 7, y: 3.5, gap: 3 },
    arduinoLeft: { x: 3, y: 6 },
    arduinoRight: { x: 22, y: 2 },
    extension: { x: 27, y: 2 },
} as const;

const sockets: Socket[] = [];

// The breadboard: column a is at x, column f at x + 4 + gap - 1.
for (let row = 1; row <= ROWS; row++) {
    LEFT_COLUMNS.forEach((column, index) => {
        sockets.push({ id: column + row, x: LAYOUT.breadboard.x + index, y: LAYOUT.breadboard.y + row - 1, group: "breadboard", label: "", net: `row${row}L` });
    });
    RIGHT_COLUMNS.forEach((column, index) => {
        sockets.push({ id: column + row, x: LAYOUT.breadboard.x + 4 + LAYOUT.breadboard.gap + index, y: LAYOUT.breadboard.y + row - 1, group: "breadboard", label: "", net: `row${row}R` });
    });
}

// The extension connector, from the top: [label of the left socket, label of the right socket].
// A digital pin is printed as the blocks name it: "D13" (the real shield prints "13").
const EXTENSION: [string, string][] = [
    ["-", "+"], ["-", "+"],
    ["A7", "D15"], ["A6", "D14"], ["A5", "D13"], ["A4", "D12"], ["A3", "D11"], ["A2", "D10"], ["A1", "D9"], ["A0", "D8"],
    ["D23", "D7"], ["D22", "D6"], ["D21", "D5"], ["D20", "D4"], ["D19", "D3"], ["D18", "D2"], ["D17", "D1"], ["D16", "D0"],
    ["-", "RST"], ["-", "+"],
];
const EXTENSION_NETS: Record<string, string> = { "-": "GND", "+": "VCC", RST: "RESET" };
EXTENSION.forEach(([left, right], index) => {
    const y = LAYOUT.extension.y + index;
    sockets.push({ id: "xl" + (index + 1), x: LAYOUT.extension.x, y, group: "extension", label: left, net: EXTENSION_NETS[left] ?? left });
    sockets.push({ id: "xr" + (index + 1), x: LAYOUT.extension.x + 1, y, group: "extension", label: right, net: EXTENSION_NETS[right] ?? right });
});

// The Arduino sockets on the left: power, a gap of one pitch, analog in. [id, label, net]
const ARDUINO_LEFT: ([string, string, string | null] | null)[] = [
    ["ap1", "", null], ["ap2", "IOREF", "IOREF"], ["ap3", "RESET", "RESET"], ["ap4", "3.3V", "3V3"], ["ap5", "5V", "5V"],
    ["ap6", "GND", "GND"], ["ap7", "GND", "GND"], ["ap8", "Vin", "VIN"],
    null,
    ["aa0", "A0", "A0"], ["aa1", "A1", "A1"], ["aa2", "A2", "A2"], ["aa3", "A3", "A3"], ["aa4", "A4", "A4"], ["aa5", "A5", "A5"],
];
// On the right: SCL to 8, a gap, 7 to 0.
const ARDUINO_RIGHT: ([string, string, string | null] | null)[] = [
    ["ascl", "SCL", "D14"], ["asda", "SDA", "D15"], ["aaref", "AREF", "AREF"], ["agnd", "GND", "GND"],
    ["ad13", "D13", "D13"], ["ad12", "D12", "D12"], ["ad11", "D11", "D11"], ["ad10", "D10", "D10"], ["ad9", "D9", "D9"], ["ad8", "D8", "D8"],
    null,
    ["ad7", "D7", "D7"], ["ad6", "D6", "D6"], ["ad5", "D5", "D5"], ["ad4", "D4", "D4"], ["ad3", "D3", "D3"], ["ad2", "D2", "D2"],
    ["ad1", "D1", "D1"], ["ad0", "D0", "D0"],
];
const addHeader = (rows: typeof ARDUINO_LEFT, place: { x: number; y: number }): void => {
    rows.forEach((row, index) => {
        if (row) {
            sockets.push({ id: row[0], x: place.x, y: place.y + index, group: "arduino", label: row[1], net: row[2] });
        }
    });
};
addHeader(ARDUINO_LEFT, LAYOUT.arduinoLeft);
addHeader(ARDUINO_RIGHT, LAYOUT.arduinoRight);

/** Every socket of the shield. */
export const SOCKETS: readonly Socket[] = sockets;

const byId = new Map(sockets.map((socket) => [socket.id, socket]));
const byPlace = new Map(sockets.map((socket) => [place(socket.x, socket.y), socket]));

function place(x: number, y: number): string {
    return `${Math.round(x * 2)}/${Math.round(y * 2)}`;
}

/** The socket with this id; null for a name that is no socket. */
export function socket(id: unknown): Socket | null {
    return (typeof id === "string" && byId.get(id)) || null;
}

/** The socket at this place; null when there is none. */
export function socketAt(x: number, y: number): Socket | null {
    const found = byPlace.get(place(x, y));
    return found && Math.abs(found.x - x) < 0.01 && Math.abs(found.y - y) < 0.01 ? found : null;
}

/** The socket nearest to a place, when it is within `reach` pitches; else null. */
export function nearestSocket(x: number, y: number, reach: number): Socket | null {
    let best: Socket | null = null;
    let bestDistance = reach * reach;
    for (const candidate of sockets) {
        const distance = (candidate.x - x) ** 2 + (candidate.y - y) ** 2;
        if (distance <= bestDistance) {
            best = candidate;
            bestDistance = distance;
        }
    }
    return best;
}

/** How far two sockets are apart, in pitches. */
export function distance(a: Socket, b: Socket): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

export type Direction = "left" | "right" | "up" | "down";

/**
 * The next socket in a direction, for the arrow keys: the nearest one that way, where a step
 * aside counts three times. null at the edge of the shield.
 */
export function neighbour(id: string, direction: Direction): Socket | null {
    const from = socket(id);
    if (!from) {
        return null;
    }
    const [dx, dy] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[direction];
    let best: Socket | null = null;
    let bestCost = Infinity;
    for (const candidate of sockets) {
        const along = (candidate.x - from.x) * dx + (candidate.y - from.y) * dy;
        const aside = Math.abs((candidate.x - from.x) * dy) + Math.abs((candidate.y - from.y) * dx);
        if (along <= 0 || aside > along) {
            continue;
        }
        const cost = along + 3 * aside;
        if (cost < bestCost) {
            best = candidate;
            bestCost = cost;
        }
    }
    return best;
}
