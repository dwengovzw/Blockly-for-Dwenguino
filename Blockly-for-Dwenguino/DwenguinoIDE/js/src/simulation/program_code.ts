/**
 * The program of a workspace as the JavaScript the simulator runs (REFACTORING_PLAN.md, A12.2).
 */
import { BLOCK_MARKER } from "./program_runner.ts";

declare const Blockly: any;

/**
 * Generates the program with a call before each block that tells which block comes next:
 * Blockly's statement prefix, `highlightBlock('<block id>');`. Only for the simulator: the
 * JavaScript that is logged, and the snapshots of the generators, have no such calls.
 * @param workspace the Blockly workspace with the program
 */
export function generateProgram(workspace: any): string {
    const generator = Blockly.JavaScript;
    const prefix = generator.STATEMENT_PREFIX;
    generator.STATEMENT_PREFIX = BLOCK_MARKER + "(%1);\n";
    // A variable or a function of the user with this name gets another name in the code.
    generator.addReservedWords(BLOCK_MARKER);
    try {
        return generator.workspaceToCode(workspace);
    } finally {
        generator.STATEMENT_PREFIX = prefix;
    }
}
