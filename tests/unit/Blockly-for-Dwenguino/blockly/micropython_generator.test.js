/**
 * @jest-environment jsdom
 *
 * The MicroPython the blocks give for the Dwenguino V3 (REFACTORING_PLAN.md, A18.5): a snapshot
 * for every block of the toolboxes that board has and for the example programs, and Python
 * itself (python3, when this machine has it) must accept each of them. After an intended change:
 * `npm run test-frontend -- -u`, and read the diff.
 */
import { expect, beforeEach, describe, test } from "@jest/globals";
import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";
import { loadBlockly, REPO } from "./load_blockly.js";

/** The toolboxes a Dwenguino V3 has: the plain board's and the social robot's. */
const TOOLBOXES = ["board", "socialrobot"].map((name) => `Blockly-for-Dwenguino/DwenguinoIDE/levels/${name}.xml`);
const PROGRAM_FOLDER = "tests/fixtures/block_programs";
const PROGRAMS = fs.readdirSync(path.join(REPO, PROGRAM_FOLDER)).filter((name) => name.endsWith(".xml")).sort();

await loadBlockly();

const read = (file) => fs.readFileSync(path.join(REPO, file), "utf8");
let workspace;

beforeEach(() => {
    DwenguinoPins.setBoard("dwenguino_v3");
    let uid = 0;
    Blockly.utils.idGenerator.TEST_ONLY.genUid = () => "uid" + uid++;
    workspace = new Blockly.Workspace();
});

/** Every block the toolboxes offer, with its shadow blocks, once. */
function toolboxBlocks() {
    const cases = [];
    const seen = new Set();
    for (const file of TOOLBOXES) {
        const dom = new DOMParser().parseFromString(`<toolbox>${read(file)}</toolbox>`, "text/xml");
        for (const block of dom.querySelectorAll("category > block")) {
            const xml = new XMLSerializer().serializeToString(block).replace(/ xmlns="[^"]*"/g, "");
            if (seen.has(xml)) continue;
            seen.add(xml);
            const category = block.parentElement.getAttribute("name") || block.parentElement.getAttribute("id");
            const index = [...block.parentElement.children].indexOf(block);
            cases.push([`${path.basename(file)} ${category} #${index} ${block.getAttribute("type")}`, xml]);
        }
    }
    return cases;
}

/** One loose block as a program: its code with the imports and parts it needs. */
function generate(block) {
    const generator = Blockly.MicroPython;
    generator.init(workspace);
    const result = generator.forBlock[block.type].call(block, block, generator);
    const code = Array.isArray(result) ? result[0] : result;
    return generator.finish(code === undefined || code === null ? "" : String(code));
}

const programFromXml = (xml) => {
    Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(xml), workspace);
    return Blockly.MicroPython.workspaceToCode(workspace);
};
const program = (blocks) => programFromXml(`<xml>${blocks}</xml>`);
const inLoop = (blocks) => program(`<block type="setup_loop_structure"><statement name="LOOP">${blocks}</statement></block>`);
const number = (value) => `<block type="math_number"><field name="NUM">${value}</field></block>`;

/** What Python says about each program: [] when it accepts all. Null when this machine has no python3. */
function pythonErrors(programs) {
    const script = "import json,sys\nbad=[]\nfor name,code in json.load(sys.stdin):\n    try:\n        compile(code,name,'exec')\n    except SyntaxError as e:\n        bad.append(name+': '+str(e))\nprint(json.dumps(bad))";
    const run = spawnSync("python3", ["-c", script], { input: JSON.stringify(programs), encoding: "utf8" });
    return run.error || run.status !== 0 ? null : JSON.parse(run.stdout);
}

const generated = [];

describe("every block of the Dwenguino V3's toolboxes", () => {
    const cases = toolboxBlocks();

    test("has MicroPython", () => {
        expect(cases.length).toBeGreaterThan(50);
        const types = new Set();
        for (const file of TOOLBOXES) {
            for (const match of read(file).matchAll(/<(?:block|shadow) type="([^"]+)"/g)) types.add(match[1]);
        }
        expect([...types].filter((type) => typeof Blockly.MicroPython.forBlock[type] !== "function")).toEqual([]);
    });

    test.each(cases)("%s", (name, xml) => {
        const code = generate(Blockly.Xml.domToBlock(Blockly.utils.xml.textToDom(xml), workspace));
        generated.push([name, code]);
        expect(code).toMatchSnapshot();
    });
});

describe("example programs", () => {
    test.each(PROGRAMS)("%s", (file) => {
        Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(read(path.join(PROGRAM_FOLDER, file))), workspace);
        const missing = Blockly.MicroPython.unsupportedBlocks(workspace);
        if (missing.length) {
            // A program with a block the V3 with Python does not have: it is named, not generated.
            expect(missing).toMatchSnapshot("blocks without MicroPython");
            return;
        }
        const code = Blockly.MicroPython.workspaceToCode(workspace);
        generated.push([file, code]);
        expect(code).toMatchSnapshot();
    });
});

