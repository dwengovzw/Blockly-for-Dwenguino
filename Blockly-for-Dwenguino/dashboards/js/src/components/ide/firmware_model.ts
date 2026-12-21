/**
 * The firmware the editor offers for a board (REFACTORING_PLAN.md A18.3): what firmware.json in
 * the board's firmware folder says, checked before the page makes a link of it. Without the DOM;
 * tested in tests/unit/.../components/ide/firmware_model.test.js.
 */

export interface Firmware {
    /** The firmware's own version, e.g. "0.2.0". */
    version: string;
    /** The name of the .uf2 in the firmware folder. */
    file: string;
    /** The MicroPython version it is built from, e.g. "v1.29.0"; "" when the file does not say. */
    micropython: string;
}

const VERSION = /^\d+\.\d+\.\d+$/;
const FILE = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,80}\.uf2$/;

/** What firmware.json holds, or null when it is not a firmware description (so no link is made of it). */
export function readFirmware(json: unknown): Firmware | null {
    if (!json || typeof json !== "object") {
        return null;
    }
    const { version, file, micropython } = json as Record<string, unknown>;
    if (typeof version !== "string" || !VERSION.test(version) || typeof file !== "string" || !FILE.test(file)) {
        return null;
    }
    return { version, file, micropython: typeof micropython === "string" && /^v?[\d.]{1,20}$/.test(micropython) ? micropython : "" };
}

/** The address of a file in a firmware folder; the folder is the board's `firmware` (shared/types/boards.ts). */
export function firmwareUrl(basepath: string, folder: string, file: string): string {
    return `${basepath.replace(/\/+$/, "")}/DwenguinoIDE/${folder.replace(/^\/+|\/+$/g, "")}/${file}`;
}

/**
 * -1, 0 or 1: version a is older than, the same as or newer than b. For "the board's firmware is
 * older than the editor's" (A18.4). A text that is no version counts as the oldest.
 */
export function compareVersions(a: string, b: string): number {
    const parts = (text: string) => (VERSION.test(text) ? text.split(".").map(Number) : [-1, -1, -1]);
    const [x, y] = [parts(a), parts(b)];
    for (let i = 0; i < 3; i++) {
        if (x[i] !== y[i]) {
            return x[i] < y[i] ? -1 : 1;
        }
    }
    return 0;
}

/** True when this browser can send a program to a board over USB (Web Serial: Chrome and Edge). */
export function canUseSerial(nav: unknown = typeof navigator !== "undefined" ? navigator : undefined): boolean {
    return !!nav && typeof nav === "object" && "serial" in (nav as object);
}
