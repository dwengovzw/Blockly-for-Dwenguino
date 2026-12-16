/**
 * What a simulation scenario is to the simulator (REFACTORING_PLAN.md A12.4).
 *
 * A scenario lives in one folder of scenario/. Its manifest (manifest.ts) says what the simulator
 * has to know before the scenario is loaded: its name, its texts, the parts of the board it
 * needs, the functions it adds for the program. Its module (index) is loaded when the scenario is
 * chosen, and makes the scenario. The list of all manifests is simulation/scenario_registry.ts.
 *
 * The scenarios of before A12.4 extend DwenguinoSimulationScenario, which gives them this
 * contract on top of their older methods.
 */
import type BoardState from "../simulation/board_state.ts";
import type { BoardPart } from "../../../../../shared/types/board_pins.ts";
import type { ScenarioSettingValue } from "../../../../../shared/types/saved_state.types";
import type { JsonValue } from "../../../../../shared/types/scenario_document.ts";
import type { CountedList, Picture } from "../project/picture/sheet.ts";

/** Whether a program runs: a pause is also the stand between two steps. */
export type RunState = "stopped" | "running" | "paused";

export type ScenarioSettingsOfOne = Record<string, ScenarioSettingValue>;

export interface Scenario {
    /** The name of its manifest. */
    readonly name: string;

    /** Shows the scenario in the container with this id, in its first state, for this board. */
    init(board: BoardState, containerId: string): void;
    /** A step of simulated time has passed (dt, in ms): reads the board, moves, and shows the result. */
    update(dt: number, board: BoardState): void;
    /** Shows the scenario and the board as they are at this moment, without a step. */
    render(board: BoardState): void;
    /** Back to the first state (Stop). */
    reset(board: BoardState): void;
    /** A program started, paused or stopped. */
    setRunState(state: RunState): void;
    /** The user leaves the scenario: listeners, timers and other resources go. init() can follow again. */
    destroy(): void;

    /**
     * What the user set in the scenario and belongs to the project: plain values, {} for none.
     * A scenario that changes one calls its state-changed listeners.
     */
    getSettings(): ScenarioSettingsOfOne;
    /** Takes over the settings of a project; they come from a file or a server: use only what is valid. */
    applySettings(settings: ScenarioSettingsOfOne): void;
    /**
     * What the user built in the scenario, as plain JSON in the format of the manifest's
     * documentVersion; null when there is nothing. Only asked of a scenario whose manifest has a
     * documentVersion.
     */
    getDocument(): JsonValue | null;
    /** Takes over the document of a project, of this version or an older one. As for settings: check it. */
    applyDocument(data: JsonValue, version: number): void;
    /**
     * What the scenario shows at this moment, as a drawing for a picture of the project (A15.1),
     * without the marks of editing; null when there is nothing to show. A scenario without this
     * method gets a picture of its pane as the browser shows it (project/picture/pane_picture.ts),
     * in which the elements with data-picture="no" are left out.
     */
    getPicture?(): Promise<Picture | null>;
    /**
     * What the user needs to build what the scenario shows, counted (A15.2): the title of the
     * list and its lines; null when there is nothing to list. Only a scenario that is built of
     * parts has this method; the picture dialog then offers the list.
     */
    getPartsList?(): CountedList | null;
    /**
     * What the user built in the scenario is fixed, or free again (a starter project, A15.6): it
     * is shown and it works, but it does not change. Only a scenario with a document needs this.
     */
    setFixed?(fixed: boolean): void;
    /**
     * What the user builds with in the scenario, by name and as shown: only a scenario with a
     * tray of parts has this. A lesson can leave some of them out (A15.7): setHidden gets their
     * names, and what is built with them already stays.
     */
    getPalette?(): { name: string; label: string }[];
    setHidden?(names: string[]): void;
    /** The listener is called when settings or the document change. */
    addStateHasChangedListener(listener: () => void): void;
}

/** A function a scenario adds for the program, such as the colour sensor of the conveyor. */
export type ProgramFunction = (...args: any[]) => unknown;

/** What a scenario's folder gives when it is loaded (its index file, as default export). */
export interface ScenarioModule {
    create(logger: unknown, name: string): Scenario;
    /** The functions named in the manifest, for this scenario and board. */
    functions?(scenario: any, board: BoardState): Record<string, ProgramFunction>;
}

/** What the simulator knows of a scenario without loading it. */
export interface ScenarioManifest {
    /** The name it is saved under in a project. */
    name: string;
    /** The id of its name for the user (ide_messages.ts). */
    label: string;
    /** Its picture in the scenario picker: a file in DwenguinoIDE/img/scenarios/. */
    icon: string;
    /** The blocks it offers: a file in DwenguinoIDE/levels/. */
    toolbox: string;
    /** The built-in parts of the board it cannot do without: it fits the boards that have them all. */
    needs: BoardPart[];
    /**
     * The functions it adds for the program. In another scenario a call of one does nothing, and
     * the user is told.
     */
    functions: string[];
    /** The version of the document it keeps (shared/types/scenario_document.ts); none: it keeps no document. */
    documentVersion?: number;
    /**
     * True: the scenario is hidden from the user (not finished, or set aside to be updated). It
     * is offered only on a site whose setting EXTRA_SCENARIOS names it: see isOffered in
     * simulation/scenario_registry.ts. Its code stays, and a program with its blocks still runs.
     */
    hidden?: boolean;
    load: () => Promise<{ default: ScenarioModule }>;
}
