// One schema per route with a body (REFACTORING_PLAN.md A10.6). Used with validateBody() in
// backend/routes/. The compile routes are not here: compile_guard.ts checks their code and answers
// with the error.log the IDE expects.
//
// The limits are generous: they only stop requests no screen would send. The whole body is
// limited by BODY_LIMIT_KB (config/settings.ts).

import { FEEDBACK_MAX_LENGTH } from "../../shared/types/assignment.js";
import { isFixedParts, type FixedParts } from "../../shared/types/fixed_parts.js";
import { isProjectChecks, type ProjectChecks } from "../../shared/types/project_checks.js";
import { z } from "zod";
import { ENVIRONMENT_VIEW } from "../../shared/types/saved_state.types.js";
import { isScenarioDocuments, type ScenarioDocuments } from "../../shared/types/scenario_document.js";
import { ITEMTYPES } from "../../shared/constants/itemtypes.config.js";
import { isEventName } from "../../shared/constants/event_names.js";

const KB = 1024;
const name = z.string().trim().min(1).max(200);
// Missing, or null from a form field that was never filled in.
const optionalText = (max: number) => z.string().max(max).nullable().optional();
const uuid = z.string().min(1).max(100);
/** Text of any length up to the body limit: Blockly XML, code. */
const longText = z.string();

/** For a PUT or POST that takes everything from its URL: whatever the body holds is dropped. */
export const noBody = z.object({});

/* ---------- saved programs (shared/types/saved_state.types.ts) ---------- */

const codeTab = z.object({
    filename: z.string().max(200),
    cppCode: longText,
});

/* What the user set in each scenario (ScenarioSettings): small, plain values under plain names. */
const settingName = z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,49}$/);
const plainValue = z.union([z.string().max(200), z.number().finite(), z.boolean()]);
const scenarioSettings = z.record(settingName, z.record(settingName, z.union([plainValue, z.array(plainValue).max(50)]))
    .refine((settings) => Object.keys(settings).length <= 50, "Too many settings"))
    .refine((scenarios) => Object.keys(scenarios).length <= 20, "Too many scenarios");

/* What the user built in each scenario: plain JSON within the limits of scenario_document.ts. */
const scenarioDocuments = z.custom<ScenarioDocuments>(isScenarioDocuments, "Not the documents of scenarios");

/** What is fixed in a project or in the copies of its share link (A15.6); null: nothing. */
const fixedParts = z.custom<FixedParts | null>(isFixedParts, "Not the fixed parts of a project");

export const saveProgramBody = z.object({
    uuid: z.string().max(100).optional(),     // empty or missing: a new program
    name: z.string().max(200).optional(),
    blocklyXml: longText.optional(),
    cppCode: z.array(codeTab).max(100).default([]),
    socialRobotXml: longText.optional(),
    view: z.enum([ENVIRONMENT_VIEW.blocks, ENVIRONMENT_VIEW.text]).optional(),
    scenario: z.string().max(100).optional(),
    board: z.string().max(50).optional(),     // unknown boards become the default board
    scenarioSettings: scenarioSettings.optional(), // left out by an IDE page of before A11.5: kept as it is
    scenarioDocuments: scenarioDocuments.optional(), // left out by an IDE page of before A12.4: kept as it is
    // What is fixed in this project (A15.6): null when nothing is (any more); left out: as it was.
    fixed: fixedParts.optional(),
    // The automatic checks of the project (A15.16): null when it has none (any more); left out: as they were.
    checks: z.custom<ProjectChecks | null>(isProjectChecks, "Not the checks of a project").optional(),
    lang: z.string().max(10).optional(),
    // An update only (A11.4). baseRevision: the revision the IDE's content is based on; left out
    // to save whatever the account has now. revision: the name the IDE gives this save.
    baseRevision: z.string().max(64).optional(),
    revision: z.string().regex(/^[A-Za-z0-9-]{1,64}$/).optional(),
});

export const renameProgramBody = z.object({
    uuid,
    name: z.string().max(200),
});

export const shareProgramBody = z.object({
    uuid,
    shared: z.boolean(),
    // What is fixed in the copies (A15.6); left out: as it was.
    starter: fixedParts.optional(),
});

/* ---------- users ---------- */

export const profileBody = z.object({
    firstname: optionalText(200),
    lastname: optionalText(200),
    email: optionalText(320),
    acceptedTerms: z.boolean().optional(),
    // The profile form sends "" or null when there is no birthdate.
    birthdate: z.union([z.string().max(50), z.null()]).optional()
        .refine((value) => !value || !isNaN(new Date(value).getTime()), "not a date"),
});

export const deleteAccountBody = z.object({
    confirm: z.literal("DELETE", { errorMap: () => ({ message: 'Confirm with {"confirm": "DELETE"}.' }) }),
});

/* ---------- activity logs ---------- */

export const MAX_EVENT_DATA = 256 * KB;

export const eventBody = z.object({
    timestamp: z.union([z.number(), z.string().max(50)]),
    eventName: z.string().refine(isEventName, "unknown event name (shared/constants/event_names.ts)"),
    sessionId: optionalText(100),
    activityId: z.number().optional(),
    data: z.string().max(MAX_EVENT_DATA).optional(),
});

/* ---------- IDE pages (forms) ---------- */

/** /, /simulator, /readonly, /portfolioitem: a program to open, as Blockly XML. */
export const blocksFormBody = z.object({
    xml: longText.optional(),
});

/** /openTextualProgram: state is JSON with the code and its file name. */
export const textualProgramFormBody = z.object({
    state: longText,
});

/* ---------- class groups and assignments ---------- */

export const classGroupBody = z.object({
    name,
    description: optionalText(2000),
});

const studentRef = z.union([uuid, z.object({ uuid })]);

export const assignmentBody = z.object({
    uuid: uuid.optional(),
    name,
    description: optionalText(5000),
    starred: z.boolean().optional(),
    // A15.10: until when, and the teacher's project the pupils start from. null takes it away.
    deadline: z.string().datetime({ offset: true }).nullable().optional(),
    starter: uuid.nullable().optional(),
    studentTeams: z.array(z.object({
        uuid: uuid.optional(),
        students: z.array(studentRef).max(100).default([]),
    })).max(200).default([]),
});

// The teacher's note on handed-in work (A15.12). No text and no request takes the note away.
export const feedbackBody = z.object({
    text: z.string().max(FEEDBACK_MAX_LENGTH).default(""),
    improve: z.boolean().default(false),
});

export const favoriteBody = z.object({
    favorite: z.boolean(),
});

/* ---------- portfolio items ---------- */

// An item's child, as the dashboard sends it: an id, or the child item with its _id.
const childRef = z.union([z.string().max(100), z.object({ _id: z.string().max(100) }).passthrough()]);

const itemFields = {
    name: optionalText(200),
    displayInformation: z.object({
        x: z.number(), y: z.number(),
        width: z.number().optional(), height: z.number().optional(),
    }).optional(),
    needsTeacherAttention: z.boolean().optional(),
    needsStudentAttention: z.boolean().optional(),
    children: z.array(childRef).max(500).optional(),
    mdText: longText.optional(),
    socialRobotDesignXml: longText.optional(),
    annotations: z.array(z.string()).max(500).optional(),
    eventSequence: z.array(z.object({}).passthrough()).max(10000).optional(),
};

export const createItemBody = z.object({
    __t: z.enum(Object.values(ITEMTYPES) as [string, ...string[]]),
    ...itemFields,
});

export const saveItemBody = z.object({
    uuid,
    ...itemFields,
});
