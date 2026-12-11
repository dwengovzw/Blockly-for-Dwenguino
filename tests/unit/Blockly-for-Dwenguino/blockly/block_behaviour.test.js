/**
 * Blocks that react to where they are placed (onchange). These use Blockly APIs that changed
 * between Blockly 3 and 13, and only run when a student uses the block, so test them here.
 */
import { expect, beforeAll, beforeEach, describe, test } from "@jest/globals";
import { loadBlockly } from "./load_blockly.js";

beforeAll(loadBlockly);

let workspace;
beforeEach(() => {
    workspace = new Blockly.Workspace();
    // The flow blocks skip their check while a block is being dragged; a headless workspace has no drag.
    workspace.isDragging = () => false;
});

function load(xmlText) {
    Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(`<xml>${xmlText}</xml>`), workspace);
}

/**
 * Blockly fires events, and so the blocks' onchange, in a later animation frame; a reaction
 * (a block disabling itself) fires its own event a frame later. Wait for a few frames.
 */
const eventsFired = () => new Promise((resolve) => setTimeout(resolve, 100));

describe("break and continue", () => {
    test("are disabled outside a loop and enabled inside one", async () => {
        load(`<block type="controls_flow_statements" id="loose"></block>
              <block type="controls_repeat_ext" id="loop"><statement name="DO"><block type="controls_flow_statements" id="inside"></block></statement></block>`);
        workspace.getBlockById("loose").moveBy(1, 1);
        await eventsFired();
        expect(workspace.getBlockById("loose").isEnabled()).toBe(false);
        expect(workspace.getBlockById("inside").isEnabled()).toBe(true);
    });
});

describe("return inside a function", () => {
    test("is disabled outside a function", async () => {
        load(`<block type="procedures_ifreturn" id="loose"><mutation value="0"></mutation></block>`);
        workspace.getBlockById("loose").moveBy(1, 1);
        await eventsFired();
        expect(workspace.getBlockById("loose").isEnabled()).toBe(false);
    });

    test("is enabled inside a function", async () => {
        load(`<block type="procedures_defnoreturn" id="def"><field name="NAME">f</field>
                <statement name="STACK"><block type="procedures_ifreturn" id="ret"><mutation value="0"></mutation></block></statement></block>`);
        await eventsFired();
        expect(workspace.getBlockById("ret").isEnabled()).toBe(true);
    });
});

describe("function callers", () => {
    test("follow their definition when it is disabled and enabled again", async () => {
        load(`<block type="procedures_defnoreturn" id="def"><field name="NAME">f</field></block>
              <block type="procedures_callnoreturn" id="call"><mutation name="f"></mutation></block>`);
        await eventsFired();
        const def = workspace.getBlockById("def");
        const call = workspace.getBlockById("call");
        def.setDisabledReason(true, "MANUALLY_DISABLED");
        await eventsFired();
        expect(call.isEnabled()).toBe(false);
        def.setDisabledReason(false, "MANUALLY_DISABLED");
        await eventsFired();
        expect(call.isEnabled()).toBe(true);
    });
});

describe("compare", () => {
    test("refuses to compare a number with text", async () => {
        load(`<block type="logic_compare" id="cmp"><field name="OP">EQ</field>
                <value name="A"><block type="math_number" id="num"><field name="NUM">1</field></block></value></block>`);
        await eventsFired();
        const text = workspace.newBlock("text");
        workspace.getBlockById("cmp").getInput("B").connection.connect(text.outputConnection);
        await eventsFired();
        const cmp = workspace.getBlockById("cmp");
        // One of the two is unplugged again.
        expect([cmp.getInputTargetBlock("A"), cmp.getInputTargetBlock("B")].filter(Boolean)).toHaveLength(1);
    });
});

describe("function blocks", () => {
    test("argument inputs of a caller are right-aligned", () => {
        load(`<block type="procedures_defnoreturn" id="def"><mutation><arg name="x"></arg></mutation><field name="NAME">f</field></block>
              <block type="procedures_callnoreturn" id="call"><mutation name="f"><arg name="x"></arg></mutation></block>`);
        expect(workspace.getBlockById("call").getInput("ARG0").align).toBe(Blockly.inputs.Align.RIGHT);
    });
});
