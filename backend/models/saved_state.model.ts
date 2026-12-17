import { Schema, model, Document, PopulatedDoc, Types } from "mongoose";
import { randomUUID } from "crypto";

import {
  ISavedState,
  ISavedTextualProgram,
  emptyProgramXml,
  emptySocialRobotDesign,
  ENVIRONMENT_VIEW,
  SCENARIO
} from "../../shared/types/saved_state.types.js";

import { BOARDS, DEFAULT_BOARD } from "../../shared/types/boards.js";
import { DEFAULT_FILE_NAME, safeFileName } from "../../shared/constants/file_names.js";

import { IUser } from "./user.model.js";

/* ---------- Mongoose document type ---------- */

export interface ISavedStateDoc
  extends Omit<ISavedState, "user">,
    Document {
  user: PopulatedDoc<IUser>;
  assignment?: Types.ObjectId;
}

/* ---------- Subdocument schema ---------- */

const SavedTextualProgramFieldsSchema = new Schema<ISavedTextualProgram>({
  filename: {
    type: String,
    required: true,
    default: DEFAULT_FILE_NAME,
    set: safeFileName // shown in the page when the program is opened
  },
  // Not "required": Mongoose counts "" as missing, and a new file in the code view is empty.
  cppCode: {
    type: String,
    default: ""
  }
});

/* ---------- Main schema ---------- */

const SavedStateSchema = new Schema<ISavedStateDoc>({
  uuid: {
    type: String,
    required: true,
    default: () => randomUUID()
  },
  blocklyXml: {
    type: String,
    required: true,
    default: emptyProgramXml
  },
  cppCode: {
    type: [SavedTextualProgramFieldsSchema],
    required: true,
    default: []
  },
  socialRobotXml: {
    type: String,
    required: true,
    default: emptySocialRobotDesign
  },
  savedAt: {
    type: Date,
    required: true
  },
  name: {
    type: String,
    required: true
  },
  user: {
    type: Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  inPortfolio: {
    type: Boolean,
    required: true,
    default: false
  },
  inSavedItemList: {
    type: Boolean,
    required: true,
    default: true
  },
  view: {
    type: String,
    required: true,
    default: ENVIRONMENT_VIEW.blocks
  },
  scenario: {
    type: String,
    required: true,
    default: SCENARIO.board
  },
  // Programs saved before boards could be chosen were made for the Dwenguino.
  board: {
    type: String,
    enum: Object.keys(BOARDS),
    required: true,
    default: DEFAULT_BOARD
  },
  // Per scenario name, what the user set in it (see ScenarioSettings). Checked by saveProgramBody.
  scenarioSettings: {
    type: Schema.Types.Mixed,
    default: {}
  },
  // Per scenario name, what the user built in it (see scenario_document.ts). Checked by saveProgramBody.
  scenarioDocuments: {
    type: Schema.Types.Mixed,
    default: {}
  },
  // Changes with every save; "" (and missing, for programs of before A11.4) until the first one.
  revision: {
    type: String,
    default: ""
  },
  // The code of the project's share link (A15.5); none while it is not shared. Whoever has it can
  // read the project, so it is only read where it is asked for (select: false).
  shareId: {
    type: String,
    select: false
  },
  // What is fixed in the copies of the share link, and in this project itself (A15.6): see
  // shared/types/fixed_parts.ts. Checked by shareProgramBody and saveProgramBody.
  starter: {
    type: Schema.Types.Mixed
  },
  fixed: {
    type: Schema.Types.Mixed
  },
  // The automatic checks of the project (A15.16): see shared/types/project_checks.ts. Checked
  // by saveProgramBody.
  checks: {
    type: Schema.Types.Mixed
  },
  // The assignment this project was started for (A15.10); none for every other project.
  assignment: {
    type: Schema.Types.ObjectId,
    ref: "AssignmentGroup"
  }
});


SavedStateSchema.index({ uuid: 1 });
SavedStateSchema.index({ user: 1 });
SavedStateSchema.index({ assignment: 1 }, { sparse: true });
// Only shared projects have a code, and a code is of one project.
SavedStateSchema.index({ shareId: 1 }, { unique: true, partialFilterExpression: { shareId: { $type: "string" } } });
const SavedState = model<ISavedStateDoc>('SavedState', SavedStateSchema)

const SavedTextualProgram = model<ISavedTextualProgram>('SavedTextualProgram', SavedTextualProgramFieldsSchema)


/* ---------- Model ---------- */

export {
  SavedState, 
  SavedTextualProgram,
}
export type { ISavedState }
