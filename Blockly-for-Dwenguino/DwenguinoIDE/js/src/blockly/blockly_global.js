/**
 * Blockly 13 from npm, as the global `Blockly` that the block, generator and message scripts
 * expect. The pages load this bundle (blockly.bundle.js) first, then those scripts with
 * <script> tags, then the IDE bundle. It also sets the pin table of the boards
 * (shared/types/board_pins.ts) as the global `DwenguinoBoardPins`, for the same scripts.
 *
 * `Blockly` is a plain copy of the module, so the scripts can add their own parts to it
 * (Blockly.Arduino, Blockly.JavaScript, Blockly.Python, Blockly.Constants). Blockly's own
 * objects, such as Blockly.Blocks and Blockly.Msg, are shared with the module, not copied.
 */
import * as BlocklyModule from "blockly/core";
import * as EnglishModule from "blockly/msg/en";
import * as FieldColourModule from "@blockly/field-colour";
import * as FieldMultilineInputModule from "@blockly/field-multilineinput";
import * as BoardPins from "../../../../../shared/types/board_pins.ts";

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

// Dwengo's look for every workspace (IDE and read-only page): pass it to Blockly.inject together
// with the renderer, as in Blockly.dwengoInjectOptions. The colours follow css/dwengo-theme.css;
// block colours stay those of the blocks.
Blockly.Themes.Dwengo = Blockly.Theme.defineTheme("dwengo", {
  base: Blockly.Themes.Classic,
  componentStyles: {
    workspaceBackgroundColour: "#f6faf2",
    toolboxBackgroundColour: "#ffffff",
    toolboxForegroundColour: "#1e2b11",
    flyoutBackgroundColour: "#e9ede5",
    flyoutForegroundColour: "#1e2b11",
    flyoutOpacity: 0.96,
    scrollbarColour: "#b6beae",
    scrollbarOpacity: 0.7,
    insertionMarkerColour: "#1e2b11",
    insertionMarkerOpacity: 0.25,
    cursorColour: "#4e7d24",
    selectedGlowColour: "#ffd600",
  },
  fontStyle: { family: '"Roboto", system-ui, sans-serif', weight: "500", size: 12 },
});
Blockly.dwengoInjectOptions = { renderer: "zelos", theme: Blockly.Themes.Dwengo };
// Block colours are given as hues; a bit more saturated and lighter than Blockly's default
// (0.45, 0.65) so they read well with the Zelos renderer.
Blockly.utils.colour.setHsvSaturation(0.55);
Blockly.utils.colour.setHsvValue(0.72);

window.Blockly = Blockly;
// The pin table of the boards, for the block scripts (blockly/blocks/dwenguino_pins.js).
window.DwenguinoBoardPins = BoardPins;

export default Blockly;
