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

/**
 * The pictures on one white sheet, in their order. Two pictures stand next to each other or under
 * each other, whichever sheet is less stretched; more than two under each other.
 */
export function sheet(pictures: Picture[]): Sheet {
    const row = pictures.length === 2 && sideBySide(pictures[0], pictures[1]);
    let x = MARGIN;
    let y = MARGIN;
    let width = 0;
    let height = 0;
    const placed = pictures.map((picture) => {
        const size = sizeOf(picture);
        const at = { x, y };
        if (row) {
            x += size.width + GAP;
        } else {
            y += size.height + GAP;
        }
        width = Math.max(width, at.x + size.width);
        height = Math.max(height, at.y + size.height);
        return `<svg x="${round(at.x)}" y="${round(at.y)}" width="${round(size.width)}" height="${round(size.height)}" viewBox="0 0 ${round(picture.width)} ${round(picture.height)}">${picture.body}</svg>`;
    });
    width = Math.ceil(Math.max(width, MARGIN) + MARGIN);
    height = Math.ceil(Math.max(height, MARGIN) + MARGIN);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`
        + `<rect width="${width}" height="${height}" fill="#ffffff"/>${placed.join("")}</svg>`;
    return { svg, width, height };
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
