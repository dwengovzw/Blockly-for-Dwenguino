// shared/models/saved_state.types.ts

import type { BoardKey } from "./boards.js";

/* ---------- enums / constants ---------- */

export const SAVEDPROGRAM_TYPES = {
    blockly: "blockly",
    cpp: "cpp"
  } as const;
  
  export const ENVIRONMENT_VIEW = {
    blocks: "blocks",
    text: "text"
  } as const;
  
  export const SCENARIO = {
    spyrograph: "spyrograph",
    moving: "moving",
    wall: "wall",
    socialrobot: "socialrobot",
    conveyor: "conveyor",
    gripper: "gripper"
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
  