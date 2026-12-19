/**
 * @jest-environment jsdom
 */
// The scenarios of the simulator (A12.4): what the registry says of them, and that every folder
// gives what its manifest promises.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { afterEach, describe, expect, test } from "@jest/globals";
import {
    SCENARIOS, DEFAULT_SCENARIO, chooseScenario, extraScenarios, findScenario, isOffered, missingParts, offeredScenarios,
    scenarioFunctionOwners,
} from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/scenario_registry.ts";
import SimulationSandbox from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/simulation_sandbox.js";
import BoardState from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/board_state.ts";
import { BOARDS } from "../../../../../../../shared/types/boards";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../../../..");
const IDE = path.join(REPO, "Blockly-for-Dwenguino/DwenguinoIDE");
const names = (manifests) => manifests.map((manifest) => manifest.name);

/** The page as a server with this EXTRA_SCENARIOS setting gives it. */
const siteOffers = (...extra) => { globalThis.globalSettings = { extraScenarios: extra }; };

afterEach(() => {
    delete globalThis.globalSettings;
});

describe("the registry", () => {
    test("names every scenario once", () => {
        expect(new Set(names(SCENARIOS)).size).toBe(SCENARIOS.length);
        for (const manifest of SCENARIOS) {
            expect(manifest.name).toMatch(/^[a-z][a-z0-9_]*$/);
        }
    });

    test("offers the plain board first, then the scenarios a user can choose", () => {
        expect(names(offeredScenarios())).toEqual(["board", "spyrograph", "moving", "wall", "socialrobot", "breadboard", "gripper"]);
    });

    test("keeps the conveyor and the plotter, hidden (A12.6); the gripper is offered (A17.8)", () => {
        for (const name of ["conveyor", "plotter"]) {
            expect(findScenario(name).hidden).toBe(true);
            expect(isOffered(findScenario(name))).toBe(false);
        }
        expect(names(SCENARIOS.filter((manifest) => manifest.hidden))).toEqual(["conveyor", "plotter"]);
        expect(isOffered(findScenario("gripper"))).toBe(true);
    });

    test("the breadboard is offered since it runs with the program, and fits the boards with the expansion connector (A12.9)", () => {
        const breadboard = findScenario("breadboard");
        expect(isOffered(breadboard)).toBe(true);
        expect(names(offeredScenarios())).toEqual(["board", "spyrograph", "moving", "wall", "socialrobot", "breadboard", "gripper"]);
        expect(missingParts(breadboard, "dwenguino")).toEqual([]);
        expect(missingParts(breadboard, "dwenguino_v3")).toEqual([]);
        expect(missingParts(breadboard, "halberd")).toEqual(["expansion"]);
        expect(chooseScenario("breadboard", "halberd").manifest.name).toBe("board");
    });

    test("offers a hidden scenario on a site whose setting names it, after the others", () => {
        siteOffers("conveyor");
        expect(names(offeredScenarios())).toEqual(["board", "spyrograph", "moving", "wall", "socialrobot", "breadboard", "conveyor", "gripper"]);
        siteOffers("plotter", "conveyor");
        expect(names(offeredScenarios())).toEqual(["board", "spyrograph", "moving", "wall", "socialrobot", "breadboard", "conveyor", "plotter", "gripper"]);
    });

    test("reads the site's setting with care: only a list of names counts", () => {
        expect(extraScenarios()).toEqual([]); // a page without the setting
        for (const value of [undefined, null, "conveyor", { conveyor: true }, 7]) {
            globalThis.globalSettings = { extraScenarios: value };
            expect(extraScenarios()).toEqual([]);
            expect(isOffered(findScenario("conveyor"))).toBe(false);
        }
        globalThis.globalSettings = { extraScenarios: ["conveyor", 7, null, "toaster"] };
        expect(extraScenarios()).toEqual(["conveyor", "toaster"]);
        expect(names(offeredScenarios())).toEqual(["board", "spyrograph", "moving", "wall", "socialrobot", "breadboard", "conveyor", "gripper"]);
        globalThis.globalSettings = null;
        expect(extraScenarios()).toEqual([]);
    });

    test("has a picture, a toolbox and a text for every scenario, also the hidden ones", () => {
        const messages = fs.readFileSync(path.join(REPO, "Blockly-for-Dwenguino/dashboards/js/src/localization/ide_messages.ts"), "utf8");
        for (const manifest of SCENARIOS) {
            expect(fs.existsSync(path.join(IDE, "img/scenarios", manifest.icon))).toBe(true);
            expect(fs.existsSync(path.join(IDE, "levels", manifest.toolbox))).toBe(true);
            expect(messages).toContain('"' + manifest.label + '"');
        }
    });

    test("finds a scenario by its name, and nothing for another name", () => {
        expect(findScenario("wall").name).toBe("wall");
        expect(findScenario("toaster")).toBeNull();
        expect(findScenario(undefined)).toBeNull();
        expect(findScenario("__proto__")).toBeNull();
    });
});

