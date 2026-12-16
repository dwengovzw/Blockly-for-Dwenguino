/**
 * The scenarios that are loaded, and what a project keeps of every scenario
 * (REFACTORING_PLAN.md A12.4).
 *
 * A scenario is loaded and made when it is first chosen, and stays for the rest of the page. A
 * project has settings and documents for scenarios that may never be loaded in this page: they
 * are kept here as they came and go back into the project as they were. A loaded scenario is
 * given its own when it is made, and is asked for them when the project is saved.
 */
import type BoardState from "./board_state.ts";
import type { ProgramFunction, Scenario, ScenarioManifest, ScenarioModule } from "../scenario/scenario.ts";
import type { ScenarioSettings } from "../../../../../shared/types/saved_state.types";
import { validScenarioDocuments, type ScenarioDocuments } from "../../../../../shared/types/scenario_document.ts";
import { SCENARIOS, findScenario } from "./scenario_registry.ts";

/** A scenario that is loaded: the scenario itself and what its folder gave. */
export interface LoadedScenario {
    manifest: ScenarioManifest;
    scenario: Scenario;
    /** The functions it adds for the program, for this board. */
    functions(board: BoardState): Record<string, ProgramFunction>;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
    !!value && typeof value === "object" && !Array.isArray(value);

export class ScenarioStore {
    private readonly logger: unknown;
    private readonly manifests: ScenarioManifest[];
    private readonly loading = new Map<string, Promise<LoadedScenario>>();
    private readonly loaded = new Map<string, LoadedScenario>();
    private fixed = false;
    private hidden: string[] = [];
    private settings: ScenarioSettings = {};
    private documents: ScenarioDocuments = {};
    private readonly listeners: (() => void)[] = [];

    constructor(logger: unknown, manifests: ScenarioManifest[] = SCENARIOS) {
        this.logger = logger;
        this.manifests = manifests;
    }

    /**
     * Loads the scenario with this name and makes it, the first time; later the same one is
     * given. Rejects when the name is no scenario or its code cannot be loaded; a next call
     * tries again.
     */
    load(name: string): Promise<LoadedScenario> {
        let loading = this.loading.get(name);
        if (!loading) {
            loading = this.make(name);
            this.loading.set(name, loading);
            loading.catch(() => this.loading.delete(name));
        }
        return loading;
    }

    /** The scenario with this name when it is loaded, else null. */
    get(name: string): Scenario | null {
        return this.loaded.get(name)?.scenario ?? null;
    }

    private async make(name: string): Promise<LoadedScenario> {
        const manifest = findScenario(name, this.manifests);
        if (!manifest) {
            throw new Error(`There is no scenario "${name}"`);
        }
        const module: ScenarioModule = (await manifest.load()).default;
        const scenario = module.create(this.logger, manifest.name);
        const entry: LoadedScenario = {
            manifest,
            scenario,
            functions: (board) => {
                const functions = module.functions ? module.functions(scenario, board) : {};
                const missing = manifest.functions.filter((fn) => typeof functions[fn] !== "function");
                if (missing.length > 0) {
                    throw new Error(`The scenario ${manifest.name} does not give its function ${missing.join(", ")}`);
                }
                return functions;
            },
        };
        this.loaded.set(manifest.name, entry);
        this.giveSettings(entry);
        this.giveDocument(entry);
        scenario.setFixed?.(this.fixed);
        scenario.setHidden?.(this.hidden);
        // After it has the project's values: taking those over is not a change of the project.
        scenario.addStateHasChangedListener(() => this.listeners.forEach((listener) => listener()));
        return entry;
    }

    /** The listener is called when the settings or the document of a loaded scenario change. */
    addStateHasChangedListener(listener: () => void): void {
        this.listeners.push(listener);
    }

    // ------------------------------------------------------------------------------------------
    // Settings
    // ------------------------------------------------------------------------------------------

