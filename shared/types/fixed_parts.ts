// shared/types/fixed_parts.ts
//
// The parts of a project that are fixed (REFACTORING_PLAN.md A15.6), and what it does not offer (A15.7). A teacher chooses them for
// the copies of a share link (the project's `starter`); the copy carries them as `fixed`, and the
// IDE then shows that part without letting it change. It is a help in a lesson, not a lock:
// whoever takes the project apart outside the IDE gets around it.

/**
 * - blocks: the blocks that are there cannot be moved, changed or removed; blocks can be added.
 * - code: the code view cannot be typed in, and its files stay as they are.
 * - circuit: the breadboard is shown and works, but nothing is placed, moved or removed.
 * - board: the project stays with its board.
 * - scenario: the simulator stays with its scenario.
 */
export const FIXED_PARTS = ["blocks", "code", "circuit", "board", "scenario"] as const;
export type FixedPart = (typeof FIXED_PARTS)[number];

/**
 * What a copy does not offer (the lesson toolbox, A15.7): it only takes away. What is in the
 * project already stays and works.
 * - categories: toolbox categories by their id (catLogic, …), for those that are filled as they
 *   are opened (functions, variables) and for a whole category.
 * - blocks: block types; a block is left out of every toolbox it is in.
 * - breadboard: part types of the breadboard's tray.
 */
export interface HiddenParts {
    categories: string[];
    blocks: string[];
    breadboard: string[];
}
const HIDDEN_KEYS = ["categories", "blocks", "breadboard"] as const;
/** A category id, a block type or a part type. */
const HIDDEN_NAME = /^[A-Za-z0-9_.-]{1,80}$/;
const MAX_HIDDEN = 400;

export interface FixedParts {
    parts: FixedPart[];
    /** Whether who works in the copy may make everything editable again. */
    unlockable: boolean;
    /** Left out when the copy offers everything. */
    hidden?: HiddenParts;
}

/** What `value` holds as hidden parts; null when it hides nothing. */
export function validHiddenParts(value: unknown): HiddenParts | null {
    if (typeof value !== "object" || value === null) {
        return null;
    }
    const names = (key: string): string[] => {
        const given = (value as Record<string, unknown>)[key];
        return Array.isArray(given) ? [...new Set(given.filter((name): name is string => typeof name === "string" && HIDDEN_NAME.test(name)))].slice(0, MAX_HIDDEN) : [];
    };
    const hidden = { categories: names("categories"), blocks: names("blocks"), breadboard: names("breadboard") };
    return hidden.categories.length + hidden.blocks.length + hidden.breadboard.length > 0 ? hidden : null;
}

/** What `value` holds as fixed parts, in the order of FIXED_PARTS; null when it fixes and hides nothing. */
export function validFixedParts(value: unknown): FixedParts | null {
    if (typeof value !== "object" || value === null) {
        return null;
    }
    const given = (value as { parts?: unknown }).parts;
    const parts = Array.isArray(given) ? FIXED_PARTS.filter((part) => given.includes(part)) : [];
    const hidden = validHiddenParts((value as { hidden?: unknown }).hidden);
    if (parts.length === 0 && !hidden) {
        return null;
    }
    return { parts, unlockable: (value as { unlockable?: unknown }).unlockable === true, ...(hidden ? { hidden } : {}) };
}

/** True when `value` is null or fixed parts and nothing else: what a request may hold. */
export function isFixedParts(value: unknown): boolean {
    if (value === null) {
        return true;
    }
    if (typeof value !== "object" || Array.isArray(value)) {
        return false;
    }
    const { parts, unlockable, hidden, ...rest } = value as Record<string, unknown>;
    const hiddenFits = hidden === undefined || (typeof hidden === "object" && hidden !== null && !Array.isArray(hidden)
        && Object.entries(hidden).every(([key, names]) => (HIDDEN_KEYS as readonly string[]).includes(key) && Array.isArray(names) && names.length <= MAX_HIDDEN
            && names.every((name) => typeof name === "string" && HIDDEN_NAME.test(name))));
    return Object.keys(rest).length === 0 && Array.isArray(parts) && parts.length <= FIXED_PARTS.length
        && parts.every((part) => (FIXED_PARTS as readonly unknown[]).includes(part)) && (unlockable === undefined || typeof unlockable === "boolean") && hiddenFits;
}

/** Both together: a copy of a copy keeps what was fixed and hidden, and can be unlocked only when both can. */
export function joinFixedParts(first: FixedParts | null, second: FixedParts | null): FixedParts | null {
    if (!first || !second) {
        return first ?? second;
    }
    const hidden = validHiddenParts(Object.fromEntries(HIDDEN_KEYS.map((key) => [key, [...(first.hidden?.[key] ?? []), ...(second.hidden?.[key] ?? [])]])));
    return {
        parts: FIXED_PARTS.filter((part) => first.parts.includes(part) || second.parts.includes(part)),
        unlockable: first.unlockable && second.unlockable,
        ...(hidden ? { hidden } : {}),
    };
}

const BLOCK_TAG = /<(block|shadow)\b([^>]*?)(\/?)>/g;
const LOCK_ATTRIBUTE = /\s(?:deletable|movable|editable)="[^"]*"/g;

/**
 * The blocks of a workspace (Blockly's XML) as fixed blocks: each keeps its place and its values.
 * Blockly reads these attributes itself, and blocks that are added later do not have them.
 */
export function fixBlocks(xml: string): string {
    return xml.replace(BLOCK_TAG, (_tag, name: string, attributes: string, closed: string) =>
        `<${name}${attributes.replace(LOCK_ATTRIBUTE, "")} deletable="false" movable="false" editable="false"${closed}>`);
}

/** The opposite of fixBlocks: every block can be moved, changed and removed again. */
export function freeBlocks(xml: string): string {
    return xml.replace(BLOCK_TAG, (_tag, name: string, attributes: string, closed: string) => `<${name}${attributes.replace(LOCK_ATTRIBUTE, "")}${closed}>`);
}
