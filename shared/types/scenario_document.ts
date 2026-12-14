/**
 * What a user builds in a simulation scenario (REFACTORING_PLAN.md A12.4): one document per
 * scenario, saved with the project. A document is plain JSON with the version of the scenario's
 * format; the scenario reads and writes the data, and converts an older version when it opens one.
 *
 * A document comes from a file, a browser or a request, so it is checked here before it is kept:
 * that it is plain JSON, under plain names, within the limits. What the data means is checked by
 * the scenario. The small things a user sets in a scenario (a colour, a pin) are its settings:
 * see ScenarioSettings in saved_state.types.ts.
 */

export type JsonValue = string | number | boolean | null | JsonValue[] | { [name: string]: JsonValue };

export interface ScenarioDocument {
    /** The version of the scenario's format the data is in: a whole number from 1. */
    version: number;
    data: JsonValue;
}

/** The documents of a project, per scenario name. */
export type ScenarioDocuments = Record<string, ScenarioDocument>;

export const SCENARIO_DOCUMENT_LIMITS = {
    /** The number of scenarios with a document in one project. */
    scenarios: 20,
    /** The length of one document's data as JSON text. */
    characters: 100000,
    /** How deep lists and objects can be inside each other. */
    depth: 12,
    version: 100000,
} as const;

/** A scenario name, and a name inside a document: a letter, then letters, digits and "_". */
const NAME = /^[A-Za-z][A-Za-z0-9_]{0,49}$/;
/** Names that mean something to JavaScript itself are not names of data. */
const REFUSED_NAMES = ["constructor", "prototype"];

function isName(name: string): boolean {
    return NAME.test(name) && !REFUSED_NAMES.includes(name);
}

function isPlainJson(value: unknown, depth: number): boolean {
    if (value === null || typeof value === "string" || typeof value === "boolean") {
        return true;
    }
    if (typeof value === "number") {
        return Number.isFinite(value);
    }
    if (typeof value !== "object" || depth >= SCENARIO_DOCUMENT_LIMITS.depth) {
        return false;
    }
    if (Array.isArray(value)) {
        return value.every((item) => isPlainJson(item, depth + 1));
    }
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
        return false;
    }
    return Object.entries(value as object).every(([name, item]) => isName(name) && isPlainJson(item, depth + 1));
}

/** True for a document that can be saved: a version and plain JSON data within the limits. */
export function isScenarioDocument(value: unknown): value is ScenarioDocument {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        return false;
    }
    const names = Object.keys(value);
    const { version, data } = value as { version?: unknown; data?: unknown };
    return names.length === 2 && names.includes("version") && names.includes("data")
        && typeof version === "number" && Number.isInteger(version)
        && version >= 1 && version <= SCENARIO_DOCUMENT_LIMITS.version
        && isPlainJson(data, 0)
        && JSON.stringify(data).length <= SCENARIO_DOCUMENT_LIMITS.characters;
}

/** True for the documents of a project: every one can be saved, under a scenario's name. */
export function isScenarioDocuments(value: unknown): value is ScenarioDocuments {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        return false;
    }
    const entries = Object.entries(value);
    return entries.length <= SCENARIO_DOCUMENT_LIMITS.scenarios
        && entries.every(([name, document]) => isName(name) && isScenarioDocument(document));
}

/** The documents of a file or a draft: the ones that can be saved, the rest is left out. */
export function validScenarioDocuments(value: unknown): ScenarioDocuments {
    const result: ScenarioDocuments = {};
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        return result;
    }
    for (const [name, document] of Object.entries(value).slice(0, SCENARIO_DOCUMENT_LIMITS.scenarios)) {
        if (isName(name) && isScenarioDocument(document)) {
            result[name] = { version: document.version, data: document.data };
        }
    }
    return result;
}
