/**
 * "Save as picture" of the project menu (REFACTORING_PLAN.md A15.1): a picture of the blocks, of
 * what the simulator shows, or of both on one sheet, as PNG or SVG or on the clipboard. The
 * dialog is DwengoUI.savePicture (dashboards/js/src/components/ide/picture_dialog.ts); this file
 * makes the pictures it shows.
 */
import type { Scenario } from "../../scenario/scenario.ts";
import { blocksPicture, type BlocksSelection, type BlocksWorkspace } from "./blocks_picture.ts";
import { panePicture } from "./pane_picture.ts";
import { toPng } from "./raster.ts";
import { listPicture, pictureFileName, sheet, type CountedList, type Picture, type Sheet } from "./sheet.ts";

declare const DwengoUI: {
    savePicture(options: {
        blocks: boolean;
        scene: string | null;
        partsList: boolean;
        make(what: "blocks" | "scene" | "both", withPartsList: boolean): Promise<Sheet | null>;
        toPng(sheet: Sheet): Promise<Blob>;
        details(): { title: string; facts: string[]; code: { name: string; text: string; generated?: boolean }[]; list: CountedList | null };
        fileName(extension: "png" | "svg"): string;
    }): unknown;
};

export interface PictureSources {
    /** The blocks; null when the project is code (the text view). */
    workspace: BlocksWorkspace | null;
    selection?: BlocksSelection;
    /** The scenario the simulator shows and its pane; null when the simulator is closed. */
    scenario: Scenario | null;
    pane: HTMLElement | null;
    /** The scenario's name for the user. */
    scenarioLabel: string;
    /** Draws the scenario anew, right before a picture of its pane is taken. */
    redraw?: () => void;
    projectName: string;
    /** The board's name for the user. */
    boardLabel: string;
    /** The project's code, a file each: of a blocks project the code its blocks make. */
    code(): { name: string; text: string; generated?: boolean }[];
}

/** What the simulator shows: the scenario's own drawing, or else its pane as the browser shows it. */
async function scenePicture(sources: PictureSources): Promise<Picture | null> {
    if (!sources.scenario || !sources.pane || sources.pane.getClientRects().length === 0) {
        return null;
    }
    return sources.scenario.getPicture ? sources.scenario.getPicture() : panePicture(sources.pane, sources.redraw);
}

/**
 * The picture of the whole project without a dialog (A15.14): the blocks and what the simulator
 * shows on one sheet, as PNG. Null when there is nothing to draw (a project of code with the
 * simulator closed).
 */
export async function projectPicture(sources: PictureSources): Promise<Blob | null> {
    const pictures = [
        sources.workspace ? await blocksPicture(sources.workspace) : null,
        await scenePicture(sources),
    ].filter((picture): picture is Picture => picture !== null);
    return pictures.length > 0 ? toPng(sheet(pictures)) : null;
}

/** Opens the dialog, which offers what a picture can be made of at this moment. */
export function savePicture(sources: PictureSources): void {
    const scene = sources.scenario !== null && sources.pane !== null && sources.pane.getClientRects().length > 0;
    DwengoUI.savePicture({
        blocks: sources.workspace !== null,
        scene: scene ? sources.scenarioLabel : null,
        partsList: scene && typeof sources.scenario?.getPartsList === "function",
        make: async (what, withPartsList) => {
            const sceneShown = what !== "blocks" ? await scenePicture(sources) : null;
            const list = sceneShown && withPartsList ? sources.scenario?.getPartsList?.() ?? null : null;
            const pictures = [
                what !== "scene" && sources.workspace ? await blocksPicture(sources.workspace, sources.selection) : null,
                sceneShown,
                list ? listPicture(list) : null,
            ].filter((picture): picture is Picture => picture !== null);
            return pictures.length > 0 ? sheet(pictures) : null;
        },
        toPng,
        details: () => ({
            title: sources.projectName,
            facts: [sources.boardLabel, ...(sources.scenarioLabel ? [sources.scenarioLabel] : [])],
            code: sources.code(),
            list: scene ? sources.scenario?.getPartsList?.() ?? null : null,
        }),
        fileName: (extension) => pictureFileName(sources.projectName, extension),
    });
}
