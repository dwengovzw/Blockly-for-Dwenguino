// The loaded scenarios and what a project keeps of each (A12.4).
import { describe, expect, jest, test } from "@jest/globals";
import { ScenarioStore } from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/scenario_store.ts";

/** A scenario that keeps what it is given, as a scenario of the contract (scenario/scenario.ts). */
function fakeScenario(name) {
    const listeners = [];
    return {
        name,
        settings: {},
        document: null,
        applied: [],
        getSettings() { return this.settings; },
        applySettings(settings) { this.settings = { ...settings, checked: true }; },
        getDocument() { return this.document; },
        applyDocument(data, version) { this.applied.push([data, version]); this.document = data; },
        addStateHasChangedListener(listener) { listeners.push(listener); },
        change() { listeners.forEach((listener) => listener()); },
    };
}

/** A manifest whose folder "loads" at once; made counts how often a scenario was made. */
function manifest(name, extra = {}) {
    const made = [];
    return {
        name, label: name, icon: "", toolbox: "", needs: [], functions: [], made,
        load: async () => ({ default: { create: (logger, as) => { const scenario = fakeScenario(as); made.push(scenario); return scenario; } } }),
        ...extra,
    };
}

function setup() {
    const manifests = [manifest("board"), manifest("robot"), manifest("circuit", { documentVersion: 2 })];
    return { manifests, store: new ScenarioStore(null, manifests) };
}

describe("loading a scenario", () => {
    test("makes it once, however often it is asked for", async () => {
        const { manifests, store } = setup();
        expect(store.get("robot")).toBeNull();
        const [first, second] = await Promise.all([store.load("robot"), store.load("robot")]);
        const third = await store.load("robot");
        expect(first.scenario).toBe(second.scenario);
        expect(third.scenario).toBe(first.scenario);
        expect(first.scenario.name).toBe("robot");
        expect(first.manifest).toBe(manifests[1]);
        expect(manifests[1].made).toHaveLength(1);
        expect(store.get("robot")).toBe(first.scenario);
    });

    test("fails for a name that is no scenario", async () => {
        await expect(setup().store.load("toaster")).rejects.toThrow(/toaster/);
    });

    test("that failed can be tried again", async () => {
        let online = false;
        const flaky = manifest("flaky");
        const load = flaky.load;
        flaky.load = () => (online ? load() : Promise.reject(new Error("no connection")));
        const store = new ScenarioStore(null, [flaky]);
        await expect(store.load("flaky")).rejects.toThrow("no connection");
        expect(store.get("flaky")).toBeNull();
        online = true;
        expect((await store.load("flaky")).scenario.name).toBe("flaky");
    });

    test("gives the functions its folder has for the program", async () => {
        const measuring = manifest("measuring", { functions: ["measure"] });
        measuring.load = async () => ({ default: {
            create: (logger, name) => fakeScenario(name),
            functions: (scenario, board) => ({ measure: () => scenario.name + " on " + board }),
        } });
        const loaded = await new ScenarioStore(null, [measuring]).load("measuring");
        expect(loaded.functions("the board").measure()).toBe("measuring on the board");
    });

    test("refuses a folder that lacks a function its manifest names", async () => {
        const store = new ScenarioStore(null, [manifest("promising", { functions: ["measure"] })]);
        const loaded = await store.load("promising");
        expect(() => loaded.functions(null)).toThrow(/promising.*measure/);
    });
});

describe("the settings of a project", () => {
    const settings = () => ({ robot: { color: "red" }, circuit: { zoom: 2 }, gone: { pins: [1, 2] } });

    test("go back into the project as they came, for scenarios that are not loaded", () => {
        const { store } = setup();
        store.applySettings(settings());
        expect(store.getSettings()).toEqual(settings());
    });

    test("are given to a scenario when it is loaded, and then the scenario's own count", async () => {
        const { store } = setup();
        store.applySettings(settings());
        const { scenario } = await store.load("robot");
        expect(scenario.settings).toEqual({ color: "red", checked: true });
        scenario.settings = { color: "blue" };
        expect(store.getSettings()).toEqual({ ...settings(), robot: { color: "blue" } });
    });

    test("of a project that is opened later reach the scenarios that are loaded", async () => {
        const { store } = setup();
        const { scenario } = await store.load("robot");
        store.applySettings(settings());
        expect(scenario.settings).toEqual({ color: "red", checked: true });
        // A project without settings for it: the scenario keeps what it has.
        store.applySettings({});
        expect(scenario.settings).toEqual({ color: "red", checked: true });
    });

    test("leave out a scenario without settings, and what is no settings at all", async () => {
        const { store } = setup();
        store.applySettings({ robot: {}, circuit: "big", gone: [1], board: null });
        await store.load("board");
        expect(store.getSettings()).toEqual({});
        store.applySettings("nonsense");
        expect(store.getSettings()).toEqual({});
    });

    test("are listed in the same order whatever was loaded: the project is compared as text", async () => {
        const { store } = setup();
        store.applySettings({ zebra: { a: 1 }, circuit: { zoom: 2 }, apple: { b: 2 }, robot: { color: "red" } });
        const before = Object.keys(store.getSettings());
        expect(before).toEqual(["robot", "circuit", "apple", "zebra"]);
        await store.load("circuit");
        await store.load("board");
        expect(Object.keys(store.getSettings())).toEqual(before);
    });

    test("that a scenario refuses do not stop the others", async () => {
        const { store } = setup();
        const error = jest.spyOn(console, "error").mockImplementation(() => {});
        const { scenario: robot } = await store.load("robot");
        const { scenario: circuit } = await store.load("circuit");
        robot.applySettings = () => { throw new Error("bad settings"); };
        store.applySettings(settings());
        expect(circuit.settings).toEqual({ zoom: 2, checked: true });
        error.mockRestore();
    });
});

