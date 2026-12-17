/**
 * A zip file of a few files, made in the browser (REFACTORING_PLAN.md A15.14). The files are
 * stored as they are, not compressed: pictures are compressed already and project files are
 * small. Names are UTF-8. Without the DOM, so that it is tested without a browser.
 */
export interface ZipEntry {
    /** The file's name in the zip; "/" makes folders. */
    name: string;
    data: Uint8Array;
}

const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) {
            c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        }
        table[n] = c >>> 0;
    }
    return table;
})();

export function crc32(data: Uint8Array): number {
    let crc = 0xffffffff;
    for (let i = 0; i < data.length; i++) {
        crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
}

/** The date and time as a zip file keeps them: local time, in steps of two seconds. */
function dosTime(date: Date): { time: number; day: number } {
    return {
        time: (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1),
        day: ((Math.max(1980, date.getFullYear()) - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
    };
}

const UTF8_NAMES = 0x0800;
const VERSION = 20;

/** The zip file with these files, in this order. */
export function zip(entries: ZipEntry[], date: Date = new Date()): Uint8Array {
    const encoder = new TextEncoder();
    const { time, day } = dosTime(date);
    const files = entries.map((entry) => ({ name: encoder.encode(entry.name), data: entry.data, crc: crc32(entry.data) }));
    const size = files.reduce((sum, file) => sum + 30 + 46 + 2 * file.name.length + file.data.length, 22);
    const bytes = new Uint8Array(size);
    const view = new DataView(bytes.buffer);
    const offsets: number[] = [];
    let at = 0;
    // What a file's two headers share: from the version needed up to the lengths of name and extra.
    const common = (file: (typeof files)[number]) => {
        view.setUint16(at, VERSION, true);
        view.setUint16(at + 2, UTF8_NAMES, true);
        view.setUint16(at + 4, 0, true); // stored
        view.setUint16(at + 6, time, true);
        view.setUint16(at + 8, day, true);
        view.setUint32(at + 10, file.crc, true);
        view.setUint32(at + 14, file.data.length, true);
        view.setUint32(at + 18, file.data.length, true);
        view.setUint16(at + 22, file.name.length, true);
        view.setUint16(at + 24, 0, true);
        at += 26;
    };
    for (const file of files) {
        offsets.push(at);
        view.setUint32(at, 0x04034b50, true);
        at += 4;
        common(file);
        bytes.set(file.name, at);
        at += file.name.length;
        bytes.set(file.data, at);
        at += file.data.length;
    }
    const directory = at;
    files.forEach((file, index) => {
        view.setUint32(at, 0x02014b50, true);
        view.setUint16(at + 4, VERSION, true);
        at += 6;
        common(file);
        // comment length (2), disk (2), internal (2) and external attributes (4): all 0
        view.setUint32(at + 10, offsets[index], true);
        at += 14;
        bytes.set(file.name, at);
        at += file.name.length;
    });
    view.setUint32(at, 0x06054b50, true);
    view.setUint16(at + 8, files.length, true);
    view.setUint16(at + 10, files.length, true);
    view.setUint32(at + 12, at - directory, true);
    view.setUint32(at + 16, directory, true);
    return bytes;
}
