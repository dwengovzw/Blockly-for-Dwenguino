// shared/models/saved_state.types.ts

import type { BoardKey } from "./boards.js";
import type { ScenarioDocuments } from "./scenario_document.js";
import type { FixedParts } from "./fixed_parts.js";
import type { ProjectChecks } from "./project_checks.js";

/* ---------- enums / constants ---------- */

export const SAVEDPROGRAM_TYPES = {
    blockly: "blockly",
    cpp: "cpp"
  } as const;
  
  export const ENVIRONMENT_VIEW = {
    blocks: "blocks",
    text: "text"
  } as const;
  
  /** The names simulation scenarios are saved under. A new project starts with the plain board. */
  export const SCENARIO = {
    board: "board",
    spyrograph: "spyrograph",
    moving: "moving",
    wall: "wall",
    socialrobot: "socialrobot",
    conveyor: "conveyor",
    gripper: "gripper",
    breadboard: "breadboard"
  } as const;
  
  /* ---------- pure data types ---------- */
  
  export interface ISavedTextualProgram {
    filename: string;
    cppCode: string;
  }
  
  /** A value of a scenario's settings: plain, so it can be saved and checked. */
  export type ScenarioSettingValue = string | number | boolean | (string | number | boolean)[];

  /**
   * What the user set in each simulation scenario (A11.5), per scenario name: the colour of the
   * spirograph, the pins of the conveyor. A scenario decides itself what it keeps (getSettings in
   * DwenguinoIDE/js/src/scenario/) and checks what it gets back, so a new setting needs no
   * change here. The social robot's design is older and has its own field (socialRobotXml).
   */
  export type ScenarioSettings = Record<string, Record<string, ScenarioSettingValue>>;

  export interface ISavedState {
    uuid?: string;
    blocklyXml: string;
    cppCode: ISavedTextualProgram[];
    socialRobotXml: string;
    savedAt: Date;
    name: string;
  
    /**
     * Frontend-safe representation:
     * backend will use ObjectId,
     * frontend will typically receive a string
     */
    user: string;
  
    inPortfolio: boolean;
    inSavedItemList: boolean;
    view: string;
    scenario: string;
    /** Board the program is for; saves from before boards existed have none. */
    board?: BoardKey;
    /** Missing in programs of before A11.5: every scenario then starts with its defaults. */
    scenarioSettings?: ScenarioSettings;
    /**
     * What the user built in a scenario (A12.4), per scenario name: see scenario_document.ts.
     * Missing in programs of before A12.4 and in programs without one.
     */
    scenarioDocuments?: ScenarioDocuments;
    /** The code of the share link (A15.5), while the project is shared. Only its owner gets it. */
    shareId?: string;
    /** What is fixed in the copies of the share link (A15.6): the owner's choice. See fixed_parts.ts. */
    starter?: FixedParts | null;
    /** What is fixed in this project itself: it is a copy of a starter project. */
    fixed?: FixedParts | null;
    /** The automatic checks of the project (A15.16). See project_checks.ts. */
    checks?: ProjectChecks | null;
    /**
     * Names the last save (A11.4): every save gives the program a new one. The IDE sends the one
     * its content is based on, so the server can tell a save that would undo someone else's.
     * "" or missing: never saved since this existed.
     */
    revision?: string;
  }
  
  /* ---------- shared defaults ---------- */
  
  export const emptyProgramXml =
    `<xml xmlns="https://developers.google.com/blockly/xml">
       <block type="setup_loop_structure" id="VhdRW_[ESo[A-z)oA.Ik" x="10" y="10"/>
     </xml>`;
  
  export const emptySocialRobotDesign =
    `<xml xmlns="http://www.w3.org/1999/xhtml">
       <Item Type='background' Class='background1' Id='1'></Item>
     </xml>`;
  