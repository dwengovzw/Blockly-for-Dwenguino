// shared/constants/event_names.ts
//
// The names of the activity events the IDE logs (POST /logging/event). One list for the IDE
// (DwenguinoIDE/js/src/logging/event_names.js re-exports it) and the backend, which refuses
// other names. Add a name here before the IDE logs it.

export const EVENT_NAMES = Object.freeze({
    downloadClicked: "downloadClicked",
    blocklyBlockCreate: "blocklyBlockCreate",
    blocklyBlockDelete: "blocklyBlockDelete",
    blocklyBlockMove: "blocklyBlockMove",
    blocklyVarCreate: "blocklyVarCreate",
    blocklyVarDelete: "blocklyVarDelete",
    blocklyVarRename: "blocklyVarRename",
    blocklyUI: "blocklyUI",
    blocklyChange: "blocklyChange",
    difficultyLevel: "setDifficultyLevel",
    undo: "undo",
    uploadClicked: "uploadClicked",
    simButtonStateClicked: "simButtonStateClicked",
    runClicked: "runClicked",
    changedWorkspace: "changedWorkspace",
    downloadScenarioClicked: "downloadScenarioClicked",
    moveRobotComponent: "moveRobotComponent",
    addRobotComponent: "addRobotComponent",
    removeRobotComponent: "removeRobotComponent",
    changedScenario: "changedScenario",
    simStart: "simStart",
    simResume: "simResume",
    simPause: "simPause",
    simStopButtonClicked: "simStopButtonClicked",
    simStep: "simStep",
    simStop: "simStop",
    setSpeed: "setSpeed",
    startTutorial: "startTutorial",
    endTutorial: "endTutorial",
    tutorialNextStep: "tutorialNextStep",
    tutorialPrevStep: "tutorialPrevStep",
} as const);

export type EventName = typeof EVENT_NAMES[keyof typeof EVENT_NAMES];

const ALL_EVENT_NAMES: readonly string[] = Object.values(EVENT_NAMES);

export function isEventName(value: unknown): value is EventName {
    return typeof value === "string" && ALL_EVENT_NAMES.includes(value);
}
