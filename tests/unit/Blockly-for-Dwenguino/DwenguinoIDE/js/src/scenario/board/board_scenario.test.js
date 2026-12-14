/**
 * @jest-environment jsdom
 */
// The scenario with only the board (A12.4).
import { beforeEach, describe, expect, test } from "@jest/globals";
import boardManifest from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/board/manifest.ts";
import BoardState from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/board_state.ts";

let scenario;
beforeEach(async () => {
    globalThis.DwengoUI = { t: (id) => id };
    document.body.innerHTML = '<div id="panes"><p>what another scenario left</p></div>';
    const module = (await boardManifest.load()).default;
    scenario = module.create(null, boardManifest.name);
});

describe("the plain board", () => {
    test("is part of the page: it is there without anything to load", async () => {
        let loaded = false;
        boardManifest.load().then(() => { loaded = true; });
        await Promise.resolve();
        expect(loaded).toBe(true);
        expect(boardManifest.needs).toEqual([]);
        expect(boardManifest.functions).toEqual([]);
    });

    test("shows the picture of the selected board, and nothing of the scenario before", () => {
        scenario.init(new BoardState("dwenguino"), "panes");
        expect(document.querySelector("#panes p")).toBeNull();
        expect(document.getElementById("sim_board").className).toContain("sim_board_dwenguino");
        expect(document.querySelectorAll(".sim_light")).toHaveLength(9); // LED 0 to 7 and LED 13
        expect(document.getElementById("sim_lcds")).not.toBeNull();
        expect(document.getElementById("sim_rgb_led")).toBeNull();
    });

    test("shows the Halberd as a Halberd", () => {
        scenario.init(new BoardState("halberd"), "panes");
        expect(document.getElementById("sim_board").className).toContain("sim_board_halberd");
        expect(document.getElementById("sim_lcds")).toBeNull();
        expect(document.getElementById("sim_rgb_led")).not.toBeNull();
    });

    test("a step shows what the program did, and Stop clears it", () => {
        const board = new BoardState("dwenguino");
        scenario.init(board, "panes");
        board.setLedState(3, 1);
        board.setLcdContent(0, "hello           ");
        board.tick();
        scenario.update(16, board);
        expect(document.getElementById("sim_light_3").className).toContain("sim_light_on");
        expect(document.getElementById("sim_lcd_row0").textContent.trim()).toBe("hello");
        board.resetBoard();
        scenario.reset(board);
        scenario.render(board);
        expect(document.getElementById("sim_light_3").className).toContain("sim_light_off");
        expect(document.getElementById("sim_lcd_row0").textContent.trim()).toBe("");
    });

    test("a board button that is pressed reaches the board at the next step", () => {
        const board = new BoardState("dwenguino");
        scenario.init(board, "panes");
        scenario.setRunState("running");
        document.getElementById("sim_button_N").dispatchEvent(new Event("pointerdown", { bubbles: true }));
        scenario.update(16, board);
        expect(board.getButtonState(0)).toBe(0);
        window.dispatchEvent(new Event("pointerup"));
        scenario.update(16, board);
        expect(board.getButtonState(0)).toBe(1);
    });

    test("leaves nothing in the pane when the user goes to another scenario, and can be shown again", () => {
        const board = new BoardState("dwenguino");
        scenario.init(board, "panes");
        scenario.destroy();
        expect(document.getElementById("panes").children).toHaveLength(0);
        scenario.init(board, "panes");
        expect(document.querySelectorAll("#sim_board")).toHaveLength(1);
    });

    test("keeps nothing in the project", () => {
        expect(scenario.getSettings()).toEqual({});
        expect(scenario.getDocument()).toBeNull();
    });
});
