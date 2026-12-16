/**
 * Presentation mode (REFACTORING_PLAN.md A15.4): everything larger, for showing the IDE on a
 * projector. Nothing is hidden or moved: the teacher shows the screen the pupils have.
 *
 * The mode is a class on the page (the style sheets make the texts larger), a larger scale of
 * the blocks and a larger text in the code editor. It is kept for the tab: it stays on when
 * another project is opened or the language is changed, and is off in a new tab.
 *
 * This file holds the state and tells the parts; it does not know them.
 */

/** How much larger everything is. */
export const PRESENTATION_FACTOR = 1.4;

/** The class of <html> while the mode is on (DwenguinoIDE/css/dwengo-theme.css). */
export const PRESENTING_CLASS = "dwengo-presenting";

const KEY = "dwengo.presenting";

export interface PresentationParts {
    /** The element that gets the class: <html>. */
    root: { classList: { toggle(name: string, on: boolean): void } };
    /** Where the mode is kept for the tab: sessionStorage. Without it the mode is for this page only. */
    storage?: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
    /** Makes the blocks this much larger (1.4) or smaller (1 / 1.4) than they are. */
    scaleBlocks(factor: number): void;
    /** Shows the code this much larger than the size the user chose; 1 for that size itself. */
    magnifyCode(factor: number): void;
    /** The mode changed: the menu's tick and the note in the header follow. */
    changed(on: boolean): void;
}

export class PresentationMode {
    private state = false;

    private readonly parts: PresentationParts;

    constructor(parts: PresentationParts) {
        this.parts = parts;
    }

    get on(): boolean {
        return this.state;
    }

    /** At the start of a page: the mode the tab was in. */
    restore(): void {
        let kept = false;
        try {
            kept = this.parts.storage?.getItem(KEY) === "on";
        } catch {
            // Storage that cannot be read: the mode starts off.
        }
        if (kept) {
            this.set(true);
        } else {
            this.parts.changed(false);
        }
    }

    toggle(): void {
        this.set(!this.state);
    }

    set(on: boolean): void {
        if (on === this.state) {
            return;
        }
        this.state = on;
        this.parts.root.classList.toggle(PRESENTING_CLASS, on);
        this.parts.scaleBlocks(on ? PRESENTATION_FACTOR : 1 / PRESENTATION_FACTOR);
        this.parts.magnifyCode(on ? PRESENTATION_FACTOR : 1);
        try {
            if (on) {
                this.parts.storage?.setItem(KEY, "on");
            } else {
                this.parts.storage?.removeItem(KEY);
            }
        } catch {
            // Without storage the mode is for this page only.
        }
        this.parts.changed(on);
    }
}
