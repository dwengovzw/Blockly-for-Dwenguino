/**
 * The project as one file (REFACTORING_PLAN.md A11.5): everything a save holds, with the project's
 * name. The file is JSON, so it can be read and compared; its name ends in ".dwengo".
 *
 * A file comes from anywhere: parseProjectFile keeps only what a project can hold and gives null
 * for anything else. Files with only blocks (.xml) or code are not handled here.
 */
import type { ProjectContent } from "./project_saver";
import type { ScenarioSettings, ScenarioSettingValue } from "../../../../../shared/types/saved_state.types";
import { validScenarioDocuments } from "../../../../../shared/types/scenario_document";
import { validFixedParts } from "../../../../../shared/types/fixed_parts";
import { validChecks } from "../../../../../shared/types/project_checks";
import { ENVIRONMENT_VIEW, SCENARIO } from "../../../../../shared/types/saved_state.types";
import { DEFAULT_BOARD, isBoardKey } from "../../../../../shared/types/boards";
import { safeFileName } from "../../../../../shared/constants/file_names";

export const PROJECT_FILE_FORMAT = "dwengo-project";
export const PROJECT_FILE_VERSION = 1;
export const PROJECT_FILE_EXTENSION = ".dwengo";

/** The limits of a saved program (backend/validation/schemas.ts): a file within them can be saved. */
const MAX_NAME_LENGTH = 200;
const MAX_CODE_FILES = 100;
const MAX_SETTING_TEXT = 200;
const MAX_SETTING_LIST = 50;
const SETTING_NAME = /^[A-Za-z][A-Za-z0-9_]{0,49}$/;

export interface ProjectFile {
    /** "" when the project has none. */
    name: string;
    content: ProjectContent;
}

/** The text of the project's file. */
export function toProjectFile(content: ProjectContent, name: string): string {
    return JSON.stringify({ format: PROJECT_FILE_FORMAT, version: PROJECT_FILE_VERSION, name, ...content }, null, 2);
}

/** A file name for the project: its name without the characters a file name cannot have. */
export function projectFileName(name: string): string {
    const safe = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().replace(/^\.+/, "").slice(0, 80).trim();
    return (safe || "project") + PROJECT_FILE_EXTENSION;
}

/** The file's name without its extension, as a name for the project; "" for a name that says nothing. */
export function nameFromFile(filename: string): string {
    const name = (filename || "").replace(/\.[^.]*$/, "").trim().slice(0, MAX_NAME_LENGTH);
    return name === "blocks" || name === "project" ? "" : name;
}

/** True when the text is XML with this root element. */
export function isXmlWithRoot(text: string, root: string): boolean {
    try {
        const dom = new DOMParser().parseFromString(text, "text/xml");
        return dom.getElementsByTagName("parsererror").length === 0 && dom.documentElement?.nodeName.toLowerCase() === root;
    } catch {
        return false;
    }
}

function settingValue(value: unknown): ScenarioSettingValue | undefined {
    const plain = (item: unknown): item is string | number | boolean =>
        typeof item === "boolean" || (typeof item === "number" && Number.isFinite(item)) || (typeof item === "string" && item.length <= MAX_SETTING_TEXT);
    if (plain(value)) return value;
    if (Array.isArray(value) && value.length <= MAX_SETTING_LIST && value.every(plain)) return [...value];
    return undefined;
}

/** The scenario settings of a file: plain values under plain names, the rest is dropped. */
function scenarioSettings(value: unknown): ScenarioSettings {
    const result: ScenarioSettings = {};
    if (!value || typeof value !== "object" || Array.isArray(value)) return result;
    for (const [scenario, settings] of Object.entries(value).slice(0, 20)) {
        if (!SETTING_NAME.test(scenario) || !settings || typeof settings !== "object" || Array.isArray(settings)) continue;
        const kept: Record<string, ScenarioSettingValue> = {};
        for (const [name, setting] of Object.entries(settings as object).slice(0, 50)) {
            const plain = settingValue(setting);
            if (SETTING_NAME.test(name) && plain !== undefined) kept[name] = plain;
        }
        result[scenario] = kept;
    }
    return result;
}

/**
 * Reads a project file. Returns null when the text is not a project file, or when its blocks
 * cannot be read. Parts the editor does not know are left out; a missing part gets its default.
 */
export function parseProjectFile(text: string): ProjectFile | null {
    let file: Record<string, unknown>;
    try {
        file = JSON.parse(text);
    } catch {
        return null;
    }
    if (!file || typeof file !== "object" || file.format !== PROJECT_FILE_FORMAT) return null;
    const blocklyXml = typeof file.blocklyXml === "string" ? file.blocklyXml : "";
    // Blocks that cannot be read would stop the page that opens the project.
    if (blocklyXml !== "" && !isXmlWithRoot(blocklyXml, "xml")) return null;
    const socialRobotXml = typeof file.socialRobotXml === "string" && isXmlWithRoot(file.socialRobotXml, "xml") ? file.socialRobotXml : "";
    const cppCode = (Array.isArray(file.cppCode) ? file.cppCode : [])
        .filter((tab): tab is { filename?: unknown; cppCode: string } => !!tab && typeof tab === "object" && typeof (tab as { cppCode?: unknown }).cppCode === "string")
        .slice(0, MAX_CODE_FILES)
        .map((tab) => ({ filename: safeFileName(tab.filename), cppCode: tab.cppCode }));
    return {
        name: typeof file.name === "string" ? file.name.trim().slice(0, MAX_NAME_LENGTH) : "",
        content: {
            blocklyXml,
            view: file.view === ENVIRONMENT_VIEW.text ? ENVIRONMENT_VIEW.text : ENVIRONMENT_VIEW.blocks,
            scenario: typeof file.scenario === "string" && SETTING_NAME.test(file.scenario) ? file.scenario : SCENARIO.board,
            board: isBoardKey(file.board) ? file.board : DEFAULT_BOARD,
            socialRobotXml,
            scenarioSettings: scenarioSettings(file.scenarioSettings),
            // What can be saved; a scenario checks what its own document means when it opens it.
            scenarioDocuments: validScenarioDocuments(file.scenarioDocuments),
            // A file of a starter project's copy stays fixed (A15.6).
            fixed: validFixedParts(file.fixed),
            // The automatic checks go along in the file (A15.16).
            checks: validChecks(file.checks),
            cppCode,
        },
    };
}
