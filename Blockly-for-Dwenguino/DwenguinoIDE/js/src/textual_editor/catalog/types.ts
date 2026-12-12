import type { BoardKey } from "../../../../../../shared/types/boards.js";

export type { BoardKey };

/**
 * The code view's IntelliSense catalog (REFACTORING_PLAN.md A9.5): what a student's program can use on
 * each board. Descriptions are text ids (DwengoUI.t, dashboards/js/src/localization/ide_code_messages.ts):
 * "code.<name>" for a function, constant, class or object, "code.<Class>.<method>" for a method,
 * unless `doc` says otherwise.
 *
 * `boards` lists the boards that have an entry; without it, every board has it.
 */
interface OnBoards {
    boards?: readonly BoardKey[];
}

/** A function or method: one or more C++ signatures (overloads) with the same name. */
export interface CatalogCallable extends OnBoards {
    name: string;
    /** e.g. "void digitalWrite(uint8_t pin, uint8_t value)" */
    signatures: string[];
    doc: string;
}

export interface CatalogConstant extends OnBoards {
    name: string;
    type: string;
    doc: string;
}

export interface CatalogClass extends OnBoards {
    name: string;
    doc: string;
    /** The header to #include. */
    header?: string;
    /** The class whose methods it also has. */
    base?: string;
    /** A class students use only through an object (Serial, dwenguinoLCD, ...): not suggested as a type. */
    internal?: boolean;
    /** e.g. "NewPing(uint8_t trigger_pin, uint8_t echo_pin, unsigned int max_cm_distance)" */
    constructors: string[];
    methods: CatalogCallable[];
}

/** An object the board's libraries declare, such as Serial or dwenguinoLCD. */
export interface CatalogObject extends OnBoards {
    name: string;
    className: string;
    doc: string;
    header?: string;
}

export interface CatalogSnippet {
    label: string;
    /** Monaco snippet syntax: ${1:name}, $0. */
    body: string;
    doc: string;
}

export interface Catalog {
    functions: CatalogCallable[];
    constants: CatalogConstant[];
    classes: CatalogClass[];
    objects: CatalogObject[];
    /** C++ keywords and types, offered without a description. */
    keywords: string[];
    snippets: CatalogSnippet[];
}

/** A pin of the selected board (from DwenguinoPins, blockly/blocks/dwenguino_pins.js). */
export interface BoardPin {
    /** The name the C++ code uses. */
    name: string;
    capabilities: string[];
}
