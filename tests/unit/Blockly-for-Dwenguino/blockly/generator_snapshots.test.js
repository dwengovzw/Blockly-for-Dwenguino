/**
 * @jest-environment jsdom
 *
 * Snapshot tests for the code the blocks generate (REFACTORING_PLAN.md, A4.1).
 *
 * They pin today's Arduino C++ (compiled for the boards) and JavaScript (run by the simulator)
 * for every example program and for every block in the toolboxes. A failing snapshot means
 * the generated code changed: check the diff, and only if the change is intended, update the
 * snapshots with `npm run test-frontend -- -u`. The A7 Blockly upgrade is checked against them.
 */
import { expect, beforeEach, describe, test } from "@jest/globals";
import fs from "fs";
import path from "path";
import { loadBlockly, FRONTEND, REPO } from "./load_blockly.js";

/** All .xml files under a folder, relative to the repository root, sorted. */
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
 * The toolboxes: the ones of the scenarios, and three old ones the IDE no longer has
 * (tests/fixtures/old_toolboxes, removed in A12.6). Saved programs can hold the blocks they
 * offered, so their generated code stays snapshotted.
 */
const TOOLBOXES = [
    ...xmlFiles("Blockly-for-Dwenguino/DwenguinoIDE/levels"),
    ...xmlFiles("tests/fixtures/old_toolboxes"),
].sort((a, b) => path.basename(a).localeCompare(path.basename(b)));

// Loaded before the tests are collected: the block cases below depend on the defined block types.
await loadBlockly();

let workspace;

beforeEach(() => {
    DwenguinoPins.setBoard("dwenguino");
    // New variables get random ids, which some generators print: make them predictable.
    let uid = 0;
    Blockly.utils.idGenerator.TEST_ONLY.genUid = () => "uid" + uid++;
    workspace = new Blockly.Workspace();
});

function read(file) {
    return fs.readFileSync(path.join(REPO, file), "utf8");
}

describe("example programs", () => {
    test("there are example programs to check", () => {
        expect(PROGRAMS.length).toBeGreaterThanOrEqual(10);
    });

    test.each(PROGRAMS)("%s", (file) => {
        Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(read(file)), workspace);
        expect(workspace.getAllBlocks().length).toBeGreaterThan(0);
        expect(Blockly.Arduino.workspaceToCode(workspace)).toMatchSnapshot("arduino");
        expect(Blockly.JavaScript.workspaceToCode(workspace)).toMatchSnapshot("javascript");
    });
});

/**
 * The toolboxes the simulator loads (a scenario's manifest names its file): board.xml for the
 * plain board, the riding robot and the spirograph, and one for each other scenario, also the
 * hidden ones.
 */
const SCENARIO_TOOLBOXES = ["board", "socialrobot", "conveyor", "plotter", "gripper"]
    .map((name) => `Blockly-for-Dwenguino/DwenguinoIDE/levels/${name}.xml`);

/** Toolbox files that are not valid XML. */
const invalidToolboxes = [];
/** Block types a toolbox lists but no script defines any more, with the toolbox that lists them. */
const unknownTypes = [];

/**
 * Every block the toolboxes offer, keyed by toolbox, category and position, then every other
 * block type that has an Arduino generator, as a bare block. Old saved programs can still
 * contain blocks that today's toolboxes no longer offer.
 */
function blockCases() {
    const cases = [];
    const seen = new Set();
    const covered = new Set();
    for (const file of TOOLBOXES) {
        const dom = new DOMParser().parseFromString(`<toolbox>${read(file)}</toolbox>`, "text/xml");
        if (dom.querySelector("parsererror")) {
            invalidToolboxes.push(file);
            continue;
        }
        for (const block of dom.querySelectorAll("category > block")) {
            const type = block.getAttribute("type");
            if (!Blockly.Blocks[type]) {
                unknownTypes.push([file, type]);
                continue;
            }
            const xml = new XMLSerializer().serializeToString(block).replace(/ xmlns="[^"]*"/g, "");
            if (seen.has(xml)) continue;  // the toolboxes share most blocks
            seen.add(xml);
            covered.add(type);
            const category = block.parentElement.getAttribute("name") || block.parentElement.getAttribute("id");
            const index = [...block.parentElement.children].indexOf(block);
            cases.push([`${path.basename(file)} ${category} #${index} ${type}`, xml]);
        }
    }
    for (const type of Object.keys(Blockly.Blocks).sort()) {
        if (!covered.has(type) && typeof Blockly.Arduino.forBlock[type] === "function") {
            cases.push([`bare ${type}`, `<block type="${type}"></block>`]);
        }
    }
    return cases;
}

/**
 * Generate one loose block with its definitions and setup lines, as finish() adds them.
 * Blocks that cannot be generated today are snapshotted as such, so a change shows up too.
 */
function generate(generator, block) {
    if (typeof generator.forBlock[block.type] !== "function") return `(no ${generator.name_} generator)`;
    generator.init(workspace);
    const result = generator.forBlock[block.type].call(block, block, generator);
    const code = Array.isArray(result) ? result[0] : result;
    return generator.finish(code === undefined || code === null ? "" : String(code));
}

describe("blocks", () => {
    const cases = blockCases();

    test("every block in the toolboxes is covered", () => {
        expect(TOOLBOXES).toEqual(expect.arrayContaining(SCENARIO_TOOLBOXES));
        // The toolboxes the simulator loads must parse and use only existing blocks.
        expect(invalidToolboxes.filter((file) => SCENARIO_TOOLBOXES.includes(file))).toEqual([]);
        expect(unknownTypes.filter(([file]) => SCENARIO_TOOLBOXES.includes(file))).toEqual([]);
        expect(cases.length).toBeGreaterThan(100);
    });

    test.each(cases)("%s", (name, xml) => {
        let block;
        try {
            block = Blockly.Xml.domToBlock(Blockly.utils.xml.textToDom(xml), workspace);
        } catch (e) {
            expect(`(cannot be created: ${e.message})`).toMatchSnapshot("block");
            return;
        }
        expect(generate(Blockly.Arduino, block)).toMatchSnapshot("arduino");
        expect(generate(Blockly.JavaScript, block)).toMatchSnapshot("javascript");
    });
});
