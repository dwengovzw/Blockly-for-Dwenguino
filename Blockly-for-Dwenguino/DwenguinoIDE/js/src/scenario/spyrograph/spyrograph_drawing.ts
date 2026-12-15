/**
 * What the spirograph has drawn (REFACTORING_PLAN.md A12.6): the dots its pen made, in the
 * machine's own millimetres. The canvas is only a picture of them, so the drawing can be drawn
 * again when the field gets another size.
 */
export interface Dot {
    x: number;
    y: number;
    color: string;
}

export class SpyrographDrawing {
    /** The most dots that are kept: about 80 minutes of drawing. The oldest go first. */
    static readonly LIMIT = 300000;
    /** Two dots nearer than this, in mm, are one dot. */
    static readonly FINEST = 0.05;

    private dots: Dot[] = [];

    get length(): number {
        return this.dots.length;
    }

    /**
     * The pen is at this place with this colour. A pen that stands still makes no new dot.
     * @returns true when a dot was added
     */
    add(x: number, y: number, color: string): boolean {
        if (!Number.isFinite(x) || !Number.isFinite(y)) {
            return false; // the arms cannot reach this position
        }
        const last = this.dots[this.dots.length - 1];
        if (last && last.color === color && Math.hypot(last.x - x, last.y - y) < SpyrographDrawing.FINEST) {
            return false;
        }
        this.dots.push({ x, y, color });
        return true;
    }

    /**
     * Makes room when the limit is passed.
     * @returns true when dots were dropped: what is on the canvas is then more than the drawing
     */
    trim(): boolean {
        if (this.dots.length <= SpyrographDrawing.LIMIT) {
            return false;
        }
        this.dots.splice(0, Math.ceil(SpyrographDrawing.LIMIT / 10));
        return true;
    }

    clear(): void {
        this.dots = [];
    }

    /** The dots from this number on, in the order they were drawn. */
    from(start: number): Dot[] {
        return this.dots.slice(start);
    }
}
