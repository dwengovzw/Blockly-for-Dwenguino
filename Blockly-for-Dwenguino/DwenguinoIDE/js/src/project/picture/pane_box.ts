/** Where a pane shows something (REFACTORING_PLAN.md A15.1): without the page, so it is tested without a browser. */

export type Rgb = [number, number, number];

/**
 * The part of the image that is not only background: { x, y, width, height } in pixels, or null
 * for an image that shows nothing. `data` is RGBA, row by row.
 */
export function contentBox(data: Uint8ClampedArray, width: number, height: number, background: Rgb, tolerance = 6): { x: number; y: number; width: number; height: number } | null {
    const empty = (x: number, y: number): boolean => {
        const i = (y * width + x) * 4;
        return data[i + 3] < 8 || (Math.abs(data[i] - background[0]) <= tolerance && Math.abs(data[i + 1] - background[1]) <= tolerance && Math.abs(data[i + 2] - background[2]) <= tolerance);
    };
    let left = width, right = -1, top = height, bottom = -1;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (!empty(x, y)) {
                if (x < left) left = x;
                if (x > right) right = x;
                if (y < top) top = y;
                if (y > bottom) bottom = y;
            }
        }
    }
    return right < left ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}