describe("a program reads as Python", () => {
    test("setup runs once, the loop for ever; an empty loop gives no while", () => {
        const led = `<block type="dwenguino_set_led"><value name="LED"><block type="dwenguino_led_pins"><field name="LED_NUMBER">3</field></block></value>
            <value name="LED_STATE"><block type="dwenguino_on_off"><field name="LED_ON_OFF">ON</field></block></value></block>`;
        const wait = `<block type="dwenguino_delay"><value name="DELAY_TIME">${number(500)}</value></block>`;
        const code = program(`<block type="setup_loop_structure"><statement name="SETUP">${led}</statement><statement name="LOOP">${wait}</statement></block>`);
        expect(code).toBe("from dwenguino import *\nimport time\n\nleds[3].on()\n\nwhile True:\n    time.sleep(0.5)\n");
        workspace.clear();
        expect(program(`<block type="setup_loop_structure"><statement name="SETUP">${led}</statement></block>`)).toBe("from dwenguino import *\n\nleds[3].on()\n");
    });

    test("a button compared with 'pressed' is a question to the button", () => {
        const compare = (op, state) => `<block type="controls_if"><value name="IF0"><block type="logic_compare"><field name="OP">${op}</field>
            <value name="A"><block type="dwenguino_digital_read_switch"><field name="SWITCH">SW_N</field></block></value>
            <value name="B"><block type="dwenguino_pressed"><field name="BOOL">${state}</field></block></value></block></value></block>`;
        expect(inLoop(compare("EQ", "PRESSED"))).toContain("    if button.north.is_pressed():\n        pass\n");
        workspace.clear();
        expect(inLoop(compare("NEQ", "PRESSED"))).toContain("    if not button.north.is_pressed():\n");
        workspace.clear();
        expect(inLoop(compare("EQ", "NOT_PRESSED"))).toContain("    if not button.north.is_pressed():\n");
    });

    test("a part on pins is made once at the top; a second one on other pins gets its own name", () => {
        const sonar = (trig, echo) => `<block type="sonar_sensor"><value name="trig"><block type="dwenguino_pins"><field name="PIN">${trig}</field></block></value>
            <value name="echo"><block type="dwenguino_pins"><field name="PIN">${echo}</field></block></value></block>`;
        const show = (value, next = "") => `<block type="dwenguino_leds_reg"><value name="MASK">${value}</value>${next ? `<next>${next}</next>` : ""}</block>`;
        const code = inLoop(show(sonar("D11", "D12"), show(sonar("D11", "D12"), show(sonar("D5", "D6")))));
        expect(code).toContain("\nsonar = Sonar(D11, D12)\nsonar2 = Sonar(D5, D6)\n");
        expect(code).toContain("    leds.show(sonar.distance())\n    leds.show(sonar.distance())\n    leds.show(sonar2.distance())\n");
    });

    test("a function that changes a variable of the program says global", () => {
        const set = `<block type="variables_declare_set_int"><field name="VAR" id="v1" variabletype="Number">count</field><value name="VALUE">${number(1)}</value></block>`;
        const code = program(`<variables><variable type="Number" id="v1">count</variable></variables><block type="procedures_defnoreturn"><field name="NAME">reset</field><statement name="STACK">${set}</statement></block>
            <block type="setup_loop_structure"><statement name="SETUP"><block type="procedures_callnoreturn"><mutation name="reset"></mutation></block></statement></block>`);
        expect(code).toBe("from dwenguino import *\n\n\ndef reset():\n    global count\n    count = 1\n\n\nreset()\n");
    });

    test("blocks that lie loose are not in the program; a block without MicroPython is named", () => {
        const loose = `<block type="clear_lcd" x="300" y="10"></block>`;
        expect(program(`<block type="setup_loop_structure"></block>${loose}`)).toBe("from dwenguino import *\n");
        workspace.clear();
        Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(`<xml><block type="setup_loop_structure"><statement name="LOOP"><block type="conveyor_belt"></block></statement></block><block type="drawingrobot_lift_stylus" x="300" y="10"></block></xml>`), workspace);
        expect(Blockly.MicroPython.unsupportedBlocks(workspace)).toEqual(["conveyor_belt"]);
    });
});

describe("Python accepts", () => {
    test("every program above", () => {
        expect(generated.length).toBeGreaterThan(60);
        const errors = pythonErrors(generated);
        if (errors === null) {
            console.warn("python3 was not found: the generated MicroPython was not checked by Python");
            return;
        }
        expect(errors).toEqual([]);
    });
});
