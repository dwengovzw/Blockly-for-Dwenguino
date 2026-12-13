import DwenguinoEventLogger from './logging/dwenguino_event_logger.js'
import DwenguinoSimulation from './simulation/dwenguino_simulation.js'
import CookiesInformation from './user/cookies_information.js'
import FileIOController from './utils/file_io_controller.js'
import { EVENT_NAMES } from './logging/event_names.js'
import jQuery from "jquery";

import TextualEditor from './textual_editor/textual_editor.ts'
import { renderCompileErrors } from './compile_errors/render_compile_errors.ts'
import { ScenarioNames } from './simulation/dwenguino_simulation.js'
import { BOARDS, DEFAULT_BOARD, isBoardKey } from '../../../../shared/types/boards.js'

window.$ = window.jQuery = jQuery;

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
  programSavedIntoAccount: true,
  programSavedIntoLocalstorage: true,
  internalRedirect: false,
  /** True while the page opens its project: that is not a change, so nothing is saved (A11.1). */
  loadingState: true,
  /** Counts the changes, so a save that was under way during a change does not count as saving it. */
  changeCount: 0,
  /** The message id of the last save in the account that failed; "" after one that worked. */
  saveFailure: "",
  /** The project as the account has it (see projectContent), to tell a real change from a report of one. */
  savedSnapshot: "",
  /** The save in the account that is under way, if any. */
  saveInFlight: null,
  /** The student chose not to save a project again that is gone from the account: do not ask every 5 seconds. */
  resaveDeclined: false,
  /** The project's social robot design. The scenario itself only holds it while it is the active one. */
  socialRobotXml: "",
  activeScenarioName: "",

  initDwenguinoBlockly: function (workspace) {
    DwenguinoBlockly.renderSaveStatus();
    // Changes are saved by themselves: within 5 seconds, and when the student leaves the tab.
    setInterval(() => DwenguinoBlockly.autosave(), 5000);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") {
        DwenguinoBlockly.autosave();
      }
    });

    // Ask before leaving only when changes would be lost.
    window.addEventListener("beforeunload", (e) => {
      if (DwenguinoBlockly.internalRedirect || !DwenguinoBlockly.hasUnsavedChanges()) {
        return;
      }
      if (DwenguinoBlockly.saveTarget() === "browser") {
        // The draft in this browser is written at once: nothing to ask.
        DwenguinoBlockly.saveStateHandler(false);
        if (!DwenguinoBlockly.hasUnsavedChanges()) {
          return;
        }
      }
      e.preventDefault();
      e.returnValue = DwengoUI.t("confirm_close");
    });


    DwenguinoBlockly.initBoardSelector();

    this.workspace = workspace;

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
      const runner = DwenguinoBlockly.simulationEnvironment.simControlsController.simulationRunner;
      simWasRunning = !!runner.isSimulationRunning;
      if (simWasRunning) {
        $("#sim_pause").trigger('click');
      }
    });
    layout.addEventListener("split-drag-end", () => {
      if (simWasRunning) {
        $("#sim_start").trigger('click');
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
        (result) => {
          if (DwenguinoBlockly.currentProgrammingContext === "blocks") {
            DwenguinoBlockly.restoreFromXml(
              Blockly.utils.xml.textToDom(result.content)
            );
            DwenguinoBlockly.markUnsaved();
          } else if (DwenguinoBlockly.currentProgrammingContext === "text") {
            DwenguinoBlockly.textualEditor
              .getEditorPane()
              .openTab(result.content, result.filename);
          } else {
            console.error("Error uploading file");
          }
        },
        (err) => {
          // Closing the dialog without a file is a normal choice.
          console.debug(err);
        }
      );
    });

    //The following code handles saving of the current program in the users' account
    //If it is run in the browser it shows a modal dialog enabeling them to choose a name:
    $("#db_menu_item_save").on("click", function () {
      if (DwenguinoBlockly.saveTarget() === "account") {
        setTimeout(() => {
          DwenguinoBlockly.saveStateHandler(true);
        });
      } else {
        DwenguinoBlockly.showSaveToProfileModal();
      }
    });

    // This code handles the download of the workspace to a local file.
    // If this is run in the arduino ide, a filechooser is shown. (depricated and removed)
    // If it is run in the browser, the document is downloaded using the name blocks.xml.
    $("#db_menu_item_download").on("click", (e) => {
      DwenguinoBlockly.downloadFileHandler();
    });

    // The cookie information stays reachable, so a choice about analytics can be changed later.
    $("#db_menu_item_cookies").on("click", () => {
      DwenguinoBlockly.cookiesInformation.initCookiesInformation();
    });

    document.addEventListener("keydown", (e) => {
      if (e.ctrlKey && e.key === "s") {
        e.preventDefault();
        DwenguinoBlockly.downloadFileHandler();
      }
    });

    this.resetRunButton(); // set event handlers on run and clear buttons

    $("#blocklyDiv").click(function () {
      DwenguinoBlockly.simulationEnvironment.stop();
    });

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
        pythonCode = Blockly.Python.workspaceToCode(DwenguinoBlockly.workspace);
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
  /**
   * Where this window's project is kept: "account" (a saved project of the user), "browser" (a
   * draft in this browser) or "none" (someone else's project: only a copy can be saved).
   */
  saveTarget: function () {
    if (DwenguinoBlockly.isUserLoggedIn() && globalSettings.savedProgramUUID !== "") {
      return globalSettings.ownProgram === false ? "none" : "account";
    }
    return "browser";
  },
  /** The name of the opened project; "" for a project that has none yet. */
  projectName: function () {
    return (globalSettings.editorState && globalSettings.editorState.name) || "";
  },
  hasUnsavedChanges: function () {
    return DwenguinoBlockly.saveTarget() === "browser"
      ? !DwenguinoBlockly.programSavedIntoLocalstorage
      : !DwenguinoBlockly.programSavedIntoAccount;
  },
  /** Called on every change of the project. Opening a project is not a change. */
  markUnsaved: function () {
    if (DwenguinoBlockly.loadingState) {
      return;
    }
    DwenguinoBlockly.changeCount++;
    DwenguinoBlockly.setSavedInLocalStorage(false);
    DwenguinoBlockly.setSavedInCloud(false);
  },
  /** Saves the changes, if there are any and the project has a place to save them. */
  autosave: function () {
    if (DwenguinoBlockly.loadingState || DwenguinoBlockly.resaveDeclined || DwenguinoBlockly.saveInFlight) {
      return;
    }
    if (DwenguinoBlockly.saveTarget() !== "none" && DwenguinoBlockly.hasUnsavedChanges()) {
      DwenguinoBlockly.saveStateHandler(false);
    }
  },
  /**
   * Keeps the project's robot design when the student switches scenario. The social robot scenario
   * starts from the robot in the browser's storage, which can be the one of another project.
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
  setSavedInLocalStorage: function (saved) {
    DwenguinoBlockly.programSavedIntoLocalstorage = saved;
  },
  setSavedInCloud: function (saved) {
    DwenguinoBlockly.programSavedIntoAccount = saved;
    DwenguinoBlockly.renderSaveStatus();
  },
  /** A failed save in the account: the status shows why, and a save the student asked for says so. */
  saveFailed: function (messageId, notify) {
    DwenguinoBlockly.saveFailure = messageId;
    DwenguinoBlockly.renderSaveStatus();
    if (notify) {
      DwenguinoBlockly.showNotificationModal(
        DwengoUI.t("saveProjectToProfileFailedTitle"),
        DwengoUI.t(messageId)
      );
    }
  },
  /** The icon in the header that tells a logged-in user where the project stands. */
  renderSaveStatus: function () {
    const status = document.getElementById("db_menu_saved_notification");
    if (!status) {
      return;
    }
    if (!DwenguinoBlockly.isUserLoggedIn()) {
      status.style.display = "none"; // a draft in this browser: nothing to tell yet (A11.2)
      return;
    }
    const target = DwenguinoBlockly.saveTarget();
    const saved = target === "account" && DwenguinoBlockly.programSavedIntoAccount;
    let iconName = "cloud_done";
    let textId = "allChangesSavedInCloud";
    if (target === "none") {
      iconName = "visibility";
      textId = "saveStatusNotYours";
    } else if (target === "browser") {
      iconName = "cloud_off";
      textId = "unsavedChangesInCloud";
    } else if (!saved && DwenguinoBlockly.saveFailure) {
      iconName = "cloud_off";
      textId = DwenguinoBlockly.saveFailure;
    } else if (!saved) {
      iconName = "cloud_sync";
      textId = "savingChanges";
    }
    const text = DwengoUI.t(textId);
    const icon = document.createElement("span");
    icon.className = "material-symbols-outlined";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = iconName;
    status.replaceChildren(icon);
    status.title = text;
    status.setAttribute("aria-label", text);
    status.classList.toggle("unsaved", !saved);
    status.classList.toggle("failed", target === "account" && !saved && DwenguinoBlockly.saveFailure !== "");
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

    boardSelect.items = Object.values(BOARDS).map((board) => ({
      label: board.label,
      value: board.key,
    }));

    boardSelect.addEventListener("change", () => {
      DwenguinoBlockly.setCurrentBoard(boardSelect.value, true);
    });

    DwenguinoBlockly.restoreBoardSelectionFromLocalStorage();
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
    DwenguinoBlockly.compilationPath = settings.hostname + BOARDS[boardKey].compilationRoute;
    // Pin dropdowns and pin warnings follow the selected board.
    if (window.DwenguinoPins) {
      window.DwenguinoPins.setBoard(boardKey);
    }

    const boardSelect = document.getElementById("db_menu_item_board_selection");
    if (boardSelect) {
      boardSelect.value = boardKey;
    }

    DwenguinoBlockly.setActionLabel(
      "db_menu_item_run",
      `${DwengoUI.t("compileAndDownload")} (${BOARDS[boardKey].label})`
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
        pythonCode = Blockly.Python.workspaceToCode(DwenguinoBlockly.workspace);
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
    const currentScenario = DwenguinoBlockly.simulationEnvironment.getCurrentScenario();
    if (!currentScenario) {
      return null;
    }
    if (currentScenario.name === ScenarioNames.SOCIALROBOT) {
      DwenguinoBlockly.socialRobotXml = currentScenario.robotToXml();
    }
    return {
      blocklyXml: Blockly.Xml.domToText(Blockly.Xml.workspaceToDom(DwenguinoBlockly.workspace)),
      view: DwenguinoBlockly.currentProgrammingContext,
      scenario: currentScenario.name,
      board: DwenguinoBlockly.currentBoard,
      // The design also when another scenario is shown: a save without it would reset the robot.
      socialRobotXml: DwenguinoBlockly.socialRobotXml,
      cppCode: DwenguinoBlockly.textualEditor.getEditorPane().getCurrentTabData()
        .map((tabInfo) => ({ filename: tabInfo.title, cppCode: tabInfo.code })),
    };
  },
  /**
   * Saves the project where it belongs (see saveTarget). With inCloud a logged-in user saves it as
   * a new project in the account: a draft for the first time, or a copy of someone else's project.
   */
  saveStateHandler: async function (notify = true, inCloud = false, name = "") {
    if (DwenguinoBlockly.loadingState) {
      // Opening a project switches views and scenarios: none of that is a change to save.
      return;
    }
    const content = DwenguinoBlockly.projectContent();
    if (!content) {
      return;
    }
    const target = DwenguinoBlockly.saveTarget();
    const snapshot = JSON.stringify(content);
    if (target === "account" && !notify && snapshot === DwenguinoBlockly.savedSnapshot) {
      // Something reported a change, but the project is what the account already has.
      DwenguinoBlockly.saveFailure = "";
      DwenguinoBlockly.setSavedInCloud(true);
      return;
    }
    const serializedState = JSON.stringify({
      ...content,
      name: name.trim() || DwenguinoBlockly.projectName() || "no name",
      uuid: target === "account" ? globalSettings.savedProgramUUID : "",
      lang: DwengoUI.getLanguage(),
    });
    if (target === "account" || (inCloud && DwenguinoBlockly.isUserLoggedIn())) {
      await DwenguinoBlockly.saveStateIntoAccount(serializedState, notify, snapshot);
    } else if (target === "browser") {
      DwenguinoBlockly.saveStateIntoLocalstorage(serializedState, notify);
    }
  },
  saveStateIntoAccount: async function (serializedState, notify = true, snapshot = "") {
    // One save at a time: a second one waits, and then sends what is newer.
    while (DwenguinoBlockly.saveInFlight) {
      await DwenguinoBlockly.saveInFlight.catch(() => {});
    }
    const save = DwenguinoBlockly.sendStateToAccount(serializedState, notify, snapshot);
    DwenguinoBlockly.saveInFlight = save;
    try {
      await save;
    } finally {
      DwenguinoBlockly.saveInFlight = null;
    }
  },
  sendStateToAccount: async function (serializedState, notify, snapshot) {
    const changesAtSend = DwenguinoBlockly.changeCount;
    const wasDraft = DwenguinoBlockly.saveTarget() === "browser";
    let result;
    try {
      result = await fetch(`${globalSettings.hostname}/savedstates/save`, {
        method: "POST",
        cache: "no-cache",
        headers: { "Content-Type": "application/json" },
        body: serializedState,
        // A small save may finish after the tab is closed (browsers allow 64 kB for that).
        keepalive: new Blob([serializedState]).size < 60000,
      });
    } catch (e) {
      console.debug("Saving failed", e);
      DwenguinoBlockly.saveFailed("saveFailedOffline", notify);
      return;
    }
    if (result.status === 200) {
      DwenguinoBlockly.saveFailure = "";
      DwenguinoBlockly.savedSnapshot = snapshot;
      // Changes made while the save was under way are not in it: they stay unsaved.
      if (DwenguinoBlockly.changeCount === changesAtSend) {
        DwenguinoBlockly.textualEditor.getEditorPane().saveAllTabs();
        DwenguinoBlockly.setSavedInCloud(true);
      } else {
        DwenguinoBlockly.renderSaveStatus();
      }
      if (notify) {
        DwenguinoBlockly.showNotificationModal(
          DwengoUI.t("confirmProjectSavedTitle"),
          DwengoUI.t("confirmProjectSaved")
        );
      }
    } else if (result.status === 302) {
      // A new project in the account: open it at its own address.
      if (wasDraft) {
        window.localStorage.removeItem("editorState"); // the draft is the saved project now
      }
      let response = await result.json();
      DwenguinoBlockly.internalRedirect = true;
      window.location.href = response.redirectUrl;
    } else if (result.status === 204) {
      // The project is gone from the account (deleted in the list of saved projects).
      if (!notify && DwenguinoBlockly.resaveDeclined) {
        return;
      }
      if (!confirm(DwengoUI.t("saveProjectNoLongerExists"))) {
        DwenguinoBlockly.resaveDeclined = true; // the save button asks again, the autosave does not
        return;
      }
      DwenguinoBlockly.resaveDeclined = false;
      let state = JSON.parse(serializedState);
      state.uuid = "";
      await DwenguinoBlockly.sendStateToAccount(JSON.stringify(state), notify, snapshot);
    } else {
      DwenguinoBlockly.saveFailed(result.status === 401 ? "saveFailedLoggedOut" : "saveFailedRejected", notify);
    }
  },
  saveStateIntoLocalstorage: function (serializedState) {
    try {
      window.localStorage.editorState = serializedState;
      DwenguinoBlockly.setSavedInLocalStorage(true);
    } catch (e) {
      // No storage (private window, storage full): the page asks before it is left.
      console.debug("Could not keep the draft in this browser", e);
    }
  },

  loadStateFromAccount: async function () {
    // Abstract this away into a function that sets the environment state based on the data in globalSettings
    if (globalSettings.editorState) {
      DwenguinoBlockly.loadState(globalSettings.editorState);
    } else {
      DwenguinoBlockly.loadStateFromLocalstorage();
    }
  },
  loadStateFromLocalstorage: function () {
    if (window.localStorage.editorState){
      DwenguinoBlockly.loadState(JSON.parse(window.localStorage.editorState));
    } else {
      DwenguinoBlockly.loadState({
        blocklyXml: '<xml xmlns="https://developers.google.com/blockly/xml"><block type="setup_loop_structure" id="{qm%,~{T;Qd1nDUTjZWn" x="100" y="100"/></xml>',
        name: "",
        uuid: "",
        view: "blocks",
        scenario: ScenarioNames.SPYROGRAPH,
        board: "dwenguino",
        socialRobotXml: "",
        cppCode: [],
      })
    }
  },
  loadState: function (state) {
    DwenguinoBlockly.socialRobotXml = state.socialRobotXml || "";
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
      .markGeneratedCode(Blockly.Arduino.workspaceToCode(DwenguinoBlockly.workspace));
    if (state.scenario) {
      // The social robot gets the project's design when it is shown: see syncSocialRobot.
      DwenguinoBlockly.simulationEnvironment.setCurrentScenario(
        state.scenario
      );
    } else {
      DwenguinoBlockly.simulationEnvironment.setCurrentScenario(
        ScenarioNames.SPYROGRAPH
      );
    }
  },


  loadStateHandler: function () {
    // If the user is logged in and has loaded a previously saved program, load it from the cloud.
    if (DwenguinoBlockly.isUserLoggedIn() &&  globalSettings.savedProgramUUID !== "") {
      DwenguinoBlockly.loadStateFromAccount();
    } else if (globalSettings.editorState){
      DwenguinoBlockly.loadState(globalSettings.editorState);
    } else {
      // Try to load state from local storage if exists.
      DwenguinoBlockly.loadStateFromLocalstorage();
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

  /** Asks for a name, then saves the program in the user's account. */
  showSaveToProfileModal: function () {
    const translate = DwengoUI.t;
    const body = document.createElement("div");
    const field = document.createElement("vaadin-text-field");
    field.id = "filename";
    field.label = translate("nameProjectToSave");
    field.style.width = "100%";
    // Someone else's project: the original stays as it is, the user saves a copy.
    const copy = DwenguinoBlockly.saveTarget() === "none";
    if (copy) {
      field.value = DwenguinoBlockly.projectName();
    }
    body.append(field);
    const dialog = window.DwengoUI.showDialog({
      id: "saveToProfileModal",
      title: translate(copy ? "saveCopyToProfile" : "saveToProfile"),
      body,
      width: "28rem",
      buttons: [
        { label: translate("cancel"), value: "cancel", theme: "tertiary" },
        { label: translate("save"), value: "save", theme: "primary" },
      ],
    });
    field.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        dialog.close("save");
      }
    });
    setTimeout(() => field.focus(), 100);
    dialog.closed.then((value) => {
      if (value === "save") {
        DwenguinoBlockly.saveStateHandler(true, true, field.value);
      }
    });
  },

  disableRunButton: function () {
    $("#db_menu_item_run").off("click");
    $("#db_menu_item_clear").off("click");
    $("#db_menu_item_run, #db_menu_item_clear").prop("disabled", true);
    $("#db_menu_item_loading_gear").css("display", "");
    $("#db_menu_item_run").hide();
  },

  resetRunButton: function () {
    $("#db_menu_item_run").click(function () {
      Blockly.Arduino.emptySetup();
      var code = DwenguinoBlockly.getCodeForCurrentContext();
      let filename = DwenguinoBlockly.getFilenameForCurrentContext();
      DwenguinoBlockly.downloadDwenguinoBinaryHandler(code, filename);
    });

    $("#db_menu_item_clear").click(function () {
      const dwenguinoEmptyProgram = '#include <Wire.h>\n#include <Dwenguino.h>\n#include <LiquidCrystal.h>\n\nvoid setup(){\ninitDwenguino();\ndwenguinoLCD.setCursor(2,0);\ndwenguinoLCD.print(String("Dwenguino ;)"));\n}\n\nvoid loop(){}\n';
      let emptyProgramCode = {
        [BOARDS.dwenguino.key]: dwenguinoEmptyProgram,
        [BOARDS.dwenguino_v3.key]: dwenguinoEmptyProgram,
        [BOARDS.halberd.key]: 'void setup(){\n\n};\n\nvoid loop() {\n\n}\n',
      }
      var code = emptyProgramCode[DwenguinoBlockly.currentBoard] || emptyProgramCode[BOARDS.halberd.key]
  '';
      DwenguinoBlockly.downloadDwenguinoBinaryHandlerAjax(code);
    });

    $("#db_menu_item_run, #db_menu_item_clear").prop("disabled", false);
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
        pythonCode = Blockly.Python.workspaceToCode(DwenguinoBlockly.workspace);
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
    document.title +=
      " " + DwengoUI.t("title");

    const t = DwengoUI.t;
    DwenguinoBlockly.setActionLabel("db_menu_item_upload", t("loadBlocksFileTooltip"));
    DwenguinoBlockly.setActionLabel("db_menu_item_download", t("saveBlocksFileTooltip"));
    DwenguinoBlockly.setActionLabel("db_menu_item_save", t("saveProjectToProfileTooltip"));
    DwenguinoBlockly.setActionLabel("db_menu_item_simulator", t("toggleSimulator"));
    DwenguinoBlockly.setActionLabel("db_menu_item_clear", t("compileEmptyProgram"));
    DwenguinoBlockly.setActionLabel("db_menu_item_more", t("moreActions"));
    DwenguinoBlockly.setActionLabel("db_menu_item_cookies",
      DwengoUI.t("cookieConsent.whatAreCookiesTitle"));
    // The run button keeps its visible label; its tooltip names the board (setCurrentBoard).
    document.querySelector("#db_menu_item_run .ide-run-label").textContent = t("compileButton");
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
    document.getElementById("blocklyDiv").style.visibility = "hidden";
    document.getElementById("db_code_pane").style.visibility = "visible";
    if (closeCurrentTabs) {
      DwenguinoBlockly.textualEditor.getEditorPane().closeTabs();
    }
    DwenguinoBlockly.setOpenTextualEditorTabs(openTabsCode);
    if (generatedCode !== null) {
      DwenguinoBlockly.textualEditor.getEditorPane().openGeneratedCode(generatedCode);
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
  saveState() {
    DwenguinoBlockly.saveStateHandler(false);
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
    if (startBlocks) {
      DwenguinoBlockly.setWorkspaceBlockFromXml(startBlocks);
    }

    DwenguinoBlockly.takeSnapshotOfWorkspace();
    // The project is open: from here on a change is the student's and gets saved.
    DwenguinoBlockly.loadingState = false;
    DwenguinoBlockly.savedSnapshot = JSON.stringify(DwenguinoBlockly.projectContent());

    let codeViewCheckbox = document.querySelector('input[id="code_checkbox"]');

    codeViewCheckbox.addEventListener("change", function (event) {
      if (codeViewCheckbox.checked) {
        // Removed notification for now
        //if (confirm("Opgepast! Wanneer je naar tekstuele code overstapt dan kan je je programma niet meer simuleren in de browser. Je kan de code dan enkel nog uitvoeren op het Dwenguino bord.")){
        DwenguinoBlockly.switchToTextualEditor({
          generatedCode: Blockly.Arduino.workspaceToCode(DwenguinoBlockly.workspace),
        });
      } else {
        DwenguinoBlockly.switchToBlockly({saveState: true});
      }
    });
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