describe("a scenario and the selected board", () => {
    test("the default scenario fits every board", () => {
        for (const board of Object.keys(BOARDS)) {
            expect(missingParts(findScenario(DEFAULT_SCENARIO), board)).toEqual([]);
        }
    });

    test("the scenarios with motors do not fit the Halberd, which has none", () => {
        for (const name of ["moving", "wall", "spyrograph", "conveyor"]) {
            expect(missingParts(findScenario(name), "dwenguino")).toEqual([]);
            expect(missingParts(findScenario(name), "dwenguino_v3")).toEqual([]);
            expect(missingParts(findScenario(name), "halberd")).toEqual(["motors"]);
        }
        expect(missingParts(findScenario("socialrobot"), "halberd")).toEqual([]);
    });

    test("a scenario that fits is the one that is shown", () => {
        expect(chooseScenario("moving", "dwenguino")).toEqual({ manifest: findScenario("moving"), project: "moving", instead: null });
        expect(chooseScenario("socialrobot", "halberd")).toEqual({ manifest: findScenario("socialrobot"), project: "socialrobot", instead: null });
    });

    test("a scenario that does not fit gives the plain board, with the scenario and what the board lacks", () => {
        expect(chooseScenario("moving", "halberd")).toEqual({
            manifest: findScenario("board"),
            project: "board",
            instead: { of: findScenario("moving"), missing: ["motors"], hidden: false },
        });
    });

    test.each(["toaster", "", undefined, null, 7])("the name %p, which is no scenario, gives the plain board", (name) => {
        expect(chooseScenario(name, "dwenguino")).toEqual({
            manifest: findScenario("board"),
            project: "board",
            instead: { of: null, missing: [], hidden: false },
        });
    });

    test.each(["conveyor", "plotter"])("the hidden scenario %s gives the plain board, and the project keeps its scenario", (name) => {
        expect(chooseScenario(name, "dwenguino")).toEqual({
            manifest: findScenario("board"),
            project: name,
            instead: { of: findScenario(name), missing: [], hidden: true },
        });
    });

    test("on a site that offers it, a hidden scenario is shown as any other", () => {
        siteOffers("conveyor");
        expect(chooseScenario("conveyor", "dwenguino")).toEqual({ manifest: findScenario("conveyor"), project: "conveyor", instead: null });
        // And it follows the board as any other: the conveyor needs the motors.
        expect(chooseScenario("conveyor", "halberd")).toEqual({
            manifest: findScenario("board"),
            project: "board",
            instead: { of: findScenario("conveyor"), missing: ["motors"], hidden: false },
        });
    });
});

describe("the functions scenarios add for the program", () => {
    test("each belongs to one scenario", () => {
        const owners = scenarioFunctionOwners();
        expect(owners.get("rgbColorSensor").name).toBe("conveyor");
        expect(owners.get("ledmatrixDisplaySegment").name).toBe("socialrobot");
        expect(owners.get("drawRobotLine").name).toBe("plotter");
        expect(owners.size).toBe(SCENARIOS.reduce((sum, manifest) => sum + manifest.functions.length, 0));
    });

    test("two scenarios cannot add the same function", () => {
        const one = { name: "one", functions: ["measure"] };
        const two = { name: "two", functions: ["measure"] };
        expect(() => scenarioFunctionOwners([one, two])).toThrow(/one and two.*measure/);
    });

    test("none has the name of a function of the board", () => {
        expect(() => new SimulationSandbox(new BoardState(), scenarioFunctionOwners()).programFunctions()).not.toThrow();
    });
});
