/**
 * The blocks of the project as a picture (REFACTORING_PLAN.md A15.1): all of them, at their own
 * size, whatever part of the workspace is on screen and however far it is zoomed.
 */
import type { Picture } from "./sheet.ts";
import { inlineImages, standaloneCopy, svgText } from "./svg_copy.ts";

/** What this file uses of a Blockly workspace. */
export interface BlocksWorkspace {
    getAllBlocks(ordered: boolean): unknown[];
    getBlocksBoundingBox(): { top: number; bottom: number; left: number; right: number };
    getCanvas(): SVGGElement;
    getParentSvg(): SVGSVGElement;
}

/** What it uses of Blockly itself: the block the user selected, which is drawn with a glow. */
export interface BlocksSelection {
    getSelected(): { unselect(): void; select(): void } | null;
}

/** Room around the blocks for their edges, in workspace units. */
const EDGE = 4;

/** Marks of editing, which are not in the picture. */
const EDITING = ["blocklyInsertionMarker", "blocklyCursor", "blocklyMarker", "blocklyConnectionIndicator", "blocklyHighlightedConnectionPath", "blocklyFocusRing"];

/** The picture of all blocks; null for a workspace without blocks. */
export async function blocksPicture(workspace: BlocksWorkspace, selection?: BlocksSelection): Promise<Picture | null> {
    if (workspace.getAllBlocks(false).length === 0) {
        return null;
    }
    const selected = selection?.getSelected() ?? null;
    let blocks: Element | null;
    try {
        selected?.unselect();
        blocks = standaloneCopy(workspace.getCanvas(), { skip: (element) => EDITING.some((name) => element.classList.contains(name)) });
    } finally {
        selected?.select();
    }
    if (!blocks) {
        return null;
    }
    const box = workspace.getBlocksBoundingBox();
    blocks.setAttribute("transform", `translate(${EDGE - box.left} ${EDGE - box.top})`);
    await inlineImages(blocks);
    // The filters and patterns the blocks refer to (a disabled block's hatching).
    const defs = workspace.getParentSvg().querySelector("defs");
    return {
        width: box.right - box.left + 2 * EDGE,
        height: box.bottom - box.top + 2 * EDGE,
        body: (defs ? svgText(defs.cloneNode(true) as Element) : "") + svgText(blocks),
    };
}
