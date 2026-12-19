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
import BoardState from "../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/board_state.ts";
import SimulationSandbox from "../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/simulation_sandbox.js";
import { scenarioFunctionOwners } from "../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/scenario_registry.ts";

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
 * What the board has to say about a program on the Dwenguino (REFACTORING_PLAN.md, A12.3); a
 * program that is not listed gets no note. The exercise writes to LCD row 2 and the board has rows
 * 0 and 1: the text is on the last row, as on the real board.
 */
const NOTES = {
    "Blockly-for-Dwenguino/DwenguinoIDE/exercise_templates/Workshop1/name_on_lcd.xml": [{ id: "lcdRow", row: 2, rows: 2 }],
    // The gripper blocks, run here without the gripper scenario: the note names it, since it is offered (A17.8).
    "tests/fixtures/block_programs/gripper_arm_commands.xml": [{ id: "otherScenario", scenario: "gripper" }],
    "tests/fixtures/block_programs/gripper_sensors.xml": [{ id: "otherScenario", scenario: "gripper" }],
};

const BOARDS = ["dwenguino", "dwenguino_v3", "halberd"];
// The toolboxes of the scenarios, and the old ones whose blocks saved programs can still hold.
const TOOLBOXES = [...xmlFiles("Blockly-for-Dwenguino/DwenguinoIDE/levels"), ...xmlFiles("tests/fixtures/old_toolboxes")];

await loadBlockly();

let workspace;
beforeEach(() => {
    DwenguinoPins.setBoard("dwenguino");
    workspace = new Blockly.Workspace();
});

function runnerFor(board) {
    return new ProgramRunner({
        // With the functions of every scenario, as in the IDE: outside its scenario one does nothing and the user is told.
        functions: new SimulationSandbox(board, scenarioFunctionOwners()).programFunctions(),
        constants: BoardState.pinConstants(),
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
        const board = new BoardState("dwenguino");
        const runner = runnerFor(board);
        runner.load(generateProgram(workspace));

        // In real time: two seconds of the program.
        for (let t = 0; t < 2000 && !runner.ended; t += 16) {
            runner.frame(16, "realtime");
        }
        expect(runner.error?.message ?? null).toBe(null);
        expect(board.getNotes()).toEqual(NOTES[file] ?? []);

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
        expect(runner.error?.message ?? null).toBe(null);
        expect(seen.size).toBeGreaterThan(0);
        for (const id of seen) {
            expect(workspace.getBlockById(id)).not.toBe(null);
        }
    });

    test.each(BOARDS.filter((key) => key !== "dwenguino"))("every example program runs on the %s board too, without an error", (key) => {
        for (const file of PROGRAMS.filter((program) => !NOT_COMPLETE.includes(program))) {
            const programWorkspace = new Blockly.Workspace();
            Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(fs.readFileSync(path.join(REPO, file), "utf8")), programWorkspace);
            const board = new BoardState(key);
            const runner = runnerFor(board);
            runner.load(generateProgram(programWorkspace));
            for (let t = 0; t < 1000 && !runner.ended; t += 16) {
                runner.frame(16, "realtime");
            }
            expect([file, runner.error?.message ?? null]).toEqual([file, null]);
            // What the board lacks is a note, never a stop.
            for (const note of board.getNotes()) {
                expect(["lcdRow", "missingPart", "missingPin", "sharedPin", "otherScenario"]).toContain(note.id);
            }
            programWorkspace.dispose();
        }
    });

    test("the Halberd tells what it lacks for the example programs: an LCD and motors", () => {
        const notes = new Set();
        for (const file of PROGRAMS.filter((program) => !NOT_COMPLETE.includes(program))) {
            const programWorkspace = new Blockly.Workspace();
            Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(fs.readFileSync(path.join(REPO, file), "utf8")), programWorkspace);
            const board = new BoardState("halberd");
            const runner = runnerFor(board);
            runner.load(generateProgram(programWorkspace));
            for (let t = 0; t < 1000 && !runner.ended; t += 16) {
                runner.frame(16, "realtime");
            }
            board.getNotes().forEach((note) => notes.add(JSON.stringify(note)));
            programWorkspace.dispose();
        }
        expect(notes).toContain(JSON.stringify({ id: "missingPart", part: "lcd" }));
        expect(notes).toContain(JSON.stringify({ id: "missingPart", part: "motors" }));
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

/**
 * Every function a block of the toolboxes calls in the simulator exists, and every pin it names
 * is a pin of a board: a block the generator and the simulator disagree on would stop a program.
 */
describe("the blocks of the toolboxes in the simulator", () => {
    // The functions of the board, and the ones the scenarios add (scenario_registry.ts).
    const functions = new SimulationSandbox(new BoardState(), scenarioFunctionOwners()).programFunctions();
    const constants = BoardState.pinConstants();

    /** The JavaScript of every block the toolboxes offer, with the name of its toolbox and type. */
    function blockCodes() {
        const codes = [];
        const seen = new Set();
        for (const file of TOOLBOXES) {
            const dom = new DOMParser().parseFromString(`<toolbox>${fs.readFileSync(path.join(REPO, file), "utf8")}</toolbox>`, "text/xml");
            if (dom.querySelector("parsererror")) {
                continue;
            }
            for (const element of dom.querySelectorAll("category > block")) {
                const type = element.getAttribute("type");
                const xml = new XMLSerializer().serializeToString(element).replace(/ xmlns="[^"]*"/g, "");
                if (seen.has(xml) || !Blockly.Blocks[type] || typeof Blockly.JavaScript.forBlock[type] !== "function") {
                    continue;
                }
                seen.add(xml);
                const blockWorkspace = new Blockly.Workspace();
                try {
                    const block = Blockly.Xml.domToBlock(Blockly.utils.xml.textToDom(xml), blockWorkspace);
                    Blockly.JavaScript.init(blockWorkspace);
                    const result = Blockly.JavaScript.forBlock[type].call(block, block, Blockly.JavaScript);
                    const code = Array.isArray(result) ? result[0] : result;
                    codes.push([`${path.basename(file)} ${type}`, Blockly.JavaScript.finish(String(code ?? ""))]);
                } catch (e) {
                    // a block that cannot be made or generated alone is in the generator snapshots as such
                } finally {
                    blockWorkspace.dispose();
                }
            }
        }
        return codes;
    }

    test("call only functions the simulator has", () => {
        const codes = blockCodes();
        expect(codes.length).toBeGreaterThan(100);
        const missing = new Set();
        for (const [name, code] of codes) {
            for (const match of code.matchAll(/DwenguinoSimulation\.(\w+)\(/g)) {
                // The wait is the runner's own (program_runner.ts).
                if (match[1] !== "sleep" && typeof functions[match[1]] !== "function") {
                    missing.add(`${name}: ${match[1]}`);
                }
            }
        }
        expect([...missing]).toEqual([]);
    });

    test("name a pin by a name the boards know", () => {
        const unknown = new Set();
        for (const [name, code] of blockCodes()) {
            // A pin is a quoted name of capitals, digits and underscores that starts with a letter.
            for (const match of code.matchAll(/'([A-Z][A-Z0-9_]*\d[A-Z0-9_]*|BUZZER|SW_[NESWC])'/g)) {
                if (!(match[1] in constants)) {
                    unknown.add(`${name}: ${match[1]}`);
                }
            }
        }
        expect([...unknown]).toEqual([]);
    });
});
