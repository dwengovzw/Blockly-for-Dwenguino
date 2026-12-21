import DwenguinoEventLogger from './logging/dwenguino_event_logger.js'
import DwenguinoSimulation from './simulation/dwenguino_simulation.js'
import CookiesInformation from './user/cookies_information.js'
import FileIOController from './utils/file_io_controller.js'
import { EVENT_NAMES } from './logging/event_names.js'
import jQuery from "jquery";

import TextualEditor from './textual_editor/textual_editor.ts'
import { renderCompileErrors } from './compile_errors/render_compile_errors.ts'
import { ProjectSaver } from './project/project_saver.ts'
import { DraftStore, sourceOf } from './project/draft_store.ts'
import { openInAnotherWindow } from './project/project_lock.ts'
import { toProjectFile, parseProjectFile, projectFileName, nameFromFile, isXmlWithRoot, PROJECT_FILE_EXTENSION } from './project/project_file.ts'
import { ScenarioNames } from './simulation/dwenguino_simulation.js'
import { findScenario } from './simulation/scenario_registry.ts'
import { savePicture, projectPicture } from './project/picture/index.ts'
import { PresentationMode } from './presentation/presentation_mode.ts'
import { BOARDS, DEFAULT_BOARD, hardwareOf, isBoardKey, isBoardOffered, languageOf } from '../../../../shared/types/boards.js'
import { validFixedParts } from '../../../../shared/types/fixed_parts.ts'
import { validChecks } from '../../../../shared/types/project_checks.ts'
import { pinsOf } from '../../../../shared/types/board_pins.ts'
import { runChecks } from './checks/check_run.ts'
import { createPythonUpload } from './micropython/python_upload.ts'
import { setPythonApiAddress } from './textual_editor/python/api_source.ts'
import { languageOfFile } from './textual_editor/file_language.ts'
import { generateProgram } from './simulation/program_code.ts'
import { lessonToolbox, toolboxCategories } from './project/lesson_toolbox.ts'

window.$ = window.jQuery = jQuery;

/** How long opening a project waits for the code of its scenario, in ms. */
const SCENARIO_WAIT_MS = 4000;
/** The time the simulator's pane gets to draw itself before a picture of it is taken for the overview (A15.14). */
const PICTURE_SETTLE_MS = 400;

/* global Blockly, JsDiff, DwengoUI, BlocklyStorage */

//export { DwenguinoBlockly as default }



