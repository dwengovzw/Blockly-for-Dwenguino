/**
 * The circuit as the solver sees it (REFACTORING_PLAN.md A12.8): nodes and what is between
 * them. A node is everything that is one piece of metal: a strip of the breadboard, the
 * sockets of one pin, and whatever wires and closed contacts join to them.
 */
import type { Circuit } from "../circuit";
import { SOCKETS, socket } from "../expansion_board";
import { partDescription } from "../parts/index";
import type { ElectricalElement, PartInputs } from "../parts/part";

export interface NetResistor {
    kind: "resistor";
    part: string;
    /** Its place in the part's `electrical()` list. */
    index: number;
    a: number;
    b: number;
    ohm: number;
}

export interface NetDiode {
    kind: "diode";
    part: string;
    index: number;
    a: number;
    b: number;
    forward: number;
    maxAmp: number;
}

/** A voltage that a part puts on `a`, measured from `b`, through a resistance. */
export interface NetSource {
    kind: "source";
    part: string;
    index: number;
    a: number;
    b: number;
    volt: number;
    ohm: number;
}

export type NetElement = NetResistor | NetDiode | NetSource;

export interface Netlist {
    /** The nets of the shield (expansion_board.ts) that each node is made of. */
    nodes: string[][];
    /** The node of every net of the shield. */
    nodeOfNet: Map<string, number>;
    elements: NetElement[];
    /** How many elements each part has, links too: part id → number. */
    elementCount: Map<string, number>;
    /** The nodes that a part or a wire is connected to. */
    used: Set<number>;
}

/** The net of a socket; a socket that is connected to nothing is a net of its own. */
export function netOfSocket(id: string): string | null {
    const found = socket(id);
    return found ? found.net ?? "socket:" + found.id : null;
}

const ALL_NETS: string[] = [...new Set(SOCKETS.map((each) => netOfSocket(each.id) as string))];

/**
 * The nodes and elements of a circuit. `inputs` is what the user does to the parts now, by
 * part id (a button held down). A part of an unknown type, or in a socket that does not
 * exist, is left out. `supplies` is the supply voltage of each module, by part id.
 */
export function makeNetlist(circuit: Circuit, inputs: Record<string, PartInputs> = {}, supplies: Record<string, number> = {}): Netlist {
    const parent = new Map<string, string>(ALL_NETS.map((net) => [net, net]));
    const find = (net: string): string => {
        let root = net;
        while (parent.get(root) !== root) {
            root = parent.get(root) as string;
        }
        parent.set(net, root);
        return root;
    };
    const join = (a: string, b: string): void => {
        parent.set(find(a), find(b));
    };

    const touched = new Set<string>();
    for (const wire of circuit.wires) {
        const from = netOfSocket(wire.from), to = netOfSocket(wire.to);
        if (from && to) {
            join(from, to);
            touched.add(from).add(to);
        }
    }
    const pending: { part: string; index: number; element: Exclude<ElectricalElement, { kind: "link" }>; nets: string[] }[] = [];
    const elementCount = new Map<string, number>();
    for (const part of circuit.parts) {
        const description = partDescription(part.type);
        const nets = part.at.map(netOfSocket);
        if (!description || nets.length !== description.terminals.length || nets.some((net) => net === null)) {
            continue;
        }
        nets.forEach((net) => touched.add(net as string));
        const elements = description.electrical(part.props, inputs[part.id] ?? {}, supplies[part.id] ?? 0);
        elementCount.set(part.id, elements.length);
        elements.forEach((element, index) => {
            if (element.kind === "link") {
                join(nets[element.a] as string, nets[element.b] as string);
            } else {
                pending.push({ part: part.id, index, element, nets: nets as string[] });
            }
        });
    }

    const nodes: string[][] = [];
    const nodeOfRoot = new Map<string, number>();
    const nodeOfNet = new Map<string, number>();
    for (const net of ALL_NETS) {
        const root = find(net);
        let node = nodeOfRoot.get(root);
        if (node === undefined) {
            node = nodes.push([]) - 1;
            nodeOfRoot.set(root, node);
        }
        nodes[node].push(net);
        nodeOfNet.set(net, node);
    }
    const node = (net: string): number => nodeOfNet.get(net) as number;
    const elements: NetElement[] = pending.map(({ part, index, element, nets }) => ({ ...element, part, index, a: node(nets[element.a]), b: node(nets[element.b]) }));
    return { nodes, nodeOfNet, elements, elementCount, used: new Set([...touched].map(node)) };
}
