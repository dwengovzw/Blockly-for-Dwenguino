/**
 * The lesson toolbox (REFACTORING_PLAN.md A15.7): the toolbox of a project without what its
 * maker left out. It only takes away. Works on the toolbox as the page holds it (the XML of a
 * file in DwenguinoIDE/levels/); without Blockly, so it is tested by itself.
 */
import type { HiddenParts } from "../../../../../shared/types/fixed_parts.ts";

export interface ToolboxCategory {
    id: string;
    name: string;
    /** Blockly's hue of the category, for a mark in a list. */
    colour: string;
    /** The block types the category offers, each once, in its order; none for a category that is filled as it is opened. */
    blocks: string[];
}

const categoriesOf = (toolbox: Element): Element[] => Array.from(toolbox.children).filter((child) => child.tagName.toLowerCase() === "category");
const blocksOf = (category: Element): Element[] => Array.from(category.children).filter((child) => child.tagName.toLowerCase() === "block");

/** The categories of a toolbox with their blocks: what there is to choose from. */
export function toolboxCategories(toolbox: Element): ToolboxCategory[] {
    return categoriesOf(toolbox)
        .filter((category) => category.id)
        .map((category) => ({
            id: category.id,
            name: category.getAttribute("name") ?? category.id,
            colour: category.getAttribute("colour") ?? "",
            blocks: [...new Set(blocksOf(category).map((block) => block.getAttribute("type") ?? "").filter((type) => type))],
        }));
}

/**
 * A copy of the toolbox without the hidden categories and blocks. A category that has no block
 * left goes too, and so does a line between categories that no longer separates two of them.
 */
export function lessonToolbox(toolbox: Element, hidden: HiddenParts | null | undefined): Element {
    const copy = toolbox.cloneNode(true) as Element;
    // The page's toolbox has ids (for its texts); two elements with one id confuse the page.
    const withoutIds = (): Element => {
        copy.removeAttribute("id");
        return copy;
    };
    if (!hidden) {
        return withoutIds();
    }
    const blocks = new Set(hidden.blocks), categories = new Set(hidden.categories);
    for (const category of categoriesOf(copy)) {
        const own = blocksOf(category);
        own.filter((block) => blocks.has(block.getAttribute("type") ?? "")).forEach((block) => block.remove());
        const emptied = own.length > 0 && blocksOf(category).length === 0;
        if (categories.has(category.id) || emptied) {
            category.remove();
        }
    }
    let afterCategory = false;
    for (const child of Array.from(copy.children)) {
        if (child.tagName.toLowerCase() !== "sep") {
            afterCategory = true;
        } else if (!afterCategory) {
            child.remove();
        } else {
            afterCategory = false;
        }
    }
    const last = copy.lastElementChild;
    if (last && last.tagName.toLowerCase() === "sep") {
        last.remove();
    }
    return withoutIds();
}
