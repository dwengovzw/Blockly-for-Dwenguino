/**
 * The scenarios of the simulator (REFACTORING_PLAN.md A12.4). A scenario is one folder of
 * scenario/ with a manifest; adding its manifest to SCENARIOS is all the simulator needs. The
 * scenario's own code is loaded when the user chooses it (see ScenarioManifest.load).
 *
 * The picker shows the offered scenarios in this order.
 */
import type { ScenarioManifest } from "../scenario/scenario.ts";
import { BOARD_PINS, boardHas, type BoardPart } from "../../../../../shared/types/board_pins.ts";
import type { BoardKey } from "../../../../../shared/types/boards";
import board from "../scenario/board/manifest.ts";
import spyrograph from "../scenario/spyrograph/manifest.ts";
import { moving, wall } from "../scenario/ridingrobot/manifest.ts";
import socialrobot from "../scenario/socialrobot/manifest.ts";
import conveyor from "../scenario/conveyor/manifest.ts";
import plotter from "../scenario/plotter/manifest.ts";
import gripper from "../scenario/gripper/manifest.ts";

export const SCENARIOS: ScenarioManifest[] = [board, spyrograph, moving, wall, socialrobot, conveyor, plotter, gripper];

/** The scenario of a new project, and the one that is shown when another cannot be: it fits every board. */
export const DEFAULT_SCENARIO = board.name;

/** True when the user can choose the scenario. */
export function isOffered(manifest: ScenarioManifest): boolean {
    return manifest.offered ? manifest.offered() : true;
}

/** The scenarios the user can choose, in the order of the picker. */
export function offeredScenarios(manifests: ScenarioManifest[] = SCENARIOS): ScenarioManifest[] {
    return manifests.filter(isOffered);
}

/** The manifest with this name, offered or not; null for a name that is no scenario. */
export function findScenario(name: unknown, manifests: ScenarioManifest[] = SCENARIOS): ScenarioManifest | null {
    return manifests.find((manifest) => manifest.name === name) ?? null;
}

/** The parts the scenario needs and this board does not have; none: the scenario fits the board. */
export function missingParts(manifest: ScenarioManifest, boardKey: BoardKey): BoardPart[] {
    return manifest.needs.filter((part) => !boardHas(BOARD_PINS[boardKey], part));
}

export interface ScenarioChoice {
    /** The scenario to show. */
    manifest: ScenarioManifest;
    /**
     * Set when that is not the scenario that was asked for. With a manifest: that scenario does
     * not fit the board, for want of these parts. Without: the name is of no scenario the user
     * can choose (a scenario that is gone, a file from elsewhere).
     */
    instead: { of: ScenarioManifest | null; missing: BoardPart[] } | null;
}

/** The scenario to show for a name and a board: the one with that name when it can be shown, else the plain board. */
export function chooseScenario(name: unknown, boardKey: BoardKey, manifests: ScenarioManifest[] = SCENARIOS): ScenarioChoice {
    const fallback = findScenario(DEFAULT_SCENARIO, manifests) as ScenarioManifest;
    const asked = findScenario(name, manifests);
    if (!asked || !isOffered(asked)) {
        return { manifest: fallback, instead: { of: null, missing: [] } };
    }
    const missing = missingParts(asked, boardKey);
    if (missing.length > 0) {
        return { manifest: fallback, instead: { of: asked, missing } };
    }
    return { manifest: asked, instead: null };
}

/**
 * Every function a scenario adds for the program, with the scenario that adds it. The program
 * can call each of them in every scenario: see SimulationSandbox.
 */
export function scenarioFunctionOwners(manifests: ScenarioManifest[] = SCENARIOS): Map<string, ScenarioManifest> {
    const owners = new Map<string, ScenarioManifest>();
    for (const manifest of manifests) {
        for (const name of manifest.functions) {
            if (owners.has(name)) {
                throw new Error(`The scenarios ${owners.get(name)!.name} and ${manifest.name} both add the function ${name}`);
            }
            owners.set(name, manifest);
        }
    }
    return owners;
}
