/**
 * A picture of the project (REFACTORING_PLAN.md A15.1), as SVG text: the blocks, what the
 * simulator shows, or both on one sheet. This file lays the pictures out and names the file;
 * it does not touch the page, so it is tested without a browser. The pictures themselves are
 * made in svg_copy.ts (blocks, breadboard) and pane_picture.ts (the other scenarios).
 */

/** One drawing: SVG content in its own coordinates, from (0, 0) to (width, height). */
export interface Picture {
    width: number;
    height: number;
    /** What goes inside the <svg> element. */
    body: string;
    /** The size it gets on the sheet, in CSS pixels; without it, its own width and height. */
    shown?: { width: number; height: number };
}

/** A finished sheet: a whole SVG document with its size in CSS pixels. */
export interface Sheet {
    svg: string;
    width: number;
    height: number;
}

/** White around the pictures and between them, in CSS pixels. */
export const MARGIN = 16;
export const GAP = 24;

const round = (value: number): number => Math.round(value * 100) / 100;

const sizeOf = (picture: Picture): { width: number; height: number } => picture.shown ?? { width: picture.width, height: picture.height };

/**
 * True when two pictures go next to each other: when that sheet is less stretched than the one
 * with the second picture under the first. A long program gets the simulator next to it, a wide
 * one under it.
 */
export function sideBySide(first: Picture, second: Picture): boolean {
    const a = sizeOf(first);
    const b = sizeOf(second);
    const stretch = (width: number, height: number): number => Math.max(width / height, height / width);
    return stretch(a.width + GAP + b.width, Math.max(a.height, b.height)) <= stretch(Math.max(a.width, b.width), a.height + GAP + b.height);
}

/** Two pictures as one: next to each other or under each other, whichever is less stretched. */
export function join(first: Picture, second: Picture): Picture {
    const a = sizeOf(first);
    const b = sizeOf(second);
    const row = sideBySide(first, second);
    const at = row ? { x: a.width + GAP, y: 0 } : { x: 0, y: a.height + GAP };
    const nested = (picture: Picture, x: number, y: number, size: { width: number; height: number }): string =>
        `<svg x="${round(x)}" y="${round(y)}" width="${round(size.width)}" height="${round(size.height)}" viewBox="0 0 ${round(picture.width)} ${round(picture.height)}">${picture.body}</svg>`;
    return {
        width: Math.max(a.width, at.x + b.width),
        height: Math.max(a.height, at.y + b.height),
        body: nested(first, 0, 0, a) + nested(second, at.x, at.y, b),
    };
}

/**
 * The pictures on one white sheet, in their order: each next to or under what comes after it,
 * whichever is less stretched. What belongs together stands last: the blocks, then the circuit
 * with its parts list.
 */
export function sheet(pictures: Picture[]): Sheet {
    const all = pictures.reduceRight<Picture | null>((rest, picture) => (rest ? join(picture, rest) : picture), null);
    const size = all ? sizeOf(all) : { width: 0, height: 0 };
    const width = Math.ceil(size.width + 2 * MARGIN);
    const height = Math.ceil(size.height + 2 * MARGIN);
    const placed = all ? `<svg x="${MARGIN}" y="${MARGIN}" width="${round(size.width)}" height="${round(size.height)}" viewBox="0 0 ${round(all.width)} ${round(all.height)}">${all.body}</svg>` : "";
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`
        + `<rect width="${width}" height="${height}" fill="#ffffff"/>${placed}</svg>`;
    return { svg, width, height };
}

/** A list with a number before every line ("2 × Resistor 220 Ω") under a title, as a picture. */
export interface CountedList {
    title: string;
    lines: { count: number; name: string }[];
}

const LIST = { font: 15, line: 24, title: 18, numbers: 40, edge: 12 };

/**
 * The list as a picture. The width is an estimate (the text is drawn in the reader's own font):
 * wide enough for the longest line in a wide font.
 */
export function listPicture(list: CountedList): Picture {
    const longest = Math.max(list.title.length * 1.15, ...list.lines.map((line) => line.name.length));
    const width = Math.ceil(2 * LIST.edge + LIST.numbers + longest * LIST.font * 0.62);
    const height = 2 * LIST.edge + LIST.title + 8 + list.lines.length * LIST.line;
    const font = 'font-family="system-ui, -apple-system, \'Segoe UI\', Roboto, Arial, sans-serif"';
    const rows = list.lines.map((line, index) => {
        const y = LIST.edge + LIST.title + 8 + (index + 0.72) * LIST.line;
        return `<text x="${LIST.edge + LIST.numbers - 10}" y="${round(y)}" text-anchor="end" font-size="${LIST.font}" fill="#56614b" ${font}>${line.count} ×</text>`
            + `<text x="${LIST.edge + LIST.numbers}" y="${round(y)}" font-size="${LIST.font}" fill="#1e2b11" ${font}>${escapeXml(line.name)}</text>`;
    });
    const body = `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="8" fill="#ffffff" stroke="#b6beae"/>`
        + `<text x="${LIST.edge}" y="${LIST.edge + LIST.title * 0.8}" font-size="${LIST.title}" font-weight="600" fill="#1e2b11" ${font}>${escapeXml(list.title)}</text>`
        + rows.join("");
    return { width, height, body };
}

/** The largest side of a PNG, in pixels: browsers refuse a much larger canvas. */
export const MAX_PNG_SIDE = 6000;

/** How many pixels a CSS pixel of the sheet gets in the PNG: two for a sharp print, less for a very large sheet. */
export function pngScale(width: number, height: number): number {
    return Math.min(2, MAX_PNG_SIDE / Math.max(width, height, 1));
}

/** A file name for the picture: the project's name without what a file name cannot have. */
export function pictureFileName(projectName: string, extension: "png" | "svg"): string {
    const safe = (projectName || "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().replace(/^\.+/, "").slice(0, 80).trim();
    return `${safe || "project"}.${extension}`;
}

/** Text as SVG or XML content. */
export function escapeXml(text: string): string {
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
