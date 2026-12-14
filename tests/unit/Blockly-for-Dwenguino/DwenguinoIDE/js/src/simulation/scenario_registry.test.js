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
    SCENARIOS, DEFAULT_SCENARIO, chooseScenario, findScenario, isOffered, missingParts, offeredScenarios, scenarioFunctionOwners,
} from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/scenario_registry.ts";
import SimulationSandbox from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/simulation_sandbox.js";
import BoardState from "../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/board_state.ts";
import { BOARDS } from "../../../../../../../shared/types/boards";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../../../..");
const IDE = path.join(REPO, "Blockly-for-Dwenguino/DwenguinoIDE");
const names = (manifests) => manifests.map((manifest) => manifest.name);

afterEach(() => {
    delete globalThis.__DWENGUINO_FEATURE_FLAGS__;
});

describe("the registry", () => {
    test("names every scenario once", () => {
        expect(new Set(names(SCENARIOS)).size).toBe(SCENARIOS.length);
        for (const manifest of SCENARIOS) {
            expect(manifest.name).toMatch(/^[a-z][a-z0-9_]*$/);
        }
    });

    test("offers the plain board first, then the scenarios a user can choose", () => {
        expect(names(offeredScenarios())).toEqual(["board", "spyrograph", "moving", "wall", "socialrobot", "conveyor"]);
        expect(isOffered(findScenario("plotter"))).toBe(false);
    });

    test("offers the gripper only when the page sets its flag", () => {
        expect(isOffered(findScenario("gripper"))).toBe(false);
        globalThis.__DWENGUINO_FEATURE_FLAGS__ = { ENABLE_GRIPPER_SCENARIO: true };
        expect(names(offeredScenarios())).toContain("gripper");
    });

    test("has a picture, a toolbox and a text for every scenario a user can get", () => {
        const messages = fs.readFileSync(path.join(REPO, "Blockly-for-Dwenguino/dashboards/js/src/localization/ide_messages.ts"), "utf8");
        globalThis.__DWENGUINO_FEATURE_FLAGS__ = { ENABLE_GRIPPER_SCENARIO: true };
        for (const manifest of offeredScenarios()) {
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
        expect(chooseScenario("moving", "dwenguino")).toEqual({ manifest: findScenario("moving"), instead: null });
        expect(chooseScenario("socialrobot", "halberd")).toEqual({ manifest: findScenario("socialrobot"), instead: null });
    });

    test("a scenario that does not fit gives the plain board, with the scenario and what the board lacks", () => {
        expect(chooseScenario("moving", "halberd")).toEqual({
            manifest: findScenario("board"),
            instead: { of: findScenario("moving"), missing: ["motors"] },
        });
    });

    test.each(["plotter", "gripper", "toaster", "", undefined, null, 7])("the name %p, which no user can choose, gives the plain board", (name) => {
        expect(chooseScenario(name, "dwenguino")).toEqual({ manifest: findScenario("board"), instead: { of: null, missing: [] } });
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
