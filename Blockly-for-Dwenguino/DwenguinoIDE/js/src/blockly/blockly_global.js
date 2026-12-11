/**
 * Blockly 12 from npm, as the global `Blockly` that the block, generator and message scripts
 * expect. The pages load this bundle (blockly.bundle.js) first, then those scripts with
 * <script> tags, then the IDE bundle.
 *
 * `Blockly` is a plain copy of the module, so the scripts can add their own parts to it
 * (Blockly.Arduino, Blockly.JavaScript, Blockly.Python, Blockly.Constants). Blockly's own
 * objects, such as Blockly.Blocks and Blockly.Msg, are shared with the module, not copied.
 */
import * as BlocklyModule from "blockly/core";
import * as EnglishModule from "blockly/msg/en";
import * as FieldColourModule from "@blockly/field-colour";
import * as FieldMultilineInputModule from "@blockly/field-multilineinput";

// These are CommonJS packages: depending on the bundler, their exports are on the namespace or on
// its default. `name` is an export the module must have.
const exportsOf = (namespace, name) => (name in namespace ? namespace : namespace.default);
const English = exportsOf(EnglishModule, "ADD_COMMENT");

const Blockly = { ...exportsOf(BlocklyModule, "inject") };
// English first: the page's language file (blockly/msg/<lang>.js) then replaces what it translates.
Blockly.setLocale(English);
// Fields that left Blockly's core: the colour picker and multiline text (only the fields; Dwengo
// defines its own colour blocks).
exportsOf(FieldColourModule, "registerFieldColour").registerFieldColour();
exportsOf(FieldMultilineInputModule, "registerFieldMultilineInput").registerFieldMultilineInput();
// The Blockly 3 scripts keep their constants here.
Blockly.Constants = {};

window.Blockly = Blockly;

export default Blockly;
