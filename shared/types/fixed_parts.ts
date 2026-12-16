// shared/types/fixed_parts.ts
//
// The parts of a project that are fixed (REFACTORING_PLAN.md A15.6). A teacher chooses them for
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

export interface FixedParts {
    parts: FixedPart[];
    /** Whether who works in the copy may make everything editable again. */
    unlockable: boolean;
}

/** What `value` holds as fixed parts, in the order of FIXED_PARTS; null when it fixes nothing. */
export function validFixedParts(value: unknown): FixedParts | null {
    if (typeof value !== "object" || value === null || !Array.isArray((value as { parts?: unknown }).parts)) {
        return null;
    }
    const given = (value as { parts: unknown[] }).parts;
    const parts = FIXED_PARTS.filter((part) => given.includes(part));
    return parts.length > 0 ? { parts, unlockable: (value as { unlockable?: unknown }).unlockable === true } : null;
}

/** True when `value` is null or fixed parts and nothing else: what a request may hold. */
export function isFixedParts(value: unknown): boolean {
    if (value === null) {
        return true;
    }
    if (typeof value !== "object" || Array.isArray(value)) {
        return false;
    }
    const { parts, unlockable, ...rest } = value as Record<string, unknown>;
    return Object.keys(rest).length === 0 && Array.isArray(parts) && parts.length <= FIXED_PARTS.length
        && parts.every((part) => (FIXED_PARTS as readonly unknown[]).includes(part)) && (unlockable === undefined || typeof unlockable === "boolean");
}

/** Both together: a copy of a copy keeps what was fixed, and can be unlocked only when both can. */
export function joinFixedParts(first: FixedParts | null, second: FixedParts | null): FixedParts | null {
    if (!first || !second) {
        return first ?? second;
    }
    return { parts: FIXED_PARTS.filter((part) => first.parts.includes(part) || second.parts.includes(part)), unlockable: first.unlockable && second.unlockable };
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
