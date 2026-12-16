/** A sheet (SVG text) as a PNG, and a file for the user (REFACTORING_PLAN.md A15.1). */
import { pngScale, type Sheet } from "./sheet.ts";

/** The sheet as an address a picture element can show. */
export function svgDataUrl(svg: string): string {
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

/** The sheet as a PNG, two pixels for a CSS pixel (less for a very large sheet). */
export async function toPng(sheet: Sheet): Promise<Blob> {
    const image = new Image();
    image.src = svgDataUrl(sheet.svg);
    await image.decode();
    const scale = pngScale(sheet.width, sheet.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(sheet.width * scale));
    canvas.height = Math.max(1, Math.round(sheet.height * scale));
    const context = canvas.getContext("2d");
    if (!context) {
        throw new Error("No canvas");
    }
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No picture"))), "image/png"));
}
