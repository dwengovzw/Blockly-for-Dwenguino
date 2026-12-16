/**
 * The parts list of a circuit (REFACTORING_PLAN.md A15.2): what goes in the kit box to build it.
 * Equal parts are one line with a number. A part's kind and what is chosen on it (the value of a
 * resistor, the colour of an LED) make it equal; what is set while it works (how far a
 * potentiometer is turned, the light on a sensor) does not. Wires are one line: their colour is
 * a choice of the drawing, not of the kit.
 *
 * Without the page: a name is made with the function that gives the text of an id.
 */
import type { Circuit } from "./circuit";
import { PARTS, partDescription } from "./parts/index";
import type { PartDescription, PartProperties } from "./parts/part";

export interface PartsLine {
    count: number;
    /** "Resistor 220 Ω", "LED, red", "Servo". */
    name: string;
}

/** The text of a text id. */
export type TextOf = (id: string) => string;

/** What is chosen on the part and belongs to its kind: the texts of its choices, in their order. */
function choices(description: PartDescription, properties: PartProperties, text: TextOf): string[] {
    return description.properties.flatMap((property) => {
        if (property.kind !== "choice") {
            return [];
        }
        const value = properties[property.name] ?? property.default;
        const option = property.options.find((candidate) => candidate.value === value);
        return [option?.text ?? (option?.label ? text(option.label) : String(value))];
    });
}

/** The lines of the list: parts in the order of the tray, equal ones counted, then the wires. */
export function partsList(circuit: Circuit, text: TextOf): PartsLine[] {
    const lines = new Map<string, PartsLine & { order: number; first: number }>();
    circuit.parts.forEach((part, index) => {
        const description = partDescription(part.type);
        if (!description) {
            return;
        }
        const chosen = choices(description, part.props, text);
        // A value that reads as a number with a unit follows the name; a word (a colour) comes after a comma.
        const name = chosen.reduce((soFar, value) => soFar + (/^\d/.test(value) ? " " : ", ") + value, text(description.label));
        const line = lines.get(name);
        if (line) {
            line.count += 1;
        } else {
            lines.set(name, { count: 1, name, order: PARTS.indexOf(description), first: index });
        }
    });
    const parts = [...lines.values()].sort((a, b) => a.order - b.order || a.first - b.first).map(({ count, name }) => ({ count, name }));
    return circuit.wires.length > 0 ? [...parts, { count: circuit.wires.length, name: text("breadboard.list_wire") }] : parts;
}