let DwenguinoBlockly = {
  simulatorMinWidthFraction: 0.25,
  basepath: settings.basepath,
  simButtonStateClicked: false,

  workspace: null,
  recording: "",

  //difficultyLevel: 1,
  simulatorState: "off",
  xmlLoadedFromFile: "",
  xmlFromScenario: "",

  logger: null,

  simulationEnvironment: null,

  cookiesInformation: null,

  compilationPath: "",
  currentBoard: DEFAULT_BOARD,
  textualEditor: new TextualEditor("db_code_pane"),
  currentProgrammingContext: "blocks", // The current coding context can be blocks or text.
  internalRedirect: false,
  /** Where this window's project is kept and when it is saved (project/project_saver.ts). */
  saver: null,
  /** The projects kept in this browser (project/draft_store.ts); undefined on a read-only page. */
  drafts: undefined,
  /** "New project" was chosen on the page before: start empty, offer no drafts. */
  startedNew: false,
  /** The page opened this window's draft: the blocks of a link do not replace it. */
  openedDraft: false,
  /** What is fixed in the project (a copy of a starter project, A15.6): {parts, unlockable}, or null. */
  fixed: null,
  /** The automatic checks of the project (A15.16): {items, given}, or null. */
  checks: null,
  /** The dialog about a save from another window is shown. */
  conflictDialogOpen: false,
  /** The project's social robot design. The scenario itself only holds it while it is the active one. */
  socialRobotXml: "",
  /** The scenario that was shown at the last change in the simulator: see syncSocialRobot. */
  activeScenarioName: "",

  initDwenguinoBlockly: function (workspace) {
    const savedProject = DwenguinoBlockly.isUserLoggedIn() && !!globalSettings.savedProgramUUID;
    // A read-only page (no project bar) keeps nothing in the browser.
    if (document.getElementById("db_project_bar")) {
      let local, session;
      try {
        local = window.localStorage;
        session = window.sessionStorage;
      } catch (e) {
        // No storage (a private window in some browsers): the project is only in the page.
      }
      const startBlocks = document.getElementById("startBlocks").textContent.trim();
      const startState = globalSettings.editorState ? JSON.stringify(globalSettings.editorState) : "";
      DwenguinoBlockly.drafts = new DraftStore({
        local,
        session,
        locks: navigator.locks,
        user: globalSettings.userKey || "",
        detached: savedProject,
        // A link with blocks or code starts a project of its own.
        source: savedProject ? "" : sourceOf(startBlocks, startState),
      });
      DwenguinoBlockly.startedNew = DwenguinoBlockly.drafts.takeStartNew();
    }
    DwenguinoBlockly.saver = new ProjectSaver({
      hostname: globalSettings.hostname,
      loggedIn: DwenguinoBlockly.isUserLoggedIn(),
      uuid: globalSettings.savedProgramUUID || "",
      ownProject: globalSettings.ownProgram !== false,
      name: (globalSettings.editorState && globalSettings.editorState.name) || "",
      // The revision of the saved project that was opened: a save says which one it is based on.
      revision: globalSettings.editorState && typeof globalSettings.editorState.revision === "string"
        ? globalSettings.editorState.revision : undefined,
      onConflict: () => DwenguinoBlockly.resolveConflict(),
      language: DwengoUI.getLanguage(),
      getContent: () => DwenguinoBlockly.projectContent(),
      drafts: DwenguinoBlockly.drafts,
      confirmResave: () => confirm(DwengoUI.t("saveProjectNoLongerExists")),
      redirect: (url) => {
        DwenguinoBlockly.internalRedirect = true;
        window.location.href = url;
      },
      onChange: () => DwenguinoBlockly.renderProjectBar(),
      onSaved: () => DwenguinoBlockly.textualEditor.getEditorPane().saveAllTabs(),
    });
    DwenguinoBlockly.renderProjectBar();
    const projectBar = document.getElementById("db_project_bar");
    if (projectBar) {
      projectBar.addEventListener("project-action", (e) => DwenguinoBlockly.onProjectAction(e.detail.action));
    }

    // Changes are saved by themselves: within 5 seconds, and when the student leaves the tab.
    setInterval(() => DwenguinoBlockly.saver.autosave(), 5000);
    document.addEventListener("scenario-example", (e) => DwenguinoBlockly.loadScenarioExample(e.detail && e.detail.xml));
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") {
        DwenguinoBlockly.saver.autosave();
      }
    });

    // Ask before leaving only when changes would be lost.
    window.addEventListener("beforeunload", (e) => {
      if (!DwenguinoBlockly.internalRedirect && DwenguinoBlockly.saver.leaving()) {
        e.preventDefault();
        e.returnValue = DwengoUI.t("confirm_close");
      }
    });


    DwenguinoBlockly.initBoardSelector();

    this.workspace = workspace;
    DwenguinoBlockly.initPresentationMode();

    // Create DwenguinoEventLogger instance
    // This instance should be passed to all classes which want to log events.
    this.logger = new DwenguinoEventLogger();
    this.logger.init();
    var self = this;

    this.cookiesInformation = new CookiesInformation();
    DwenguinoBlockly.displayCookieConsent();   

    //Restore recording after language change
    DwenguinoBlockly.recording = window.sessionStorage.loadOnceRecording || "";
    delete window.sessionStorage.loadOnceRecording;

    // The editor and the simulator share the work area (dwengo-ide-layout, from the dashboards
    // bundle). The simulation pauses while the divider is dragged.
    const layout = DwenguinoBlockly.getLayout();
    let simWasRunning = false;
    layout.addEventListener("split-drag-start", () => {
      const controller = DwenguinoBlockly.simulationEnvironment.simControlsController;
      simWasRunning = !!controller.simulationRunner.isSimulationRunning;
      if (simWasRunning) {
        controller.handleAction("pause");
      }
    });
    layout.addEventListener("split-drag-end", () => {
      if (simWasRunning) {
        DwenguinoBlockly.simulationEnvironment.simControlsController.handleAction("start");
      }
    });
    // Blockly redraws whenever its pane changes size: dragging, tabs, the window, the simulator.
    new ResizeObserver(() => DwenguinoBlockly.onresize()).observe(document.getElementById("db_blockly"));

    DwenguinoBlockly.initHeaderMenu();

    //show/hide simulator
    $("#db_menu_item_simulator").click(function () {
      DwenguinoBlockly.toggleSimulator();
    });

    //turn on the simulator by default
    //DwenguinoBlockly.toggleSimulator();

    DwenguinoBlockly.textualEditor
      .getEditorPane()
      .addOnHasBecomeUnsavedEventListener(() => DwenguinoBlockly.markUnsaved());


    //The following code handles the upload of a saved file.
    //If it is run in the browser it shows a modal dialog with two upload options:
    //1) Using the upload button.
    //2) Using the drag and drop system.
    $("#db_menu_item_upload").on("click", function () {
      FileIOController.uploadTextFile().then(
        (result) => DwenguinoBlockly.openFile(result.content, result.filename),
        (err) => {
          // Closing the dialog without a file is a normal choice.
          console.debug(err);
        }
      );
    });

    // The save button (shown to a logged-in user) and Ctrl+S save the project.
    $("#db_menu_item_save").on("click", () => DwenguinoBlockly.saveProject());

    // The download button gives the whole project as one file (A11.5). The blocks or a code file
    // alone: "Export" in the project menu.
    $("#db_menu_item_download").on("click", () => DwenguinoBlockly.downloadProject());

    // The cookie information stays reachable, so a choice about analytics can be changed later.
    $("#db_menu_item_cookies").on("click", () => {
      DwenguinoBlockly.cookiesInformation.initCookiesInformation();
    });

    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        DwenguinoBlockly.saveProject();
      }
    });

    this.resetRunButton(); // set event handlers on run and clear buttons

    // Process blockly events and log them
    DwenguinoBlockly.workspace.addChangeListener(function (event) {
      // Stop de simulator
      let eventToRecord = "";

      let javascriptCode = "";
      let pythonCode = "";
      try {
        javascriptCode = Blockly.JavaScript.workspaceToCode(
          DwenguinoBlockly.workspace
        );
      } catch (error) {
        javascriptCode = "invalid code";
      }
      try {
        pythonCode = DwenguinoBlockly.pythonForLog();
      } catch (error) {
        pythonCode = "invalid code";
      }

      if (event.type == "create") {
        var xmlCodeChanged = DwenguinoBlockly.eventBlockXml(event.json, event.blockId);
        var data = {
          xmlCodeChanged: xmlCodeChanged,
          ids: event.ids,
          javascriptCode: javascriptCode,
          pythonCode: pythonCode,
        };
        eventToRecord = DwenguinoBlockly.logger.createEvent(
          EVENT_NAMES.blocklyBlockCreate,
          data
        );
        DwenguinoBlockly.logger.recordEvent(eventToRecord);
      } else if (event.type == "delete") {
        var xmlCodeChanged = DwenguinoBlockly.eventBlockXml(event.oldJson);
        var data = {
          xmlCodeChanged: xmlCodeChanged,
          ids: event.ids,
          javascriptCode: javascriptCode,
          pythonCode: pythonCode,
        };
        eventToRecord = DwenguinoBlockly.logger.createEvent(
          EVENT_NAMES.blocklyBlockDelete,
          data
        );
        DwenguinoBlockly.logger.recordEvent(eventToRecord);
      } else if (event.type == "move") {
        var data = {
          oldParentId: event.oldParentId,
          oldInputName: event.oldInputName,
          oldCoordinate: event.oldCoordinate,
          newParentId: event.newParentId,
          newInputName: event.newInputName,
          newCoordinate: event.newCoordinate,
          javascriptCode: javascriptCode,
          pythonCode: pythonCode,
        };
        eventToRecord = DwenguinoBlockly.logger.createEvent(
          EVENT_NAMES.blocklyBlockMove,
          data
        );
        DwenguinoBlockly.logger.recordEvent(eventToRecord);
      } else if (event.type == "createVar") {
        var data = {
          varType: event.varType,
          varName: event.varName,
          varId: event.varId,
          javascriptCode: javascriptCode,
          pythonCode: pythonCode,
        };
        eventToRecord = DwenguinoBlockly.logger.createEvent(
          EVENT_NAMES.blocklyVarCreate,
          data
        );
        DwenguinoBlockly.logger.recordEvent(eventToRecord);
      } else if (event.type == "deleteVar") {
        var data = {
          varType: event.varType,
          varName: event.varName,
          varId: event.varId,
          javascriptCode: javascriptCode,
          pythonCode: pythonCode,
        };
        eventToRecord = DwenguinoBlockly.logger.createEvent(
          EVENT_NAMES.blocklyVarDelete,
          data
        );
        DwenguinoBlockly.logger.recordEvent(eventToRecord);
      } else if (event.type == Blockly.Events.VAR_RENAME) {
        var data = {
          oldName: event.oldName,
          newName: event.newName,
          varId: event.varId,
          javascriptCode: javascriptCode,
          pythonCode: pythonCode,
        };
        eventToRecord = DwenguinoBlockly.logger.createEvent(
          EVENT_NAMES.blocklyVarRename,
          data
        );
        DwenguinoBlockly.logger.recordEvent(eventToRecord);
      } else if (event.isUiEvent) {
        var ui = DwenguinoBlockly.uiEventData(event);
        if (ui) {
          var data = {
            element: ui.element,
            oldValue: ui.oldValue,
            newValue: ui.newValue,
            javascriptCode: javascriptCode,
            pythonCode: pythonCode,
          };
          eventToRecord = DwenguinoBlockly.logger.createEvent(
            EVENT_NAMES.blocklyUI,
            data
          );
          DwenguinoBlockly.logger.recordEvent(eventToRecord);
        }
      } else if (event.type == Blockly.Events.CHANGE) {
        var data = {
          element: event.element,
          name: event.name,
          oldValue: event.oldValue,
          newValue: event.newValue,
          javascriptCode: javascriptCode,
          pythonCode: pythonCode,
        };
        eventToRecord = DwenguinoBlockly.logger.createEvent(
          EVENT_NAMES.blocklyChange,
          data
        );
        DwenguinoBlockly.logger.recordEvent(eventToRecord);
      } else if (event.type == "undo") { // Blockly 3's Events.UNDO; Blockly 13 has no such event
        var data = {};
        eventToRecord = DwenguinoBlockly.logger.createEvent(
          EVENT_NAMES.undo,
          data
        );
        DwenguinoBlockly.logger.recordEvent(eventToRecord);
      } else {
        console.debug("Type of event unkown ", event);
      }
    });

    

    // Create new simulationenvironment
    this.simulationEnvironment = new DwenguinoSimulation(
      this.logger,
      this.workspace
    ); // This is weird, workspace should be created in a different place..

    // Changes in the simulator (another scenario, the robot design) are changes of the project.
    DwenguinoBlockly.simulationEnvironment.addStateHasChangedListener(() => {
      DwenguinoBlockly.syncSocialRobot();
      DwenguinoBlockly.markUnsaved();
    });

    // Load any stored state.
    DwenguinoBlockly.loadStateHandler();
  },
  /** Called on every change of the project. Opening a project is not a change. */
  markUnsaved: function () {
    DwenguinoBlockly.saver.markChanged();
  },
  /**
   * Keeps the project's robot design when the student switches scenario. The social robot scenario
   * starts from the robot in the browser's storage, which can be the one of another project.
   * This is about the scenario that is shown; the one the project is at can still be loading.
   */
  syncSocialRobot: function () {
    const scenario = DwenguinoBlockly.simulationEnvironment.getCurrentScenario();
    const name = scenario ? scenario.name : "";
    const justOpened = name !== DwenguinoBlockly.activeScenarioName;
    DwenguinoBlockly.activeScenarioName = name;
    if (name !== ScenarioNames.SOCIALROBOT) {
      return;
    }
    if (justOpened && DwenguinoBlockly.socialRobotXml) {
      try {
        scenario.xmlToRobot(DwenguinoBlockly.socialRobotXml);
      } catch (e) {
        console.error("Could not show the project's robot design", e);
      }
    } else {
      DwenguinoBlockly.socialRobotXml = scenario.robotToXml();
    }
  },
  /** Shows the project's name and where it is kept, in the header and in the page's title. */
  renderProjectBar: function () {
    const bar = document.getElementById("db_project_bar");
    const saver = DwenguinoBlockly.saver;
    if (!bar || !saver) {
      return; // a read-only page, or the page is still starting
    }
    bar.name = saver.name;
    bar.status = saver.status;
    bar.detail = saver.failure ? DwengoUI.t(saver.failure) : "";
    bar.loggedIn = saver.loggedIn;
    bar.view = DwenguinoBlockly.currentProgrammingContext;
    bar.presenting = !!DwenguinoBlockly.presentation?.on;
    const fixedNames = { blocks: "fixedBlocks", code: "fixedCode", circuit: "fixedCircuit", board: "fixedBoard", scenario: "fixedScenarioPart" };
    const hidden = (DwenguinoBlockly.fixed && DwenguinoBlockly.fixed.hidden) || { categories: [], blocks: [], breadboard: [] };
    bar.fixedParts = DwenguinoBlockly.fixed ? [
      ...DwenguinoBlockly.fixed.parts.map((part) => DwengoUI.t(fixedNames[part])),
      ...(hidden.categories.length + hidden.blocks.length > 0 ? [DwengoUI.t("fixedFewerBlocks")] : []),
      ...(hidden.breadboard.length > 0 ? [DwengoUI.t("fixedFewerParts")] : []),
    ] : [];
    bar.unlockable = !!DwenguinoBlockly.fixed && DwenguinoBlockly.fixed.unlockable;
    bar.assignment = DwenguinoBlockly.projectAssignment();
    // What a pupil handed in, opened by the teacher (A15.11): the header says whose and when.
    bar.handIn = DwenguinoBlockly.shownHandIn();
    bar.version = DwenguinoBlockly.shownVersion();
    bar.checks = DwenguinoBlockly.checks && !bar.version ? { count: DwenguinoBlockly.checks.items.length, given: DwenguinoBlockly.checks.given === true } : null;
    document.title = `${bar.displayName} – dwengo IDE`;
  },
  /** Tells the user that the save they asked for worked: the status in the header lights up. */
  flashProjectStatus: function () {
    const bar = document.getElementById("db_project_bar");
    if (bar) {
      bar.flash();
    }
  },
  showSaveFailure: function (failure) {
    DwenguinoBlockly.showNotificationModal(
      DwengoUI.t("saveProjectToProfileFailedTitle"),
      DwengoUI.t(failure || "saveFailedRejected")
    );
  },
  onProjectAction: function (action) {
    const actions = {
      "new": () => DwenguinoBlockly.newProject(),
      "open": () => DwenguinoBlockly.openProject(),
      "save": () => DwenguinoBlockly.saveProject(),
      "save-copy": () => DwenguinoBlockly.saveProjectAsNew(true),
      "rename": () => DwenguinoBlockly.renameProject(),
      "download": () => DwenguinoBlockly.downloadProject(),
      "export": () => DwenguinoBlockly.downloadFileHandler(),
      "picture": () => DwenguinoBlockly.savePicture(),
      "share": () => DwenguinoBlockly.shareProject(),
      "unlock": () => DwenguinoBlockly.unlockProject(),
      "handin": () => DwenguinoBlockly.showAssignment(),
      "feedback": () => DwenguinoBlockly.giveFeedback(),
      "versions": () => DwenguinoBlockly.showVersions(),
      "checks": () => DwenguinoBlockly.showChecks(),
      "restore": () => DwenguinoBlockly.restoreVersion(),
      "presentation": () => DwenguinoBlockly.presentation.toggle(),
      "open-file": () => $("#db_menu_item_upload").trigger("click"),
    };
    if (actions[action]) {
      actions[action]();
    }
  },
  /**
   * Presentation mode (A15.4): everything larger, for a projector. Its switch is in the project
   * menu; while it is on, a note in the header says so and leaves it.
   */
  initPresentationMode: function () {
    const leave = document.createElement("button");
    leave.id = "db_presentation_leave";
    leave.className = "ide-presenting";
    leave.hidden = true;
    leave.title = DwengoUI.t("presentationLeave");
    leave.innerHTML = '<span></span><span class="material-symbols-outlined" aria-hidden="true">cancel_presentation</span>';
    leave.firstChild.textContent = DwengoUI.t("presentationOn");
    leave.setAttribute("aria-label", `${DwengoUI.t("presentationOn")}: ${DwengoUI.t("presentationLeave")}`);
    document.getElementById("db_project_bar")?.after(leave);
    let sessionStore = null;
    try {
      sessionStore = window.sessionStorage;
    } catch (e) {
      // No storage: the mode is for this page only.
    }
    DwenguinoBlockly.presentation = new PresentationMode({
      root: document.documentElement,
      storage: sessionStore,
      scaleBlocks: (factor) => {
        const workspace = DwenguinoBlockly.workspace;
        if (workspace) {
          // The blocks at the top left stay there: that is where a program starts.
          const x = workspace.scrollX * factor;
          const y = workspace.scrollY * factor;
          workspace.setScale(workspace.scale * factor);
          Blockly.svgResize(workspace);
          workspace.scroll(x, y);
        }
      },
      magnifyCode: (factor) => {
        const view = document.getElementById("db_code_pane");
        if (view) {
          view.magnify = factor;
        }
      },
      changed: (on) => {
        leave.hidden = !on;
        DwenguinoBlockly.renderProjectBar();
        // The panes changed size with their texts: let Blockly and the simulator fit again.
        window.dispatchEvent(new Event("resize"));
      },
    });
    leave.addEventListener("click", () => DwenguinoBlockly.presentation.set(false));
    DwenguinoBlockly.presentation.restore();
  },
  /**
   * "Share…" (A15.5): the share link of a project in the user's account. The link shows the
   * project as the account has it, so what is not saved yet is saved first.
   */
  shareProject: async function () {
    const saver = DwenguinoBlockly.saver;
    if (saver.target !== "account") {
      return;
    }
    await saver.autosave();
    // The link opens in the language of who shares it: their pupils read the same one.
    const inLanguage = (url) => url ? `${url}?lang=${encodeURIComponent(DwengoUI.getLanguage())}` : "";
    if (DwenguinoBlockly.shareUrl === undefined) {
      DwenguinoBlockly.shareUrl = (globalSettings.editorState && globalSettings.editorState.shareUrl) || "";
      DwenguinoBlockly.starter = validFixedParts(globalSettings.editorState && globalSettings.editorState.starter);
    }
    DwengoUI.shareProject({
      url: inLanguage(DwenguinoBlockly.shareUrl),
      // What is fixed in the copies (A15.6): the owner's choice, kept with the project.
      starter: DwenguinoBlockly.starter,
      // What the copy can do without (A15.7): the blocks of this project's toolbox, its scenario's parts.
      choices: DwenguinoBlockly.lessonChoices(),
      // The automatic checks that go along with the copies (A15.16) are written from here.
      checks: {
        count: DwenguinoBlockly.checks ? DwenguinoBlockly.checks.items.length : 0,
        edit: () => DwenguinoBlockly.showChecks(),
      },
      change: async (shared, starter) => {
        const response = await fetch(`${globalSettings.hostname}/savedstates/share`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ uuid: globalSettings.savedProgramUUID, shared, starter }),
        });
        if (!response.ok) {
          throw new Error(`share: ${response.status}`);
        }
        DwenguinoBlockly.shareUrl = (await response.json()).shareUrl || "";
        DwenguinoBlockly.starter = validFixedParts(starter);
        return inLanguage(DwenguinoBlockly.shareUrl);
      },
    });
  },
  /**
   * The assignment this project was started for (A15.10), as the server gave it with the project;
   * null for every other project. Only the pupil's own project in the account has one.
   */
  projectAssignment: function () {
    if (DwenguinoBlockly.assignment === undefined) {
      DwenguinoBlockly.assignment = (globalSettings.editorState && globalSettings.editorState.assignment) || null;
    }
    return DwenguinoBlockly.saver && DwenguinoBlockly.saver.target === "account" ? DwenguinoBlockly.assignment : null;
  },
  /**
   * "Assignment: hand in…" (A15.10): the teacher's instructions and the hand-in button. What is
   * handed in is the project as the account has it, so it is saved first; a save that fails hands
   * in nothing.
   */
  showAssignment: function () {
    const assignment = DwenguinoBlockly.projectAssignment();
    if (!assignment) {
      return;
    }
    DwengoUI.showAssignment({
      assignment,
      checks: DwenguinoBlockly.checks ? { count: DwenguinoBlockly.checks.items.length, open: () => DwenguinoBlockly.showChecks() } : null,
      // The teacher's note (A15.12) is shown with the assignment: tell the server it was seen.
      read: () => {
        DwenguinoBlockly.assignment = { ...assignment, feedback: { ...assignment.feedback, read: true } };
        DwenguinoBlockly.renderProjectBar();
        fetch(`${globalSettings.hostname}/assignment/feedback/${encodeURIComponent(assignment.uuid)}/read`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        }).catch(() => {}); // it stays unread for the teacher: the pupil opens it again another time
      },
      handIn: async () => {
        const saved = await DwenguinoBlockly.saver.save();
        if (!["saved", "unchanged"].includes(saved)) {
          throw new Error(`hand in: the save gave ${saved}`);
        }
        const response = await fetch(`${globalSettings.hostname}/assignment/handin/${encodeURIComponent(assignment.uuid)}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        });
        if (!response.ok) {
          throw new Error(`hand in: ${response.status}`);
        }
        const result = await response.json();
        const current = DwenguinoBlockly.assignment || assignment;
        DwenguinoBlockly.assignment = {
          ...current, handedInAt: result.handedInAt, late: result.late === true,
          feedback: current.feedback ? { ...current.feedback, current: false } : null,
        };
        DwenguinoBlockly.renderProjectBar();
        return result;
      },
    });
  },
  /** What a pupil handed in, when that is what a teacher has open here (A15.11); else null. */
  shownHandIn: function () {
    if (DwenguinoBlockly.handIn === undefined) {
      DwenguinoBlockly.handIn = (globalSettings.editorState && globalSettings.editorState.handIn) || null;
    }
    return DwenguinoBlockly.saver && DwenguinoBlockly.saver.target === "none" ? DwenguinoBlockly.handIn : null;
  },
  /**
   * Runs automatic checks (A15.16) on the project as it is now: the program of the blocks on a
   * board of its own, next to the simulator the user sees. A project of code is not run.
   * @returns {Promise<import('../../../../shared/types/project_checks.ts').CheckResult[]>}
   */
  runProjectChecks: async function (checks) {
    const text = DwenguinoBlockly.currentProgrammingContext === "text";
    const documents = DwenguinoBlockly.simulationEnvironment.getScenarioDocuments() || {};
    const breadboard = documents.breadboard && documents.breadboard.data;
    // The gripper's task has a run with its physics (A17.8): fetched only for a project that checks it.
    let gripper;
    if (checks.some((check) => check.kind === "gripper")) {
      const { runGripperChecks } = await import(/* webpackChunkName: "scenario-gripper" */ './scenario/gripper/gripper_check.ts');
      const settings = (DwenguinoBlockly.simulationEnvironment.getScenarioSettings() || {}).gripper;
      gripper = (items, code, board) => runGripperChecks(items, code, board, settings);
    }
    return runChecks(checks, {
      code: text ? null : generateProgram(DwenguinoBlockly.workspace),
      board: DwenguinoBlockly.currentBoard,
      blocks: text ? [] : DwenguinoBlockly.workspace.getAllBlocks(false).filter((block) => block.isEnabled() && !block.isShadow()).map((block) => block.type),
      parts: breadboard && Array.isArray(breadboard.parts) ? breadboard.parts.map((part) => part.type) : [],
      gripper,
    });
  },
  /**
   * The checks of the project (A15.16). In a copy ("Check my work…") they are run; the maker of
   * the project writes them here, from "Share…", and tries them on the own solution.
   */
  showChecks: function () {
    const checks = DwenguinoBlockly.checks;
    const given = !!checks && checks.given === true;
    const choices = given ? { categories: [], parts: [] } : DwenguinoBlockly.lessonChoices();
    const board = pinsOf(DwenguinoBlockly.currentBoard);
    const leds = [...board.parts.leds, board.parts.led13].filter(Boolean);
    DwengoUI.showChecks({
      checks: checks ? checks.items : [],
      given,
      // The LEDs first: that is what most checks are about.
      pins: [...new Set([...leds, ...board.order])],
      blocks: choices.categories.flatMap((category) => category.blocks).filter((block, index, all) => all.findIndex((other) => other.type === block.type) === index),
      parts: choices.parts,
      // The gripper's task can be checked in a project that is at the gripper (A17.8).
      gripper: DwenguinoBlockly.simulationEnvironment.getScenarioName() === "gripper",
      run: async (items) => DwenguinoBlockly.runProjectChecks(items),
      change: (items) => {
        DwenguinoBlockly.checks = items.length > 0 ? { items } : null;
        DwenguinoBlockly.markUnsaved();
        DwenguinoBlockly.renderProjectBar();
      },
    });
  },
  /**
   * In a hidden frame of the teacher's overview (A15.16): runs the checks of the assignment on
   * the handed-in work that is open here and gives the results to that page. Only for
   * handed-in work, asked for in the address, and only to a page of this site.
   */
  checksForOverview: async function () {
    const handIn = DwenguinoBlockly.shownHandIn();
    if (!handIn || window.parent === window || new URLSearchParams(window.location.search).get("check") !== "1") {
      return;
    }
    let results = null;
    try {
      results = DwenguinoBlockly.checks ? await DwenguinoBlockly.runProjectChecks(DwenguinoBlockly.checks.items) : [];
    } catch (error) {
      console.error("The checks of the handed-in work could not be run", error);
    }
    window.parent.postMessage({ type: "dwengo-handin-checks", handIn: handIn.uuid, results }, window.location.origin);
  },
  /** The earlier version of a project that is open here to look at (A15.15); else null. */
  shownVersion: function () {
    const version = (globalSettings.editorState && globalSettings.editorState.version) || null;
    return DwenguinoBlockly.saver && DwenguinoBlockly.saver.target === "none" ? version : null;
  },
  /**
   * "Versions…" (A15.15): the earlier versions of the own project that is open, or, for a
   * teacher, of the handed-in work that is open (up to the hand-in).
   */
  showVersions: async function () {
    const handIn = DwenguinoBlockly.shownHandIn();
    const saver = DwenguinoBlockly.saver;
    if (!handIn && saver.target !== "account") {
      return;
    }
    const base = handIn
      ? `${globalSettings.hostname}/assignment/handedin/${encodeURIComponent(handIn.uuid)}`
      : `${globalSettings.hostname}/savedstates`;
    if (!handIn) {
      // The list ends with the project as it is now: that is what is saved.
      await saver.save();
    }
    DwengoUI.showVersions({
      name: saver.name,
      own: !handIn,
      load: async () => {
        const response = await fetch(handIn ? `${base}/versions` : `${base}/versions/${encodeURIComponent(globalSettings.savedProgramUUID)}`, { headers: { Accept: "application/json" } });
        if (!response.ok) {
          throw new Error(`versions: ${response.status}`);
        }
        return response.json();
      },
      href: (uuid) => `${base}/version/${encodeURIComponent(uuid)}?lang=${DwengoUI.getLanguage()}`,
    });
  },
  /** "Go back to this version…" (A15.15), on the page of an own earlier version: asks, then opens the project with it. */
  restoreVersion: async function () {
    const version = DwenguinoBlockly.shownVersion();
    if (!version || !version.own) {
      return;
    }
    const answer = await DwengoUI.showDialog({
      id: "restore_version_dialog",
      title: DwengoUI.t("restoreVersionTitle"),
      body: DwengoUI.t("restoreVersionText"),
      width: "30rem",
      buttons: [
        { label: DwengoUI.t("cancel"), value: "cancel", theme: "tertiary" },
        { label: DwengoUI.t("restoreVersionConfirm"), value: "restore", theme: "primary" },
      ],
    }).closed;
    if (answer !== "restore") {
      return;
    }
    const response = await fetch(`${globalSettings.hostname}/savedstates/version/${encodeURIComponent(version.uuid)}/restore`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    if (!response.ok) {
      DwenguinoBlockly.showNotificationModal(DwengoUI.t("restoreVersionTitle"), DwengoUI.t("restoreVersionFailed"));
      return;
    }
    const { uuid } = await response.json();
    DwenguinoBlockly.leaveTo(`${globalSettings.hostname}/savedstates/open?uuid=${encodeURIComponent(uuid)}&lang=${DwengoUI.getLanguage()}`);
  },
  /** "Feedback…" (A15.12): the teacher's note on the handed-in work that is open. */
  giveFeedback: function () {
    const handIn = DwenguinoBlockly.shownHandIn();
    if (!handIn) {
      return;
    }
    DwengoUI.giveFeedback({
      student: handIn.student,
      feedback: handIn.feedback,
      save: async (text, improve) => {
        const response = await fetch(`${globalSettings.hostname}/assignment/handedin/${encodeURIComponent(handIn.uuid)}/feedback`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, improve }),
        });
        if (!response.ok) {
          throw new Error(`feedback: ${response.status}`);
        }
        const feedback = (await response.json()).feedback || null;
        DwenguinoBlockly.handIn = { ...handIn, feedback };
        DwenguinoBlockly.renderProjectBar();
        return feedback;
      },
    });
  },
  /** "Save as picture" (A15.1): the blocks, what the simulator shows, or both. */
  savePicture: function () {
    savePicture(DwenguinoBlockly.pictureSources());
  },
  /** What a picture of the project is made of at this moment. */
  pictureSources: function () {
    const runner = DwenguinoBlockly.simulationEnvironment?.simControlsController?.simulationRunner;
    // On a narrow screen the simulator is a tab: its pane is only shown while that tab is.
    const layout = DwenguinoBlockly.getLayout();
    const simulatorShown = layout.simulatorOpen && (!layout.narrow || layout.activePane === "simulator");
    const scenario = simulatorShown && runner ? runner.currentScenario : null;
    const manifest = scenario ? findScenario(scenario.name) : null;
    return {
      workspace: DwenguinoBlockly.currentProgrammingContext === "text" ? null : DwenguinoBlockly.workspace,
      selection: Blockly.common,
      scenario,
      pane: scenario && runner ? document.getElementById(runner.simulationViewContainerId) : null,
      scenarioLabel: manifest ? DwengoUI.t(manifest.label) : "",
      redraw: () => runner.redraw(),
      projectName: DwenguinoBlockly.saver.name,
      boardLabel: BOARDS[DwenguinoBlockly.currentBoard]?.label ?? "",
      code: () => DwenguinoBlockly.currentProgrammingContext === "text"
        ? DwenguinoBlockly.textualEditor.getEditorPane().getCurrentTabData().map((tab) => ({ name: tab.title, text: tab.code }))
        : [{ name: "", text: DwenguinoBlockly.generatedCode(), generated: true }],
    };
  },
  /**
   * In a hidden frame of the teacher's overview (A15.14): makes the picture of the handed-in
   * work that is open here and gives it to that page, which puts it in the download. Only for
   * handed-in work, asked for in the address, and only to a page of this site.
   */
  pictureForOverview: async function () {
    const handIn = DwenguinoBlockly.shownHandIn();
    if (!handIn || window.parent === window || new URLSearchParams(window.location.search).get("picture") !== "1") {
      return;
    }
    let png = null;
    try {
      // Blocks with the simulator next to them; a project of code has no picture.
      if (DwenguinoBlockly.currentProgrammingContext !== "text") {
        if (!DwenguinoBlockly.simButtonStateClicked) {
          DwenguinoBlockly.toggleSimulator();
        }
        await DwenguinoBlockly.getLayout().updateComplete;
        await new Promise((resolve) => setTimeout(resolve, PICTURE_SETTLE_MS));
        png = await projectPicture(DwenguinoBlockly.pictureSources());
      }
    } catch (error) {
      console.error("The picture of the handed-in work could not be made", error);
    }
    window.parent.postMessage({ type: "dwengo-handin-picture", handIn: handIn.uuid, png }, window.location.origin);
  },
  /**
   * The save the user asks for (the button, Ctrl+S, the project menu). A project in the account
   * is saved now; a draft of a logged-in user gets a name and goes to the account; without a
   * login the draft is written to the browser.
   */
  saveProject: async function () {
    const saver = DwenguinoBlockly.saver;
    if (saver.target === "none" || (saver.target === "browser" && saver.loggedIn)) {
      return DwenguinoBlockly.saveProjectAsNew(saver.target === "none");
    }
    if (saver.conflict) {
      return DwenguinoBlockly.resolveConflict();
    }
    const result = await saver.save();
    if (result === "failed") {
      DwenguinoBlockly.showSaveFailure(saver.target === "account" ? saver.failure : "saveFailedBrowser");
    } else if (result !== "skipped" && result !== "declined" && result !== "conflict") {
      DwenguinoBlockly.flashProjectStatus();
    }
  },
  /**
   * Another window or device saved the project after this window opened it (A11.4): the user
   * chooses which version to keep. Until then nothing is saved from this window.
   */
  resolveConflict: async function () {
    const saver = DwenguinoBlockly.saver;
    if (DwenguinoBlockly.conflictDialogOpen || !saver.conflict) {
      return;
    }
    DwenguinoBlockly.conflictDialogOpen = true;
    const choice = await DwengoUI.resolveSaveConflict({ name: saver.name, savedAt: saver.conflict.savedAt });
    DwenguinoBlockly.conflictDialogOpen = false;
    if (choice === "theirs") {
      // The changes of this window are given up: leave without the browser asking.
      DwenguinoBlockly.internalRedirect = true;
      window.location.reload();
    } else if (choice === "mine") {
      const result = await saver.overwrite();
      if (result === "failed") {
        DwenguinoBlockly.showSaveFailure(saver.failure);
      } else if (result === "saved") {
        DwenguinoBlockly.flashProjectStatus();
      }
    } else if (choice === "copy") {
      DwenguinoBlockly.saveProjectAsNew(true);
    }
  },
  /** Saves the project as a new one in the user's account: a draft for the first time, or a copy. */
  saveProjectAsNew: async function (copy, offer) {
    const saver = DwenguinoBlockly.saver;
    const name = await DwengoUI.askProjectName({ kind: offer ? "offer" : copy ? "copy" : "save", name: saver.name });
    if (name === null) {
      return;
    }
    if (saver.target === "account") {
      await saver.autosave(); // the changes so far belong to the original too
    }
    if (await saver.saveAsNew(name) === "failed") {
      DwenguinoBlockly.showSaveFailure(saver.failure);
    }
  },
  renameProject: async function () {
    const saver = DwenguinoBlockly.saver;
    const name = await DwengoUI.askProjectName({ kind: "rename", name: saver.name });
    if (name === null || name === saver.name) {
      return;
    }
    const failure = await saver.rename(name);
    if (failure) {
      DwenguinoBlockly.showSaveFailure(failure);
    }
  },
  /** Leaves this project for another page, after saving what can be saved. */
  leaveTo: async function (url) {
    const saver = DwenguinoBlockly.saver;
    await saver.autosave();
    // With changes that could not be saved, the browser asks first.
    DwenguinoBlockly.internalRedirect = !saver.hasUnsavedChanges;
    window.location.href = url;
  },
  /** The IDE's address with an empty project, or with this window's draft. */
  homeUrl: function () {
    return `${globalSettings.hostname}/?lang=${DwengoUI.getLanguage()}`;
  },
  /** Starts an empty project in this window. The project that was open stays where it is kept. */
  newProject: function () {
    DwenguinoBlockly.drafts.startNewNext();
    return DwenguinoBlockly.leaveTo(DwenguinoBlockly.homeUrl());
  },
  /** Opens a draft of this browser in this window. */
  openDraft: function (id) {
    DwenguinoBlockly.drafts.openNext(id);
    return DwenguinoBlockly.leaveTo(DwenguinoBlockly.homeUrl());
  },
  /** Downloads the whole project as one file (A11.5): what a save holds, with the project's name. */
  downloadProject: function () {
    const content = DwenguinoBlockly.projectContent();
    if (!content) {
      return;
    }
    const name = DwenguinoBlockly.saver.name;
    DwenguinoBlockly.download(projectFileName(name), toProjectFile(content, name));
    DwenguinoBlockly.logger.recordEvent(DwenguinoBlockly.logger.createEvent(EVENT_NAMES.downloadClicked, { project: true }));
  },
  /**
   * Opens a file the user chose. What it is, is read from the file itself: a project, blocks, or
   * else code (a tab in the code view).
   */
  openFile: function (text, filename) {
    const project = parseProjectFile(text);
    if (project) {
      return DwenguinoBlockly.openProjectFile(project, filename);
    }
    const isProjectFile = (filename || "").toLowerCase().endsWith(PROJECT_FILE_EXTENSION);
    if (!isProjectFile && isXmlWithRoot(text, "xml")) {
      return DwenguinoBlockly.openBlocksFile(text, filename);
    }
    if (!isProjectFile && DwenguinoBlockly.currentProgrammingContext === "text") {
      return DwenguinoBlockly.textualEditor.getEditorPane().openTab(text, filename);
    }
    DwenguinoBlockly.showNotificationModal(DwengoUI.t("openFileFailedTitle"), DwengoUI.t("openFileFailed"));
  },
  /** A project file becomes a project of its own in this window; the project that was open stays where it is kept. */
  openProjectFile: function (project, filename) {
    const id = DwenguinoBlockly.drafts.add(project.content, project.name || nameFromFile(filename));
    if (!id) {
      DwenguinoBlockly.showSaveFailure("saveFailedBrowser");
      return;
    }
    DwenguinoBlockly.openDraft(id);
  },
  /**
   * A file with blocks becomes a project of its own (A11.3): it does not replace the project that
   * is open, unless that is still empty and kept nowhere.
   */
  openBlocksFile: function (xmlText, filename) {
    let xml;
    try {
      xml = Blockly.utils.xml.textToDom(xmlText);
    } catch (e) {
      DwenguinoBlockly.showNotificationModal(DwengoUI.t("openFileFailedTitle"), DwengoUI.t("openFileFailed"));
      return;
    }
    const saver = DwenguinoBlockly.saver;
    const fileBoard = xml.getAttribute("board");
    // The project is called after the file.
    const name = nameFromFile(filename);
    if (saver.target === "browser" && !saver.readDraft() && !saver.hasUnsavedChanges) {
      if (isBoardKey(fileBoard)) {
        DwenguinoBlockly.setCurrentBoard(fileBoard, true);
      }
      DwenguinoBlockly.restoreFromXml(xml);
      if (name && !saver.name) {
        saver.name = name;
        DwenguinoBlockly.renderProjectBar();
      }
      DwenguinoBlockly.markUnsaved();
      return;
    }
    const id = DwenguinoBlockly.drafts.add({
      blocklyXml: xmlText,
      view: "blocks",
      scenario: DwenguinoBlockly.simulationEnvironment.getScenarioName(),
      board: isBoardKey(fileBoard) ? fileBoard : DwenguinoBlockly.currentBoard,
      socialRobotXml: "",
      cppCode: [],
    }, name);
    if (!id) {
      DwenguinoBlockly.showSaveFailure("saveFailedBrowser");
      return;
    }
    DwenguinoBlockly.openDraft(id);
  },
  /**
   * After the page has opened its project. A project from the account: warns when another window
   * has it open too. A draft: a duplicated tab goes on with a copy of it, a user who just logged in
   * is asked once whether the draft should go to the account, and a new window offers the projects
   * that this browser keeps.
   */
  afterProjectOpened: async function () {
    const drafts = DwenguinoBlockly.drafts;
    const saver = DwenguinoBlockly.saver;
    if (saver.target === "account" && await openInAnotherWindow(navigator.locks, globalSettings.savedProgramUUID)) {
      DwengoUI.warnOpenElsewhere(saver.name);
    }
    if (!drafts || saver.target !== "browser") {
      return;
    }
    await drafts.claim();
    const draft = drafts.current();
    if (draft) {
      if (saver.loggedIn && draft.owner === "" && !draft.offered) {
        drafts.markOffered();
        DwenguinoBlockly.saveProjectAsNew(false, true);
      }
      return;
    }
    if (DwenguinoBlockly.startedNew || drafts.source) {
      return; // "new project", or a link with its own blocks
    }
    const others = await drafts.listOthers();
    if (others.length > 0 && !saver.hasUnsavedChanges) {
      DwenguinoBlockly.chooseProject(others, true);
    }
  },
  /**
   * Shows the projects the user can open: the drafts of this browser and, when logged in, the
   * projects in the account. With offer: at the start of a new window, the drafts only.
   */
  chooseProject: async function (drafts, offer) {
    const choice = await DwengoUI.chooseProject({
      drafts: drafts.map((draft) => ({ id: draft.id, name: draft.name, updatedAt: draft.updatedAt })),
      loggedIn: DwenguinoBlockly.saver.loggedIn,
      currentUuid: globalSettings.savedProgramUUID || "",
      offer,
      deleteDraft: (id) => DwenguinoBlockly.drafts.remove(id),
    });
    if (choice && choice.draft) {
      DwenguinoBlockly.openDraft(choice.draft);
    } else if (choice && choice.uuid) {
      DwenguinoBlockly.leaveTo(`${globalSettings.hostname}/savedstates/open?uuid=${encodeURIComponent(choice.uuid)}&lang=${DwengoUI.getLanguage()}`);
    }
  },
  /** Lets the user choose another project, from this browser or from the account, for this window. */
  openProject: async function () {
    DwenguinoBlockly.chooseProject(await DwenguinoBlockly.drafts.listOthers(), false);
  },
  /** The work area with the editor and the simulator (dwengo-ide-layout). */
  getLayout: function () {
    return document.getElementById("db_main_content");
  },
  /**
   * Gives a header button its name: as tooltip, as accessible name and, in the menu of more
   * actions, as visible label.
   */
  setActionLabel: function (id, text) {
    const button = document.getElementById(id);
    if (!button) {
      return;
    }
    button.setAttribute("aria-label", text);
    const label = button.querySelector(".ide-action-label");
    if (label) {
      label.textContent = text;
    }
    let tooltip = document.querySelector(`vaadin-tooltip[for="${id}"]`);
    if (!tooltip) {
      tooltip = document.createElement("vaadin-tooltip");
      tooltip.setAttribute("for", id);
      button.after(tooltip);
    }
    tooltip.text = text;
  },
  /**
   * The menu of more actions: on narrow screens the less used buttons go into a panel that
   * the "more" button opens.
   */
  initHeaderMenu: function () {
    const more = document.getElementById("db_menu_item_more");
    const panel = document.getElementById("db_menu_secondary");
    if (!more || !panel) {
      return;
    }
    const setOpen = (open) => {
      panel.classList.toggle("open", open);
      more.setAttribute("aria-expanded", String(open));
    };
    more.addEventListener("click", () => setOpen(!panel.classList.contains("open")));
    // A chosen action closes the panel; a select keeps it open until a value is chosen.
    panel.addEventListener("click", (event) => {
      if (event.target.closest("vaadin-button")) {
        setOpen(false);
      }
    });
    panel.addEventListener("change", () => setOpen(false));
    document.addEventListener("click", (event) => {
      const path = event.composedPath();
      const inOverlay = path.some((el) => el.localName === "vaadin-select-overlay");
      if (!inOverlay && !path.includes(panel) && !path.includes(more)) {
        setOpen(false);
      }
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && panel.classList.contains("open")) {
        setOpen(false);
        more.focus();
      }
    });
  },
  initBoardSelector: function () {
    const boardSelect = document.getElementById("db_menu_item_board_selection");
    if (!boardSelect) {
      return;
    }

    DwenguinoBlockly.fillBoardSelector();

    boardSelect.addEventListener("change", () => {
      const chosen = boardSelect.value;
      if (chosen === DwenguinoBlockly.currentBoard) {
        return; // set by setCurrentBoard itself
      }
      DwenguinoBlockly.setCurrentBoard(chosen, true);
      // A board with a firmware of its own explains itself when the user chooses it (A18.3).
      if (BOARDS[chosen] && BOARDS[chosen].firmware) {
        DwenguinoBlockly.showBoardHelp(true);
      }
    });
    $("#db_menu_item_board_help").on("click", () => DwenguinoBlockly.showBoardHelp(false));

    DwenguinoBlockly.restoreBoardSelectionFromLocalStorage();
  },
  /**
   * The boards in the board list: the ones this site offers (a hidden one only with the server's
   * EXTRA_BOARDS), and the project's own board when it is a hidden one, so that it stays what it is.
   */
  fillBoardSelector: function () {
    const boardSelect = document.getElementById("db_menu_item_board_selection");
    if (!boardSelect) {
      return;
    }
    const extra = Array.isArray(globalSettings.extraBoards) ? globalSettings.extraBoards : [];
    boardSelect.items = Object.values(BOARDS)
      .filter((board) => isBoardOffered(board.key, extra) || board.key === DwenguinoBlockly.currentBoard)
      .map((board) => ({ label: board.label, value: board.key }));
  },
  /**
   * What the selected board needs the user to know (A18.3): for the board with MicroPython, what
   * it is and the firmware to put on it. `chosen`: the user just chose the board; the dialog then
   * offers "don't show this again" and stays away once that was ticked.
   */
  showBoardHelp: function (chosen) {
    const board = BOARDS[DwenguinoBlockly.currentBoard];
    if (!board || !board.firmware) {
      return;
    }
    const storageKey = "dwenguino_hide_board_help_" + board.key;
    if (chosen && window.localStorage && window.localStorage.getItem(storageKey)) {
      return;
    }
    DwengoUI.showPythonBoard({
      board: board.label,
      drive: board.uf2Drive,
      basepath: globalSettings.basepath,
      folder: board.firmware,
      onClosed: chosen ? (hide) => {
        if (hide && window.localStorage) {
          window.localStorage.setItem(storageKey, "1");
        }
      } : undefined,
    });
  },
  restoreBoardSelectionFromLocalStorage: function () {
    const savedBoard = window.localStorage.getItem("dwenguino_board_selection");
    if (savedBoard) {
      DwenguinoBlockly.setCurrentBoard(savedBoard, false);
    } else {
      DwenguinoBlockly.setCurrentBoard(DwenguinoBlockly.currentBoard, false);
    }
  },
  setCurrentBoard: function (boardKey, persist = true) {
    if (!isBoardKey(boardKey)) {
      boardKey = DEFAULT_BOARD;
    }
    DwenguinoBlockly.currentBoard = boardKey;
    const board = BOARDS[boardKey];
    const python = languageOf(boardKey) === "micropython";
    // A board with MicroPython has nothing to compile: its program goes to the board itself.
    DwenguinoBlockly.compilationPath = board.compilationRoute ? settings.hostname + board.compilationRoute : "";
    // Pins and simulation are those of the board itself: the Dwenguino V3 with Python is a
    // Dwenguino V3 (hardwareOf). Pin dropdowns and pin warnings follow it.
    if (window.DwenguinoPins) {
      window.DwenguinoPins.setBoard(hardwareOf(boardKey));
    }
    // The simulator simulates the selected board; a run on the other board stops.
    if (DwenguinoBlockly.simulationEnvironment) {
      DwenguinoBlockly.simulationEnvironment.setBoard(hardwareOf(boardKey));
    }

    // The code view follows the board's language: its examples, the name of a new file, and the
    // description of the firmware's package for its help (A18.6).
    DwenguinoBlockly.textualEditor.setProgramLanguage(python ? "python" : "cpp");
    if (board.firmware) {
      setPythonApiAddress(DwengoUI.firmware.firmwareUrl(globalSettings.basepath, board.firmware, "dwenguino_api.json"));
    }
    // Another board: the console of a board with MicroPython goes, and its port is let go.
    if (!python && DwenguinoBlockly._pythonUpload) {
      DwenguinoBlockly._pythonUpload.leave();
    }
    DwenguinoBlockly.placePythonConsole();

    const boardSelect = document.getElementById("db_menu_item_board_selection");
    if (boardSelect) {
      DwenguinoBlockly.fillBoardSelector(); // a hidden board that is the project's is in the list
      boardSelect.value = boardKey;
    }
    const help = document.getElementById("db_menu_item_board_help");
    if (help) {
      help.hidden = !board.firmware;
      DwenguinoBlockly.setActionLabel("db_menu_item_board_help", DwengoUI.t("boardHelp"));
    }

    const runLabel = document.querySelector("#db_menu_item_run .ide-run-label");
    if (runLabel) {
      runLabel.textContent = DwengoUI.t(python ? "uploadButton" : "compileButton");
    }
    DwenguinoBlockly.setActionLabel(
      "db_menu_item_run",
      `${DwengoUI.t(python ? "uploadToBoard" : "compileAndDownload")} (${board.label})`
    );

    if (persist && window.localStorage) {
      window.localStorage.setItem("dwenguino_board_selection", boardKey);
    }
  },
  getCompilationPath: function () {
    if (!DwenguinoBlockly.compilationPath) {
      DwenguinoBlockly.setCurrentBoard(DwenguinoBlockly.currentBoard, false);
    }
    return DwenguinoBlockly.compilationPath;
  },
  /** "Export" in the project menu: the blocks alone (blocks.xml), or in the code view the open code file. */
  downloadFileHandler: function () {
    let data = {};
    if (DwenguinoBlockly.currentProgrammingContext === "blocks") {
      var xml = Blockly.Xml.workspaceToDom(DwenguinoBlockly.workspace);
      var xmlCode = Blockly.Xml.domToText(xml);
      console.debug(xmlCode);
      localStorage.workspaceXml = xmlCode;
      // The file remembers its board; Blockly ignores the attribute.
      xml.setAttribute("board", DwenguinoBlockly.currentBoard);
      DwenguinoBlockly.download("blocks.xml", Blockly.Xml.domToText(xml));

      // Get javascript and python for current code
      let javascriptCode = "";
      let pythonCode = "";
      try {
        javascriptCode = Blockly.JavaScript.workspaceToCode(
          DwenguinoBlockly.workspace
        );
      } catch (error) {
        javascriptCode = "invalid code";
      }
      try {
        pythonCode = DwenguinoBlockly.pythonForLog();
      } catch (error) {
        pythonCode = "invalid code";
      }
      data = {
        xmlCode: xmlCode,
        javascriptCode: javascriptCode,
        pythonCode: pythonCode,
      };
    } else if (DwenguinoBlockly.currentProgrammingContext === "text") {
      let cCode = DwenguinoBlockly.textualEditor
        .getEditorPane()
        .getCurrentCode();
      let fileName = DwenguinoBlockly.textualEditor
        .getEditorPane()
        .getCurrentTabName();
      DwenguinoBlockly.textualEditor.getEditorPane().saveCurrentTab();
      DwenguinoBlockly.download(`${fileName}`, cCode);
      data = {
        cCode: cCode,
      };
    } else {
      return;
    }

    let event = DwenguinoBlockly.logger.createEvent(
      EVENT_NAMES.downloadClicked,
      data
    );
    DwenguinoBlockly.logger.recordEvent(event);
  },
  /** What a save holds of the project (see saved_state.types.ts); null while the page is opening. */
  projectContent: function () {
    const simulation = DwenguinoBlockly.simulationEnvironment;
    if (!simulation) {
      return null;
    }
    // The scenario that is shown; the one the project is at can still be loading.
    const shownScenario = simulation.getCurrentScenario();
    if (shownScenario && shownScenario.name === ScenarioNames.SOCIALROBOT) {
      DwenguinoBlockly.socialRobotXml = shownScenario.robotToXml();
    }
    return {
      blocklyXml: Blockly.Xml.domToText(Blockly.Xml.workspaceToDom(DwenguinoBlockly.workspace)),
      view: DwenguinoBlockly.currentProgrammingContext,
      scenario: simulation.getScenarioName(),
      board: DwenguinoBlockly.currentBoard,
      // The design also when another scenario is shown: a save without it would reset the robot.
      socialRobotXml: DwenguinoBlockly.socialRobotXml,
      // What the user set in each scenario, also in those that are not shown.
      scenarioSettings: simulation.getScenarioSettings(),
      // What the user built in each scenario, also in those that are not shown.
      scenarioDocuments: simulation.getScenarioDocuments(),
      // What is fixed stays fixed in every save, draft and file of the project.
      fixed: DwenguinoBlockly.fixed,
      // The automatic checks go along with the project (A15.16).
      checks: DwenguinoBlockly.checks,
      cppCode: DwenguinoBlockly.textualEditor.getEditorPane().getCurrentTabData()
        .map((tabInfo) => ({ filename: tabInfo.title, cppCode: tabInfo.code })),
    };
  },

  /** The project of a page that was given none: an empty program. */
  emptyState: function () {
    return {
      blocklyXml: '<xml xmlns="https://developers.google.com/blockly/xml"><block type="setup_loop_structure" id="{qm%,~{T;Qd1nDUTjZWn" x="100" y="100"/></xml>',
      name: "",
      uuid: "",
      view: "blocks",
      scenario: ScenarioNames.DEFAULT,
      board: "dwenguino",
      socialRobotXml: "",
      cppCode: [],
    };
  },
  loadState: function (state) {
    DwenguinoBlockly.socialRobotXml = state.socialRobotXml || "";
    if (!DwenguinoBlockly.socialRobotXml) {
      // The social robot scenario starts from the robot it kept in this tab: that of the project
      // that was open before. A project without a design starts without a robot.
      try {
        window.sessionStorage.removeItem("dwenguinoSocialRobot");
      } catch (e) {
        // No storage: nothing was kept.
      }
    }
    if (state.board) {
      DwenguinoBlockly.setCurrentBoard(state.board, true);
    } else {
      DwenguinoBlockly.restoreBoardSelectionFromLocalStorage();
    }
    let xml = state.blocklyXml ? Blockly.utils.xml.textToDom(state.blocklyXml) : Blockly.utils.xml.textToDom(`<xml xmlns="https://developers.google.com/blockly/xml"><block type="setup_loop_structure" id="{qm%,~{T;Qd1nDUTjZWn" x="100" y="100"/></xml>`);
    DwenguinoBlockly.restoreFromXml(xml);
    if (state.view === "blocks") {
      DwenguinoBlockly.switchToBlockly({saveState: false});
      DwenguinoBlockly.setTextualCodeToggle(false);
      DwenguinoBlockly.setOpenTextualEditorTabs(
        state.cppCode || []
      );
    } else if (state.view === "text") {
      DwenguinoBlockly.switchToTextualEditor({
        openTabsCode: state.cppCode,
        closeCurrentTabs: true
      });
      DwenguinoBlockly.setTextualCodeToggle(true);
    }
    // A tab whose code is what the loaded blocks generate is reused when the student switches to code.
    DwenguinoBlockly.textualEditor
      .getEditorPane()
      .markGeneratedCode(DwenguinoBlockly.generatedCode());
    DwenguinoBlockly.simulationEnvironment.applyScenarioSettings(state.scenarioSettings);
    DwenguinoBlockly.simulationEnvironment.applyScenarioDocuments(state.scenarioDocuments);
    // The social robot gets the project's design when it is shown: see syncSocialRobot. A name
    // that is no scenario (any more) gives the plain board.
    DwenguinoBlockly.simulationEnvironment.setCurrentScenario(state.scenario || ScenarioNames.DEFAULT);
    DwenguinoBlockly.fixed = validFixedParts(state.fixed);
    DwenguinoBlockly.checks = validChecks(state.checks);
    DwenguinoBlockly.applyFixed();
  },
  /**
   * Shows what is fixed in the project as fixed (A15.6). The blocks need nothing here: the fixed
   * ones say so themselves in the project's XML, and Blockly keeps to that.
   */
  applyFixed: function () {
    const has = (part) => !!DwenguinoBlockly.fixed && DwenguinoBlockly.fixed.parts.includes(part);
    const hidden = (DwenguinoBlockly.fixed && DwenguinoBlockly.fixed.hidden) || null;
    DwenguinoBlockly.simulationEnvironment.setFixed({ circuit: has("circuit"), scenario: has("scenario"), hidden: hidden ? hidden.breadboard : [] });
    DwenguinoBlockly.refreshToolbox();
    DwenguinoBlockly.textualEditor.getEditorPane().setFixed(has("code"));
    const boardSelect = document.getElementById("db_menu_item_board_selection");
    if (boardSelect) {
      boardSelect.readonly = has("board");
    }
    DwenguinoBlockly.renderProjectBar();
  },
  /**
   * Gives Blockly the toolbox of the scenario (the page's #toolbox, filled from its file) without
   * what the project does not offer (the lesson toolbox, A15.7).
   */
  refreshToolbox: function () {
    const toolbox = document.getElementById("toolbox");
    if (!toolbox || !DwenguinoBlockly.workspace || toolbox.children.length === 0) {
      return; // the scenario's file is still on its way: it comes here when it is there
    }
    DwenguinoBlockly.workspace.updateToolbox(lessonToolbox(toolbox, DwenguinoBlockly.fixed && DwenguinoBlockly.fixed.hidden));
  },
  /** What a lesson can choose from (A15.7): the categories of the toolbox with their blocks as read on them, and the scenario's parts. */
  lessonChoices: function () {
    const toolbox = document.getElementById("toolbox");
    const reading = new Blockly.Workspace();
    const label = (type) => {
      try {
        // A block as its text, with a gap where a value goes.
        return reading.newBlock(type).toString().replace(/\s\*(?=\s)/g, "").replace(/\s*\?\s*/g, " … ").replace(/\s+/g, " ").replace(/^ … | … $/g, "").trim() || type;
      } catch (e) {
        return type;
      }
    };
    Blockly.Events.disable();
    try {
      return {
        categories: (toolbox ? toolboxCategories(toolbox) : []).map((category) => ({
          id: category.id,
          name: category.name,
          blocks: category.blocks.map((type) => ({ type, label: label(type) })),
        })),
        parts: DwenguinoBlockly.simulationEnvironment.getPalette(),
      };
    } finally {
      Blockly.Events.enable();
      reading.dispose();
    }
  },
  /** "Make everything editable": takes away what a starter project fixed, when its maker allowed that. */
  unlockProject: async function () {
    if (!DwenguinoBlockly.fixed || !DwenguinoBlockly.fixed.unlockable) {
      return;
    }
    const answer = await DwengoUI.showDialog({
      id: "unlock-dialog",
      title: DwengoUI.t("unlockTitle"),
      width: "28rem",
      body: DwengoUI.t("unlockText"),
      buttons: [
        { label: DwengoUI.t("unlockCancel"), value: "cancel", theme: "tertiary" },
        { label: DwengoUI.t("unlockConfirm"), value: "unlock", theme: "primary" },
      ],
    }).closed;
    if (answer !== "unlock") {
      return;
    }
    DwenguinoBlockly.fixed = null;
    Blockly.Events.disable();
    try {
      DwenguinoBlockly.workspace.getAllBlocks(false).forEach((block) => {
        block.setDeletable(true);
        block.setMovable(true);
        block.setEditable(true);
      });
    } finally {
      Blockly.Events.enable();
    }
    DwenguinoBlockly.applyFixed();
    DwenguinoBlockly.markUnsaved();
  },


  loadStateHandler: function () {
    const saver = DwenguinoBlockly.saver;
    const draft = saver.target === "browser" ? saver.readDraft() : null;
    if (draft) {
      // This window's draft, also on the page of a link it was started from.
      DwenguinoBlockly.openedDraft = true;
      saver.name = draft.name || "";
      DwenguinoBlockly.renderProjectBar();
      DwenguinoBlockly.loadState(draft);
    } else {
      // A project from an account, the code of a link, or an empty project.
      DwenguinoBlockly.loadState(globalSettings.editorState || DwenguinoBlockly.emptyState());
    }
  },

  restoreFromXml: function (xml) {
    DwenguinoBlockly.workspace.clear();
    Blockly.Xml.domToWorkspace(xml, DwenguinoBlockly.workspace);
    var count = DwenguinoBlockly.workspace.getAllBlocks().length;
    var data = {
      xmlCode: Blockly.Xml.domToText(xml),
    };
    let eventToRecord = DwenguinoBlockly.logger.createEvent(
      EVENT_NAMES.uploadClicked,
      data
    );
    DwenguinoBlockly.logger.recordEvent(eventToRecord);
  },

  getCodeForCurrentContext: function () {
    if (DwenguinoBlockly.currentProgrammingContext === "blocks") {
      return Blockly.Arduino.workspaceToCode(DwenguinoBlockly.workspace);
    } else if (DwenguinoBlockly.currentProgrammingContext === "text") {
      return DwenguinoBlockly.textualEditor.getEditorPane().getCurrentCode();
    } else {
      return "";
    }
  },

  getFilenameForCurrentContext: function () {
    // .dw for the Dwenguino, .uf2 for the boards with a UF2 bootloader
    let compiledFilenameExtension = BOARDS[DwenguinoBlockly.currentBoard].fileExtension;
    if (DwenguinoBlockly.currentProgrammingContext === "blocks") {
      return "program" + compiledFilenameExtension;
    } else if (DwenguinoBlockly.currentProgrammingContext === "text") {
      let tabname = `${DwenguinoBlockly.textualEditor
        .getEditorPane()
        .getCurrentTabName()}`;
      if (tabname.includes(".")) {
        let extRegex = /^(.*)\.(.*)$/;
        tabname = tabname.match(extRegex)[1];
      }
      return `${tabname}` + compiledFilenameExtension;
    } else {
      return "";
    }
  },

  download: function (filename, text) {
    FileIOController.download(filename, text);
  },

  toggleSimulator: function () {
    const open = !DwenguinoBlockly.simButtonStateClicked;
    if (!open && DwenguinoBlockly.simulationEnvironment) {
      DwenguinoBlockly.simulationEnvironment.stop();
    }
    const layout = DwenguinoBlockly.getLayout();
    layout.simulatorOpen = open;
    if (!open) {
      layout.showPane("blocks");
    }
    document.getElementById("db_menu_item_simulator").setAttribute("aria-pressed", String(open));
    DwenguinoBlockly.simButtonStateClicked = open;
    DwenguinoBlockly.simulatorState = open ? "on" : "off";
    var data = {
      simulatorState: DwenguinoBlockly.simulatorState,
    };
    let eventToRecord = DwenguinoBlockly.logger.createEvent(
      EVENT_NAMES.simButtonStateClicked,
      data
    );
    DwenguinoBlockly.logger.recordEvent(eventToRecord);
  },

  downloadDwenguinoBinaryHandler: function (code, localfilename = "") {
    DwenguinoBlockly.downloadDwenguinoBinaryHandlerAjax(code, localfilename);
  },

  downloadBlobToFile: function (blob, filename) {
    let compilationSuccessMessage =
      "Compilation successful.\nDownloading file...";
    DwenguinoBlockly.textualEditor
      .getErrorLog()
      .setContent(compilationSuccessMessage);
    if (typeof window.navigator.msSaveBlob !== "undefined") {
      // IE workaround for "HTML7007: One or more blob URLs were revoked by closing the blob for which they were created. These URLs will no longer resolve as the data backing the URL has been freed."
      window.navigator.msSaveBlob(blob, filename);
    } else {
      var URL = window.URL || window.webkitURL;
      var downloadUrl = URL.createObjectURL(blob);
      var downloadLink = null;

      if (filename) {
        // use HTML5 a[download] attribute to specify filename
        downloadLink = document.createElement("a");
        // safari doesn't support this yet
        if (typeof downloadLink.download === "undefined") {
          window.location.href = downloadUrl;
        } else {
          downloadLink.href = downloadUrl;
          downloadLink.download = filename;
          document.body.appendChild(downloadLink);
          downloadLink.click();
        }
      } else {
        window.location.href = downloadUrl;
      }
      setTimeout(function () {
        if (downloadLink && downloadLink.parentNode) {
          downloadLink.parentNode.removeChild(downloadLink);
        }
        URL.revokeObjectURL(downloadUrl);
      }, 2000); // cleanup after the browser has time to start the download
    }
  },

  setBlobContentToErrorWindow: function (blob) {
    blob.text().then((text) => {
      let errorInfo = JSON.parse(text);
      if (DwenguinoBlockly.currentProgrammingContext == "text") {
        // In the Output, with a button per line, and as squiggles in the editor (A9.6).
        DwenguinoBlockly.textualEditor.showCompileErrors(errorInfo.trace, (key) =>
          DwengoUI.t("compileErrors." + key)
        );
      } else {
        DwenguinoBlockly.showModalErrorDialog(errorInfo);
      }
    });
  },

  downloadDwenguinoBinaryHandlerAjax: function (code, localfilename = "") {
    DwenguinoBlockly.disableRunButton();
    if (DwenguinoBlockly.currentProgrammingContext == "text") {
      DwenguinoBlockly.textualEditor.startCompile(code);
    }
    let url = DwenguinoBlockly.getCompilationPath(); // + "?code=" + encodeURIComponent(code);
    let res = "success";
    try {
      $.ajax({
        type: "POST",
        url: url,
        data: { code: code },
        xhrFields: {
          responseType: "blob",
        },
        success: function (blob, status, xhr) {
          // check for a filename
          var filename = "";
          var disposition = xhr.getResponseHeader("Content-Disposition");
          if (disposition && disposition.indexOf("attachment") !== -1) {
            var filenameRegex = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/;
            var matches = filenameRegex.exec(disposition);
            if (matches != null && matches[1])
              filename = matches[1].replace(/['"]/g, "");
          }
          if (filename === "error.log") {
            DwenguinoBlockly.setBlobContentToErrorWindow(blob);
          } else {
            if (localfilename !== "") {
              filename = localfilename;
            }
            DwenguinoBlockly.downloadBlobToFile(blob, filename);
            if (filename.endsWith(".uf2")) {
              DwenguinoBlockly.showUf2Instructions(filename);
            }
          }
          // To here

          DwenguinoBlockly.resetRunButton();
        },
        error: function (err, textStatus, errorThrown) {
          DwenguinoBlockly.resetRunButton();
        },
      });
    } catch (e) {
      console.error(e);
    }
  },

  showModalErrorDialog: function (error) {
    const translate = DwengoUI.t;
    const timedOut = error.message && error.message.signal === "SIGTERM";
    // What the compiler complains about, in words a student understands.
    const explained = timedOut ? null : DwenguinoBlockly.renderCompileErrors(error.trace);
    const body = document.createElement("div");
    body.className = "compile-error-dialog";
    if (explained) {
      body.append(explained);
    } else {
      const message = document.createElement("p");
      message.className = "compile-error-dialog__message";
      message.textContent = translate("compileError");
      body.append(message);
    }
    // The compiler's own output, one click away. It contains the program's code: text, never HTML.
    const details = document.createElement("details");
    details.className = "compile-error-dialog__output";
    const summary = document.createElement("summary");
    summary.textContent = translate("compileErrors.showOutput");
    const output = document.createElement("pre");
    output.textContent = timedOut ? "Operation timed out" : error.trace;
    details.append(summary, output);
    body.append(details);
    window.DwengoUI.showDialog({
      id: "errorModal",
      title: explained ? translate("compileErrors.title") : DwenguinoBlockly.plainText(translate("downloadError")),
      body,
      width: "44rem",
    });
  },
  /** Text of a message that may contain HTML (some translations do), for places that show text. */
  plainText: function (html) {
    const element = document.createElement("div");
    element.innerHTML = html;
    return element.textContent.trim();
  },
  /** The compiler output explained, or null when there is no error to explain. */
  renderCompileErrors: function (trace) {
    return renderCompileErrors(trace, (key) =>
      DwengoUI.t("compileErrors." + key)
    );
  },

  /**
   * Shows a message in a dialog.
   * @param {string} title Text, or a translation that contains HTML (only its text is shown)
   * @param {string|Node} message HTML from the translations, or a node
   * @return the dialog (see dashboards/js/src/components/util/dialog.ts)
   */
  showNotificationModal: function (title, message) {
    let body = message;
    if (typeof message === "string") {
      body = document.createElement("div");
      body.innerHTML = message; // translations only, never user input
    }
    return window.DwengoUI.showDialog({
      id: "notificationModal",
      title: DwenguinoBlockly.plainText(title),
      body,
      width: "36rem",
    });
  },

  /**
   * Explains how to copy a downloaded .uf2 file onto the selected board.
   * Each board's steps can be switched off with "Don't show this again".
   */
  showUf2Instructions: function (filename) {
    const board = BOARDS[DwenguinoBlockly.currentBoard];
    if (!board.uf2Drive) {
      return;
    }
    const storageKey = "dwenguino_hide_uf2_help_" + board.key;
    if (window.localStorage && window.localStorage.getItem(storageKey)) {
      return;
    }
    const translate = DwengoUI.t;
    const escape = (text) => $("<div>").text(text).html();
    const bootStepKey = board.key === BOARDS.halberd.key ? "uf2StepBootHalberd" : "uf2StepBootDwenguinoV3";
    const steps = [
      translate("uf2StepConnect").replace("%1", board.label),
      translate(bootStepKey),
      translate("uf2StepDrive").replace("%1", board.uf2Drive),
      translate("uf2StepCopy").replace("%1", filename),
    ];
    const message =
      "<ol>" + steps.map((step) => "<li>" + escape(step) + "</li>").join("") + "</ol>" +
      '<label class="dialog-checkbox"><input type="checkbox" id="uf2_help_hide"> ' + escape(translate("uf2HelpDontShowAgain")) + "</label>";
    const body = document.createElement("div");
    body.innerHTML = message;
    DwenguinoBlockly.showNotificationModal(translate("uf2HelpTitle"), body).closed.then(() => {
      if (body.querySelector("#uf2_help_hide").checked && window.localStorage) {
        window.localStorage.setItem(storageKey, "1");
      }
    });
  },

  /**
   * The run button on a board with MicroPython (A18.4): the program goes to the board over USB as
   * its main.py and starts there; the console at the bottom of the editor shows how that goes and
   * what the program prints. In the block view it is the program the blocks give (A18.5), in the
   * code view the file that is shown.
   */
  uploadPythonProgram: function () {
    if (DwenguinoBlockly.currentProgrammingContext !== "text") {
      const missing = DwenguinoBlockly.blocksWithoutPython();
      if (missing.length) {
        const list = document.createElement("div");
        list.append(Object.assign(document.createElement("p"), { textContent: DwengoUI.t("uploadBlocksMissing") }));
        const items = document.createElement("ul");
        missing.forEach((name) => items.append(Object.assign(document.createElement("li"), { textContent: name })));
        list.append(items);
        DwenguinoBlockly.showNotificationModal(DwengoUI.t("uploadBlocksMissingTitle"), list);
        return;
      }
      DwenguinoBlockly.pythonUpload().upload(Blockly.MicroPython.workspaceToCode(DwenguinoBlockly.workspace), false);
      return;
    }
    const pane = DwenguinoBlockly.textualEditor.getEditorPane();
    const code = pane.getCurrentCode();
    // A file is Python by its name (A18.6); one from the time the project had another board holds C++.
    if (languageOfFile(pane.getCurrentTabName()) !== "python") {
      DwenguinoBlockly.showNotificationModal(DwengoUI.t("uploadNotPythonTitle"), DwengoUI.t("uploadNotPython"));
      return;
    }
    DwenguinoBlockly.textualEditor.startCompile(code); // the file an error's line is marked in
    document.getElementById("db_code_pane").revealPanel("board");
    DwenguinoBlockly.pythonUpload().upload(code, true);
  },
  /**
   * The blocks of the program that have no MicroPython (A18.5), each kind once, as the text on the
   * block: such a program cannot go to a board with MicroPython.
   */
  blocksWithoutPython: function () {
    const workspace = DwenguinoBlockly.workspace;
    return Blockly.MicroPython.unsupportedBlocks(workspace).map((type) => {
      const block = workspace.getBlocksByType(type, false)[0];
      return block ? block.toString(60) : type;
    });
  },
  /**
   * The program the blocks give for the selected board, as the code view shows it: C++, or
   * MicroPython for a board that runs it. With a block that has no MicroPython, the text says so.
   */
  generatedCode: function () {
    if (languageOf(DwenguinoBlockly.currentBoard) !== "micropython") {
      return Blockly.Arduino.workspaceToCode(DwenguinoBlockly.workspace);
    }
    const missing = DwenguinoBlockly.blocksWithoutPython();
    if (missing.length) {
      return ["# " + DwengoUI.t("uploadBlocksMissing")].concat(missing.map((name) => "#   " + name)).join("\n") + "\n";
    }
    return Blockly.MicroPython.workspaceToCode(DwenguinoBlockly.workspace);
  },
  /**
   * The program as text for the activity logs' pythonCode: on a board with MicroPython the real
   * program (decided 21 December, A18.5), on the other boards the logs' own text, as before.
   */
  pythonForLog: function () {
    if (languageOf(DwenguinoBlockly.currentBoard) === "micropython") {
      return Blockly.MicroPython.workspaceToCode(DwenguinoBlockly.workspace);
    }
    return Blockly.Python.workspaceToCode(DwenguinoBlockly.workspace);
  },
  /**
   * Where the console of a board with MicroPython is: in the code view it is the tab "Board" of the
   * panel under the editor, next to the Output and the serial monitor; in the block view, which has
   * no such panel, it lies over the bottom of the blocks while it is open.
   */
  placePythonConsole: function () {
    const view = document.getElementById("db_python_console");
    const pane = document.getElementById("db_code_pane");
    if (!view || !pane) {
      return;
    }
    const python = languageOf(DwenguinoBlockly.currentBoard) === "micropython";
    const docked = python && DwenguinoBlockly.currentProgrammingContext === "text";
    pane.boardPanel = python;
    if (docked && view.parentElement !== pane) {
      view.slot = "board";
      view.docked = true;
      pane.append(view);
    } else if (!docked && view.parentElement === pane) {
      view.removeAttribute("slot");
      view.docked = false;
      document.getElementById("db_blockly").append(view);
    }
  },
  /** The upload to a board with MicroPython and its console; made when first used. */
  pythonUpload: function () {
    if (!DwenguinoBlockly._pythonUpload) {
      DwenguinoBlockly._pythonUpload = createPythonUpload({
        console: document.getElementById("db_python_console"),
        board: () => BOARDS[DwenguinoBlockly.currentBoard],
        basepath: globalSettings.basepath,
        firmware: DwengoUI.firmware,
        showHelp: () => DwenguinoBlockly.showBoardHelp(false),
        showLine: (line) => {
          if (DwenguinoBlockly.currentProgrammingContext === "text") {
            DwenguinoBlockly.textualEditor.goToLine(line);
          }
        },
        showError: (line, message) => DwenguinoBlockly.textualEditor.showProgramError(line, message),
      });
    }
    return DwenguinoBlockly._pythonUpload;
  },

  disableRunButton: function () {
    $("#db_menu_item_run").off("click");
    $("#db_menu_item_run").prop("disabled", true);
    $("#db_menu_item_loading_gear").css("display", "");
    $("#db_menu_item_run").hide();
  },

  resetRunButton: function () {
    $("#db_menu_item_run").click(function () {
      if (languageOf(DwenguinoBlockly.currentBoard) === "micropython") {
        DwenguinoBlockly.uploadPythonProgram();
        return;
      }
      Blockly.Arduino.emptySetup();
      var code = DwenguinoBlockly.getCodeForCurrentContext();
      let filename = DwenguinoBlockly.getFilenameForCurrentContext();
      DwenguinoBlockly.downloadDwenguinoBinaryHandler(code, filename);
    });

    $("#db_menu_item_run").prop("disabled", false);
    $("#db_menu_item_loading_gear").hide();
    $("#db_menu_item_run").show();

    //$("#db_menu_item_dwengo_robot_teacher_image").css({padding: "10px", maxHeight: "100%", float: "right"});
    //$("#db_menu_item_dwengo_robot_teacher_image").attr("src", DwenguinoBlockly.basepath + "DwenguinoIDE/img/dwengo_robot_plain.svg");
  },

  prevWorkspaceXml: "",
  /**
   *   Take a snapshot of the current timestamp, simulatorstate, selectedDifficulty, activeTutorial and blocks in the workspace.
   */
  takeSnapshotOfWorkspace: function () {
    // Get xml for current code
    let xml = Blockly.Xml.workspaceToDom(DwenguinoBlockly.workspace);
    let xmlCode = Blockly.Xml.domToText(xml);
    if (xmlCode != DwenguinoBlockly.prevWorkspaceXml) {
      // Get javascript and python for current code
      let javascriptCode = "";
      let pythonCode = "";
      let cCode = "";
      try {
        javascriptCode = Blockly.JavaScript.workspaceToCode(
          DwenguinoBlockly.workspace
        );
      } catch (error) {
        javascriptCode = "invalid code";
      }
      try {
        pythonCode = DwenguinoBlockly.pythonForLog();
      } catch (error) {
        pythonCode = "invalid code";
      }
      try {
        cCode = Blockly.Arduino.workspaceToCode(DwenguinoBlockly.workspace);
      } catch (error) {
        cCode = "invalid code";
      }
      let data = {
        xmlCode: xmlCode,
        javascriptCode: javascriptCode,
        pythonCode: pythonCode,
        cCode: cCode,
      };
      DwenguinoBlockly.prevWorkspaceXml = xmlCode;
      let eventToRecord = this.logger.createEvent(
        EVENT_NAMES.changedWorkspace,
        data
      );
      DwenguinoBlockly.logger.recordEvent(eventToRecord);
      DwenguinoBlockly.markUnsaved();
    }
  },

  /**
   *   Log the code changes of the user
   *   @param {type} event
   */
  logCodeChange: function (event) {
    DwenguinoBlockly.takeSnapshotOfWorkspace();
  },

  previouslyRenderedCode: null,

  /**
   * Populate the db_blockly div with content generated from the blocks. This method highlights the Arduino C++ code that
   * has recently changed.
   */
  renderCode: function () {
    DwenguinoBlockly.logCodeChange(); // Log code change if code has changed

    Blockly.Arduino.emptySetup();
    let code = Blockly.Arduino.workspaceToCode(DwenguinoBlockly.workspace);
  },

  highlightModifiedCode(code) {
    let diff = JsDiff.diffWords(DwenguinoBlockly.previouslyRenderedCode, code);
    let resultStringArray = [];
    for (let i = 0; i < diff.length; i++) {
      if (!diff[i].removed) {
        let escapedCode = diff[i].value
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
        if (diff[i].added) {
          resultStringArray.push(
            '<span class="code_highlight_new">' + escapedCode + "</span>"
          );
        } else {
          resultStringArray.push(escapedCode);
        }
      }
    }
    return resultStringArray;
  },

  loadFileXmlIntoWorkspace: function (xml_content) {
    // Files saved with a board switch to that board (before loading, so the
    // pin warnings are for the right board).
    try {
      const board = Blockly.utils.xml.textToDom(xml_content).getAttribute("board");
      if (isBoardKey(board)) {
        DwenguinoBlockly.setCurrentBoard(board, true);
      }
    } catch (e) {
      // Not valid XML: setWorkspaceBlockFromXml reports it.
    }
    DwenguinoBlockly.setWorkspaceBlockFromXml(xml_content);
  },

  /** Lets Blockly fit its pane again; blocklyDiv itself fills #db_blockly through CSS. */
  onresize: function () {
    if (DwenguinoBlockly.workspace) {
      Blockly.svgResize(DwenguinoBlockly.workspace);
    }
  },

  injectBlockly: function () {
    var blocklyDiv = document.getElementById("blocklyDiv");
    let workspace = Blockly.inject(blocklyDiv, {
      ...Blockly.dwengoInjectOptions,
      toolbox: document.getElementById("toolbox"),
      media: DwenguinoBlockly.basepath + "DwenguinoIDE/js/dist/blockly/media/",
      // A little smaller on phones, so more of the program fits.
      zoom: { controls: true, wheel: true, startScale: window.innerWidth < 600 ? 0.8 : 1 },
      undo: true,
    });
    if (window.DwenguinoPins) {
      window.DwenguinoPins.attach(workspace);
    }
    Blockly.svgResize(workspace);
    workspace.addChangeListener(DwenguinoBlockly.renderCode);

    // Init the callback for the dynamic creation of the toolbox
    /**
     * Construct the blocks required by the flyout for the colours category.
     * @param {!Blockly.Workspace} workspace The workspace this flyout is for.
     * @return {!Array.<!Element>} Array of XML block elements.
     */
    var variablesFlyoutCallback = function () {
      var variables = workspace.getVariableMap().getAllVariables();
      var block_texts = [];
      //block_texts.push('<button text="' + MSG['createVar'] + '" callbackKey="createVariableCallback"></button>')
      block_texts.push('<block type="variables_declare_set_int"></block>');
      block_texts.push('<block type="variables_get_int"></block>');
      block_texts.push('<block type="variables_declare_set_string"></block>');
      block_texts.push('<block type="variables_get_string"></block>');

      for (var i = 0; i < variables.length; i++) {
        var type = "_int";
        if (variables[i].getType() == "Number") {
          type = "_int";
        } else if (variables[i].getType() == "String") {
          type = "_string";
        } else {
          type = "";
        }

        var blockXml =
          '<block type="variables_get' + type + '"><field name="VAR" id="';
        blockXml = blockXml + variables[i].getId() + '" variabletype="';
        blockXml = blockXml + variables[i].getType() + '">';
        blockXml = blockXml + variables[i].getName() + "</field></block>";
        block_texts.push(blockXml);
      }
      var blocks = [];
      for (var i = 0; i < block_texts.length; i++) {
        blocks.push(Blockly.utils.xml.textToDom(block_texts[i]));
      }
      return blocks;
    };

    var createVariableCallback = function (btn) {
      //console.log("Creating new variable");
    };

    workspace.registerButtonCallback(
      "createVariableCallback",
      createVariableCallback
    );

    workspace.registerToolboxCategoryCallback(
      "DWB_VARIABLES",
      variablesFlyoutCallback
    );

    // Blockly's own Functions flyout gives the callers as JSON, which Dwengo's procedure blocks
    // cannot read; this one gives XML, as Blockly 3 did (blockly/blocks/procedures.js).
    workspace.registerToolboxCategoryCallback(
      "PROCEDURE",
      Blockly.Constants.Procedures.flyoutCategory
    );

    var arraysFlyoutCallback = function () {
      var variables = workspace.getVariableMap().getAllVariables();
      var block_texts = [];
      block_texts.push('<block type="array_create"><value name="SIZE"><block type="char_type"><field name="BITMASK">5</field></block></value></block>');
      block_texts.push('<block type="array_set_index"><value name="INDEX"><block type="char_type"><field name="BITMASK">0</field></block></value></block>');
      block_texts.push('<block type="array_get_index"><value name="INDEX"><block type="char_type"><field name="BITMASK">0</field></block></value></block>');
      block_texts.push('<block type="array_length"></block>');

      for (var i = 0; i < variables.length; i++) {
        if (variables[i].getType() == "Array") {
          var blockXml = '<block type="array_get_index"><field name="VAR" id="'
            + variables[i].getId() + '" variabletype="Array">'
            + variables[i].getName() + '</field>'
            + '<value name="INDEX"><block type="char_type"><field name="BITMASK">0</field></block></value></block>';
          block_texts.push(blockXml);
        }
      }
      var blocks = [];
      for (var i = 0; i < block_texts.length; i++) {
        blocks.push(Blockly.utils.xml.textToDom(block_texts[i]));
      }
      return blocks;
    };

    workspace.registerToolboxCategoryCallback(
      "DWB_ARRAYS",
      arraysFlyoutCallback
    );

    return workspace;
  },

  changeLanguage: function () {
    // Store the blocks for the duration of the reload.
    // This should be skipped for the index page, which has no blocks and does
    // not load Blockly.
    // Also store the recoring up till now.
    // MSIE 11 does not support sessionStorage on file:// URLs.
    if (typeof Blockly !== "undefined" && window.sessionStorage) {
      var xml = Blockly.Xml.workspaceToDom(DwenguinoBlockly.workspace);
      var text = Blockly.Xml.domToText(xml);
      window.sessionStorage.loadOnceBlocks = text;
      window.sessionStorage.loadOnceRecording = DwenguinoBlockly.recording;
      window.sessionStorage.loadOnceSessionId = DwenguinoBlockly.sessionId;
    }

    var languageMenu = document.getElementById(
      "db_menu_item_language_selection"
    );
    let newLang = encodeURIComponent(languageMenu.value);
    var search = window.location.search;
    if (search.length <= 1) {
      search = "?lang=" + newLang;
    } else if (search.match(/[?&]lang=[^&]*/)) {
      search = search.replace(/([?&]lang=)[^&]*/, "$1" + newLang);
    } else {
      search = search.replace(/\?/, "?lang=" + newLang + "&");
    }

    window.location =
      window.location.protocol +
      "//" +
      window.location.host +
      window.location.pathname +
      search;
  },

  /**
   * User's language (e.g. "en").
   * @type {string}
   */
  LANG: DwengoUI.getLanguage(),

  isRtl: function () {
    return false;
  },

  /**
   * Initialize the page language.
   */
  initLanguage: function () {
    // Set the HTML's language and direction.
    var rtl = DwenguinoBlockly.isRtl();
    document.dir = rtl ? "rtl" : "ltr";
    document.head.parentElement.setAttribute("lang", DwenguinoBlockly.LANG);

    // Sort languages alphabetically, by their own names ('Deutsch', 'English', 'Ελληνικά', ...).
    var languages = Object.entries(DwengoUI.languages).map(([lang, name]) => [name, lang]);
    languages.sort((a, b) => a[0].localeCompare(b[0]));
    // Populate the language selection menu.
    var languageMenu = document.getElementById(
      "db_menu_item_language_selection"
    );
    languageMenu.items = languages.map(([label, value]) => ({ label, value }));
    languageMenu.value = DwenguinoBlockly.LANG;
    languageMenu.addEventListener("change", DwenguinoBlockly.changeLanguage);
  },

  /**
   * The XML of the blocks a create or delete event is about, for the log. Blockly 3 put that XML
   * in the event; Blockly 12 and later give JSON. A created block is still on the workspace; a
   * deleted one is rebuilt from its JSON on a scratch workspace. If that fails, the JSON is logged.
   */
  eventBlockXml: function (json, blockId) {
    var live = blockId && DwenguinoBlockly.workspace.getBlockById(blockId);
    if (live) {
      return Blockly.Xml.domToText(Blockly.Xml.blockToDomWithXY(live));
    }
    var scratch = new Blockly.Workspace();
    try {
      DwenguinoBlockly.workspace.getVariableMap().getAllVariables().forEach(function (variable) {
        scratch.getVariableMap().createVariable(variable.getName(), variable.getType(), variable.getId());
      });
      var block = Blockly.serialization.blocks.append(json, scratch, { recordUndo: false });
      return Blockly.Xml.domToText(Blockly.Xml.blockToDomWithXY(block));
    } catch (error) {
      return JSON.stringify(json);
    } finally {
      scratch.dispose();
    }
  },

  /**
   * The element, old and new value that Blockly 3's single UI event had, for the log
   * (EVENT_NAMES.blocklyUI). Blockly 12 and later have a type per UI event. Returns null for UI
   * events Blockly 3 did not have, such as scrolling, which would flood the log.
   */
  uiEventData: function (event) {
    switch (event.type) {
      case Blockly.Events.SELECTED:
        return { element: "selected", oldValue: event.oldElementId, newValue: event.newElementId };
      case Blockly.Events.CLICK:
        return { element: "click", oldValue: null, newValue: event.targetType };
      case Blockly.Events.TOOLBOX_ITEM_SELECT:
        return { element: "category", oldValue: event.oldItem, newValue: event.newItem };
      case Blockly.Events.BUBBLE_OPEN:
        return { element: event.bubbleType + "Open", oldValue: !event.isOpen, newValue: event.isOpen };
      case Blockly.Events.TRASHCAN_OPEN:
        return { element: "trashcanOpen", oldValue: !event.isOpen, newValue: event.isOpen };
      case Blockly.Events.BLOCK_DRAG:
        return { element: event.isStart ? "dragStart" : "dragStop", oldValue: null, newValue: event.blockId };
      default:
        return null;
    }
  },

  doTranslation: function () {
    // Inject language strings.
    if (!document.getElementById("db_project_bar")) {
      // A read-only page; the editor's title is the project's name (renderProjectBar).
      document.title += " " + DwengoUI.t("title");
    }

    const t = DwengoUI.t;
    DwenguinoBlockly.setActionLabel("db_menu_item_upload", t("openFileTooltip"));
    DwenguinoBlockly.setActionLabel("db_menu_item_download", t("downloadProjectTooltip"));
    DwenguinoBlockly.setActionLabel("db_menu_item_save", t("saveProjectToProfileTooltip"));
    DwenguinoBlockly.setActionLabel("db_menu_item_simulator", t("toggleSimulator"));
    DwenguinoBlockly.setActionLabel("db_menu_item_more", t("moreActions"));
    DwenguinoBlockly.setActionLabel("db_menu_item_cookies",
      DwengoUI.t("cookieConsent.whatAreCookiesTitle"));
    // The run button's label and tooltip follow the board (setCurrentBoard).
    DwenguinoBlockly.setCurrentBoard(DwenguinoBlockly.currentBoard, false);
    document.getElementById("db_menu_item_board_selection").accessibleName = t("boardSelection");
    document.getElementById("db_menu_item_language_selection").accessibleName = t("languageSelection");
    document.getElementById("code_checkbox").setAttribute("aria-label", t("editorMode"));
    const layout = DwenguinoBlockly.getLayout();
    layout.blocksLabel = t("blocks");
    layout.simulatorLabel = t("simulatorTab");
    layout.handleLabel = t("resizePanes");

    var categories = [
      "catLogic",
      "catLoops",
      "catMath",
      "catText",
      "catLists",
      "catColour",
      "catVariables",
      "catFunctions",
      "catBoardIO",
      "catDwenguino",
      "catSocialRobot",
      "catInput",
      "catOutput",
      "catArduino",
      "catComments",
      "catConveyor",
      "catGripper",
    ];
    for (var i = 0, cat; (cat = categories[i]); i++) {
      var element = document.getElementById(cat);
      if (element) {
        element.setAttribute(
          "name",
          DwengoUI.t(cat)
        );
      }
    }
    var textVars = document.getElementsByClassName("textVar");
    for (var i = 0, textVar; (textVar = textVars[i]); i++) {
      textVar.textContent = DwengoUI.t("textVariable");
    }
    var listVars = document.getElementsByClassName("listVar");
    for (var i = 0, listVar; (listVar = listVars[i]); i++) {
      listVar.textContent = DwengoUI.t("listVariable");
    }
  },

  /**
   * Load blocks saved on App Engine Storage or in session/local storage.
   * @param {string} defaultXml Text representation of default blocks.
   */
  loadBlocks: function (defaultXml) {
    try {
      var loadOnce = window.sessionStorage.loadOnceBlocks;
    } catch (e) {
      // Firefox sometimes throws a SecurityError when accessing sessionStorage.
      // Restarting Firefox fixes this, so it looks like a bug.
      var loadOnce = null;
    }
    if ("BlocklyStorage" in window && window.location.hash.length > 1) {
      // An href with #key trigers an AJAX call to retrieve saved blocks.
      BlocklyStorage.retrieveXml(window.location.hash.substring(1));
    } else if (loadOnce) {
      // Language switching stores the blocks during the reload.
      delete window.sessionStorage.loadOnceBlocks;
      var xml = Blockly.utils.xml.textToDom(loadOnce);
      Blockly.Xml.domToWorkspace(xml, DwenguinoBlockly.workspace);
    } else if (defaultXml) {
      // Load the editor with default starting blocks.
      var xml = Blockly.utils.xml.textToDom(defaultXml);
      Blockly.Xml.domToWorkspace(xml, DwenguinoBlockly.workspace);
      // Set empty recording
      DwenguinoBlockly.recording = "";
    } else if ("BlocklyStorage" in window) {
      // Restore saved blocks in a separate thread so that subsequent
      // initialization is not affected from a failed load.
      window.setTimeout(BlocklyStorage.restoreBlocks, 0);
    }
  },

  /**
   * A scenario offers an example program (the event "scenario-example" with its blocks as XML,
   * A17.7): it takes the place of the blocks, after a question when there are any. Not in the
   * code view, and not in a project whose blocks are fixed.
   */
  loadScenarioExample: function (xml) {
    if (typeof xml !== "string" || DwenguinoBlockly.currentProgrammingContext === "text") {
      return false;
    }
    const blocks = DwenguinoBlockly.workspace.getAllBlocks(false);
    if (DwenguinoBlockly.workspace.options.readOnly || blocks.some((block) => !block.isDeletable())) {
      return false;
    }
    // The empty program every project starts with is not something to ask about.
    if (blocks.length > 1 && !confirm(DwengoUI.t("exampleReplaces"))) {
      return false;
    }
    DwenguinoBlockly.setWorkspaceBlockFromXml(xml);
    return true;
  },

  setWorkspaceBlockFromXml: function (xml) {
    DwenguinoBlockly.workspace.clear();
    try {
      var xmlDom = Blockly.utils.xml.textToDom(xml);
    } catch (e) {
      console.error("invalid xml");
      return;
    }
    Blockly.Xml.domToWorkspace(xmlDom, DwenguinoBlockly.workspace);
  },

  checkLoggedIn: async function () {
    $("#db_menu_item_save").hide();
    try {
      let response = await fetch(`${globalSettings.hostname}/user/info`);
      if (response.status == 200) {
        $("#db_menu_item_save").show();
        this.loggedIn = true;
      } else if (response.status == 401) {
        this.loggedIn = false;
      } else if (response.status == 403) {
        this.loggedIn = false;
      } else {
        this.loggedIn = false;
      }
    } catch (err) {
      this.loggedIn = false;
    } finally {
      this.loggedIn = false;
    }
  },

  // TODO add param for code to load
  // generatedCode: the code of the blocks, shown in the "blocks.cpp" tab (see EditorPane.openGeneratedCode).
  switchToTextualEditor({openTabsCode = [], closeCurrentTabs = false, generatedCode = null}) {
    // Ensure simulator is turned off and disable toggle while in textual editor
    if (DwenguinoBlockly.simulatorState !== "off") {
      DwenguinoBlockly.toggleSimulator();
    }
    $("#db_menu_item_simulator").prop("disabled", true);
    DwenguinoBlockly.currentProgrammingContext = "text";
    DwenguinoBlockly.placePythonConsole();
    DwenguinoBlockly.renderProjectBar(); // the menu's export entry follows the view
    document.getElementById("blocklyDiv").style.visibility = "hidden";
    document.getElementById("db_code_pane").style.visibility = "visible";
    if (closeCurrentTabs) {
      DwenguinoBlockly.textualEditor.getEditorPane().closeTabs();
    }
    DwenguinoBlockly.setOpenTextualEditorTabs(openTabsCode);
    if (generatedCode !== null) {
      const python = languageOf(DwenguinoBlockly.currentBoard) === "micropython";
      DwenguinoBlockly.textualEditor.getEditorPane().openGeneratedCode(generatedCode, python ? "blocks.py" : "blocks.cpp");
    }
    // Monaco is loaded the first time the code view is shown (A9.2).
    DwenguinoBlockly.textualEditor.show().catch((err) => console.error("Could not load the code editor", err));
    DwenguinoBlockly.saveState();
  },
  setOpenTextualEditorTabs(openTabsCode = []) {
    openTabsCode.forEach((codeInfo) => {
      DwenguinoBlockly.textualEditor
        .getEditorPane()
        .openTab(codeInfo.cppCode, codeInfo.filename);
    });
  },
  switchToBlockly({saveState}) {
    DwenguinoBlockly.currentProgrammingContext = "blocks";
    DwenguinoBlockly.placePythonConsole();
    DwenguinoBlockly.renderProjectBar();
    document.getElementById("blocklyDiv").style.visibility = "visible";
    document.getElementById("db_code_pane").style.visibility = "hidden";
    // Ensure simulator is enabled for blockly view
    if (DwenguinoBlockly.simulatorState === "off") {
      DwenguinoBlockly.toggleSimulator();
    }
    $("#db_menu_item_simulator").prop("disabled", false);
    if (saveState){
      DwenguinoBlockly.saveState();
    }
  },
  isUserLoggedIn() {
    return globalSettings.loggedIn === "true"
  },
  /** The view (blocks or code) is part of the project: a switch is a change, saved at once. */
  saveState() {
    DwenguinoBlockly.markUnsaved();
    DwenguinoBlockly.saver.autosave();
  },
  setTextualCodeToggle(on) {
    const checkbox = document.querySelector('input[id="code_checkbox"]');
    checkbox.checked = on;
  },

  setupEnvironment: async function () {
    this.checkLoggedIn();

    DwenguinoBlockly.initLanguage();
    let workspace = DwenguinoBlockly.injectBlockly();

    DwenguinoBlockly.initDwenguinoBlockly(workspace);
    DwenguinoBlockly.doTranslation();

    //DwenguinoBlockly.loadBlocks(document.getElementById('startBlocks').innerHTML);
    let startBlocks = document.getElementById("startBlocks").textContent.trim();
    if (startBlocks && !DwenguinoBlockly.openedDraft) {
      DwenguinoBlockly.setWorkspaceBlockFromXml(startBlocks);
    }

    DwenguinoBlockly.takeSnapshotOfWorkspace();
    // The scenario of the project is loaded when it is chosen, and showing it (the project's robot
    // design) is part of opening the project. A connection that does not answer is not waited for.
    await Promise.race([
      DwenguinoBlockly.simulationEnvironment.whenScenarioShown(),
      new Promise((resolve) => setTimeout(resolve, SCENARIO_WAIT_MS)),
    ]);
    // The project is open: from here on a change is the student's and gets saved.
    DwenguinoBlockly.saver.finishLoading();
    DwenguinoBlockly.afterProjectOpened();

    let codeViewCheckbox = document.querySelector('input[id="code_checkbox"]');

    codeViewCheckbox.addEventListener("change", function (event) {
      if (codeViewCheckbox.checked) {
        // Removed notification for now
        //if (confirm("Opgepast! Wanneer je naar tekstuele code overstapt dan kan je je programma niet meer simuleren in de browser. Je kan de code dan enkel nog uitvoeren op het Dwenguino bord.")){
        DwenguinoBlockly.switchToTextualEditor({
          generatedCode: DwenguinoBlockly.generatedCode(),
        });
      } else {
        DwenguinoBlockly.switchToBlockly({saveState: true});
      }
    });
    DwenguinoBlockly.pictureForOverview();
    DwenguinoBlockly.checksForOverview();
  },

  tearDownEnvironment: function () {
    // Called from the aruino IDE on close. For now do nothing.
  },

  /**
   * Asks once whether Google Analytics may be used (see analytics.ejs); the banner stays until
   * the user chooses. Necessary cookies need no permission.
   */
  displayCookieConsent: function () {
    const analytics = window.dwengoAnalytics;
    if (!analytics || analytics.choice()) {
      $("#cookie-consent").remove();
      return;
    }
    const t = (key) => DwengoUI.t("cookieConsent." + key);
    $("#cookie-consent").html(
      '<p class="cookie-consent-text"><span></span> <a id="cookie-info" href="#"></a></p>' +
      '<div class="cookie-consent-buttons">' +
      '<vaadin-button id="allow-cookies" theme="primary"></vaadin-button>' +
      '<vaadin-button id="refuse-cookies"></vaadin-button></div>');
    $("#cookie-consent .cookie-consent-text span").text(t("cookieConsent"));
    $("#cookie-info").text(t("cookieInfo"));
    $("#allow-cookies").text(t("accept"));
    $("#refuse-cookies").text(t("refuse"));

    $("#cookie-info").click((event) => {
      event.preventDefault();
      this.cookiesInformation.initCookiesInformation();
    });
    const choose = (granted) => {
      analytics.set(granted);
      $("#cookie-consent").remove();
    };
    $("#allow-cookies").click(() => choose(true));
    $("#refuse-cookies").click(() => choose(false));
  },
};

window.addEventListener('load', function(e) {
  DwenguinoBlockly.setupEnvironment();
});

export default DwenguinoBlockly;
