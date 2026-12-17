/**
 * Earlier versions of a project in an account (REFACTORING_PLAN.md A15.15): how often one is
 * kept, how many, and what is shown of one. Without the DOM or the database: tested as it is.
 */

/** While someone works, a version is kept at most this often. */
export const VERSION_INTERVAL_MS = 10 * 60 * 1000;

/** The most versions a project keeps; above it the in-between ones are thinned out. */
export const MAX_VERSIONS = 50;

/** How much there is in a version: enough to see growth in a list. */
export interface VersionSize {
    /** Blocks of a project in blocks; 0 for a project of code. */
    blocks: number;
    /** Lines with something on them, of a project of code; 0 for a project in blocks. */
    codeLines: number;
    /** Parts and wires on the breadboard. */
    parts: number;
    wires: number;
}

/** A version in the list. */
export interface VersionInfo {
    uuid: string;
    savedAt: string | Date;
    size: VersionSize;
    /** This version is what was handed in for an assignment. */
    handedIn: boolean;
}

/** The versions of a project, newest first, and the project as it is now. */
export interface VersionList {
    versions: VersionInfo[];
    /** Left out for the teacher of handed-in work, who sees no work in progress. */
    current?: { savedAt: string | Date; size: VersionSize };
}

/** What the editor knows of the version it shows. */
export interface VersionShown {
    uuid: string;
    savedAt: string | Date;
    /** The owner's own version: the owner can go back to it. */
    own: boolean;
    /** The uuid of the project, for its owner. */
    project?: string;
}

function count(value: unknown): number {
    return Array.isArray(value) ? value.length : 0;
}

/** The size of a project's content (the fields of a saved program). */
export function versionSize(content: Record<string, unknown> | null | undefined): VersionSize {
    const text = content?.view === "text";
    const xml = typeof content?.blocklyXml === "string" ? content.blocklyXml : "";
    const files = Array.isArray(content?.cppCode) ? (content.cppCode as { cppCode?: unknown }[]) : [];
    const documents = content?.scenarioDocuments as Record<string, { data?: { parts?: unknown; wires?: unknown } }> | undefined;
    const breadboard = documents?.breadboard?.data;
    return {
        blocks: text ? 0 : (xml.match(/<block[\s>]/g) ?? []).length,
        codeLines: text ? files.reduce((sum, file) => sum + (typeof file?.cppCode === "string" ? file.cppCode.split("\n").filter((line) => line.trim() !== "").length : 0), 0) : 0,
        parts: count(breadboard?.parts),
        wires: count(breadboard?.wires),
    };
}

/**
 * Which version goes when there are too many: the one that is closest in time to its
 * neighbours, so that the list stays spread over the whole time of the work. The first, the
 * last and what was handed in stay. The versions are given oldest first; the answer is an
 * index, or null when none can go.
 */
export function versionToThin(versions: { savedAt: string | Date; handedIn: boolean }[]): number | null {
    const time = (index: number) => new Date(versions[index].savedAt).getTime();
    let best: number | null = null;
    let smallest = Infinity;
    for (let index = 1; index < versions.length - 1; index++) {
        if (versions[index].handedIn) {
            continue;
        }
        const gap = time(index + 1) - time(index - 1);
        if (gap < smallest) {
            smallest = gap;
            best = index;
        }
    }
    return best;
}
