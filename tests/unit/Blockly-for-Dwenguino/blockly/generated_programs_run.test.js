/**
 * @jest-environment jsdom
 *
 * Every example program runs in the simulator's interpreter (REFACTORING_PLAN.md, A12.2): the
 * JavaScript the blocks generate is ES5 that JS-Interpreter can read, it calls only functions the
 * simulator has, and the block markers in it name blocks of the program.
 */
import { expect, beforeEach, describe, test } from "@jest/globals";
import fs from "fs";
import path from "path";
import { loadBlockly, REPO } from "./load_blockly.js";
import { ProgramRunner, ProgramSyntaxError } from "../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/program_runner.ts";
import { generateProgram } from "../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/program_code.ts";
import BoardState from "../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/board_state.js";
import SimulationSandbox from "../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/simulation_sandbox.js";

function xmlFiles(folder) {
    const out = [];
    const walk = (dir) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) walk(full);
            else if (entry.name.endsWith(".xml")) out.push(path.relative(REPO, full));
        }
    };
    walk(path.join(REPO, folder));
    return out;
}

const PROGRAMS = [
    ...xmlFiles("Blockly-for-Dwenguino/DwenguinoIDE/exercise_templates"),
    ...xmlFiles("tests/fixtures/block_programs"),
    ...xmlFiles("tests/integration/frontend/test_block_programs"),
];

/**
 * Programs with a block that has an empty input (a block in the file does not fit the input it
 * was saved in): the simulator refuses them and names the block.
 */
const NOT_COMPLETE = ["tests/integration/frontend/test_block_programs/leds_loop_test.xml"];

/**
 * Programs that the simulator stops with a message. The exercise writes to LCD row 2; the board has
 * rows 0 and 1. (The real board writes such a text on its last row; see the note with A12.2 in the plan.)
 */
const STOPS_WITH = {
    "Blockly-for-Dwenguino/DwenguinoIDE/exercise_templates/Workshop1/name_on_lcd.xml": BoardState.errors.lcdRow,
};

await loadBlockly();

let workspace;
beforeEach(() => {
    DwenguinoPins.setBoard("dwenguino");
    workspace = new Blockly.Workspace();
});

function runnerFor(board) {
    return new ProgramRunner({
        functions: new SimulationSandbox(board).programFunctions(),
        constants: board.getPinMapping(),
        scenarioStep() {},
        now: () => 0,
    });
}

describe("the example programs in the simulator's interpreter", () => {
    test("there are example programs to run", () => {
        expect(PROGRAMS.length).toBeGreaterThanOrEqual(10);
    });

    test.each(PROGRAMS.filter((file) => !NOT_COMPLETE.includes(file)))("%s runs", (file) => {
        Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(fs.readFileSync(path.join(REPO, file), "utf8")), workspace);
        const runner = runnerFor(new BoardState());
        runner.load(generateProgram(workspace));

        // In real time: two seconds of the program.
        for (let t = 0; t < 2000 && !runner.ended; t += 16) {
            runner.frame(16, "realtime");
        }
        expect(runner.error?.message ?? null).toBe(STOPS_WITH[file] ?? null);

        // Block by block: every block the program comes to is a block of the workspace.
        runner.load(generateProgram(workspace));
        const seen = new Set();
        for (let i = 0; i < 150 && !runner.ended; i++) {
            runner.step();
            for (let wait = 0; runner.stepping && wait < 2000; wait++) {
                runner.frame(50, "realtime"); // a block that waits: play the wait
            }
            if (runner.currentBlock) {
                seen.add(runner.currentBlock);
            }
        }
        expect(runner.error?.message ?? null).toBe(STOPS_WITH[file] ?? null);
        expect(seen.size).toBeGreaterThan(0);
        for (const id of seen) {
            expect(workspace.getBlockById(id)).not.toBe(null);
        }
    });

    test.each(NOT_COMPLETE)("%s is refused, and the block with the empty input is named", (file) => {
        Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(fs.readFileSync(path.join(REPO, file), "utf8")), workspace);
        let error = null;
        try {
            runnerFor(new BoardState()).load(generateProgram(workspace));
        } catch (e) {
            error = e;
        }
        expect(error).toBeInstanceOf(ProgramSyntaxError);
        expect(workspace.getBlockById(error.blockId).type).toBe("output_set_pin");
    });

    test("the code that is logged has no block markers", () => {
        Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(fs.readFileSync(path.join(REPO, PROGRAMS[0]), "utf8")), workspace);
        expect(generateProgram(workspace)).toContain("highlightBlock(");
        expect(Blockly.JavaScript.workspaceToCode(workspace)).not.toContain("highlightBlock(");
    });
});