describe("the documents of a project", () => {
    const documents = () => ({ circuit: { version: 1, data: { parts: [1] } }, gone: { version: 3, data: [] } });

    test("go back into the project as they came, for scenarios that are not loaded", () => {
        const { store } = setup();
        store.applyDocuments(documents());
        expect(store.getDocuments()).toEqual(documents());
    });

    test("that cannot be saved are left out", () => {
        const { store } = setup();
        store.applyDocuments({ ...documents(), broken: { version: 1, data: { $where: 1 } } });
        expect(store.getDocuments()).toEqual(documents());
        store.applyDocuments(undefined);
        expect(store.getDocuments()).toEqual({});
    });

    test("a scenario gets its document with the version it was saved in, and writes its own version", async () => {
        const { store } = setup();
        store.applyDocuments(documents());
        const { scenario } = await store.load("circuit");
        expect(scenario.applied).toEqual([[{ parts: [1] }, 1]]);
        scenario.document = { parts: [1, 2] };
        expect(store.getDocuments()).toEqual({ circuit: { version: 2, data: { parts: [1, 2] } }, gone: { version: 3, data: [] } });
    });

    test("a scenario in which nothing is built has no document", async () => {
        const { store } = setup();
        const { scenario } = await store.load("circuit");
        expect(store.getDocuments()).toEqual({});
        scenario.document = { parts: [] };
        expect(store.getDocuments()).toEqual({ circuit: { version: 2, data: { parts: [] } } });
        scenario.document = null;
        expect(store.getDocuments()).toEqual({});
    });

    test("a document of a newer version than the page knows is kept as it is, and the scenario does not get it", async () => {
        const { store } = setup();
        const newer = { circuit: { version: 3, data: { parts: [1], shape: "new" } } };
        store.applyDocuments(newer);
        const { scenario } = await store.load("circuit");
        expect(scenario.applied).toEqual([]);
        scenario.document = { parts: [] };
        expect(store.getDocuments()).toEqual(newer);
    });

    test("a scenario without documents is never asked for one, and one of the project under its name is kept", async () => {
        const { store } = setup();
        const kept = { robot: { version: 1, data: { arms: 2 } } };
        store.applyDocuments(kept);
        const { scenario } = await store.load("robot");
        scenario.getDocument = () => { throw new Error("not asked"); };
        expect(scenario.applied).toEqual([]);
        expect(store.getDocuments()).toEqual(kept);
    });

    test("of a project that is opened later reach the scenarios that are loaded", async () => {
        const { store } = setup();
        const { scenario } = await store.load("circuit");
        store.applyDocuments(documents());
        expect(scenario.applied).toEqual([[{ parts: [1] }, 1]]);
    });
});

describe("a change in a scenario", () => {
    test("is told to the listeners of the store", async () => {
        const { store } = setup();
        const heard = jest.fn();
        store.addStateHasChangedListener(heard);
        const { scenario } = await store.load("robot");
        expect(heard).not.toHaveBeenCalled();
        scenario.change();
        expect(heard).toHaveBeenCalledTimes(1);
    });

    test("is not what a scenario does with the project's own values when it is loaded", async () => {
        const noisy = manifest("noisy");
        noisy.load = async () => ({ default: { create: (logger, name) => {
            const scenario = fakeScenario(name);
            const apply = scenario.applySettings;
            scenario.applySettings = function (settings) { apply.call(this, settings); this.change(); };
            return scenario;
        } } });
        const store = new ScenarioStore(null, [noisy]);
        const heard = jest.fn();
        store.addStateHasChangedListener(heard);
        store.applySettings({ noisy: { color: "red" } });
        await store.load("noisy");
        expect(heard).not.toHaveBeenCalled();
    });
});