    /**
     * The settings of every scenario that belong to the project (A11.5), per scenario name: of a
     * loaded scenario what it has now, of the others what the project had. A scenario without
     * settings is left out.
     */
    getSettings(): ScenarioSettings {
        const all: ScenarioSettings = {};
        for (const name of this.names(this.settings)) {
            const entry = this.loaded.get(name);
            const settings = entry ? entry.scenario.getSettings() : this.settings[name];
            if (isObject(settings) && Object.keys(settings).length > 0) {
                all[name] = settings;
            }
        }
        return all;
    }

    /** Takes over the settings of a project that is opened; the loaded scenarios get theirs. */
    applySettings(all: unknown): void {
        this.settings = {};
        if (isObject(all)) {
            for (const [name, settings] of Object.entries(all)) {
                if (isObject(settings)) {
                    this.settings[name] = settings as ScenarioSettings[string];
                }
            }
        }
        this.loaded.forEach((entry) => this.giveSettings(entry));
    }

    private giveSettings(entry: LoadedScenario): void {
        const settings = this.settings[entry.manifest.name];
        if (!isObject(settings)) {
            return; // the project has none: the scenario keeps what it has
        }
        try {
            entry.scenario.applySettings(settings);
        } catch (error) {
            console.error(`Could not apply the settings of scenario ${entry.manifest.name}`, error);
        }
    }

    // ------------------------------------------------------------------------------------------
    // Documents
    // ------------------------------------------------------------------------------------------

    /**
     * The documents of the project, per scenario name: of a loaded scenario what the user built
     * in it, of the others what the project had.
     */
    getDocuments(): ScenarioDocuments {
        const all: ScenarioDocuments = {};
        for (const name of this.names(this.documents)) {
            const entry = this.loaded.get(name);
            const stored = this.documents[name];
            if (!entry || !this.writes(entry, name)) {
                if (stored) {
                    all[name] = stored;
                }
                continue;
            }
            const data = entry.scenario.getDocument();
            if (data !== null) {
                all[name] = { version: entry.manifest.documentVersion as number, data };
            }
        }
        return all;
    }

    /** What is built in the scenarios is fixed, or free again (A15.6): for the loaded ones and those that follow. */
    setFixed(fixed: boolean): void {
        this.fixed = fixed;
        this.loaded.forEach((entry) => entry.scenario.setFixed?.(fixed));
    }

    /** What the scenarios do not offer to build with (A15.7): for the loaded ones and those that follow. */
    setHidden(names: string[]): void {
        this.hidden = names;
        this.loaded.forEach((entry) => entry.scenario.setHidden?.(names));
    }

    /** Takes over the documents of a project that is opened; the loaded scenarios get theirs. */
    applyDocuments(all: unknown): void {
        this.documents = validScenarioDocuments(all);
        this.loaded.forEach((entry) => this.giveDocument(entry));
    }

    /**
     * True when the loaded scenario's own document goes into the project. Not for a scenario
     * without documents, and not when the project has one of a newer version than this page
     * knows: that one is kept as it is, because this page could only lose what is in it.
     */
    private writes(entry: LoadedScenario, name: string): boolean {
        const version = entry.manifest.documentVersion;
        const stored = this.documents[name];
        return version !== undefined && !(stored && stored.version > version);
    }

    private giveDocument(entry: LoadedScenario): void {
        const name = entry.manifest.name;
        const stored = this.documents[name];
        if (!stored || !this.writes(entry, name)) {
            return;
        }
        try {
            entry.scenario.applyDocument(stored.data, stored.version);
        } catch (error) {
            console.error(`Could not open the document of scenario ${name}`, error);
        }
    }

    /**
     * The names of everything that is kept and loaded, always in the same order (the scenarios
     * as listed, then the others by name): the project is compared as text to tell a change.
     */
    private names(kept: Record<string, unknown>): string[] {
        const known = this.manifests.map((manifest) => manifest.name);
        const present = new Set([...Object.keys(kept), ...this.loaded.keys()]);
        const others = [...present].filter((name) => !known.includes(name)).sort();
        return [...known.filter((name) => present.has(name)), ...others];
    }
}
