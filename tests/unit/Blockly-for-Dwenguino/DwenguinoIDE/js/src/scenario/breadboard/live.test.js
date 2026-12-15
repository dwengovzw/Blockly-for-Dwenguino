/**
 * @jest-environment jsdom
 */
// The breadboard while a program runs (A12.9): the pins of the board drive the circuit, the
// circuit decides what the program reads, and the editor gets what to show.
import { beforeEach, describe, expect, test } from "@jest/globals";
import manifest from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/breadboard/manifest.ts";
import { EMPTY_CIRCUIT, addFootprintPart, addPart, addWire }
    from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/breadboard/circuit.ts";
import { LiveSolver } from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/breadboard/live.ts";
import BoardState from "../../../../../../../../Blockly-for-Dwenguino/DwenguinoIDE/js/src/simulation/board_state.ts";

const PLUS = "xr1", MINUS = "xl1", D13 = "xr5", D12 = "xr6", D11 = "xr7", A0 = "xl10";

function build(...steps) {
    let circuit = EMPTY_CIRCUIT;
    const ids = [];
    for (const [what, a, b, c] of steps) {
        const placed = what === "wire" ? addWire(circuit, a, b, "red")
            : what === "resistor" ? addPart(circuit, "resistor", [a, b], { ohm: c })
            : what === "led" ? addPart(circuit, "led", [a, b], { color: c ?? "red" })
            : what === "button" ? addFootprintPart(circuit, "button", a, 0)
            : addFootprintPart(circuit, "potentiometer", a, 1);
        if (!placed.ok) throw new Error(`${what} ${a} ${b}: ${placed.problem}`);
        circuit = placed.circuit;
        ids.push(placed.id);
        if (what === "pot") {
            circuit = { ...circuit, parts: circuit.parts.map((part) => (part.id === placed.id ? { ...part, props: { ohm: b, position: c } } : part)) };
        }
    }
    return { circuit, ids };
}
const conditions = (changes = {}) => ({ board: "dwenguino", duties: {}, pullups: [], read: new Set(), inputs: {}, broken: new Set(), ...changes });
const blink = (ohm = 220) => build(["wire", D13, "a1"], ["resistor", "b1", "b5", ohm], ["led", "c5", "c6"], ["wire", "a6", MINUS]);

describe("the circuit at work", () => {
    test("a pin that is high all the time or never", () => {
        const { circuit, ids } = blink();
        const solver = new LiveSolver();
        const on = solver.solve(circuit, conditions({ duties: { D13: 1 } }));
        expect(on.view.parts[ids[2]].amp * 1000).toBeGreaterThan(11.5);
        expect(on.view.parts[ids[2]].light).toBeGreaterThan(0.7);
        expect(on.view.parts[ids[2]].volt).toBeGreaterThan(1.85);
        expect(on.view.problems).toEqual([]);
        const off = solver.solve(circuit, conditions({ duties: { D13: 0 } }));
        expect(off.view.parts[ids[2]].light).toBe(0);
        expect(off.view.parts[ids[2]].amp).toBeCloseTo(0, 9);
    });

    test("PWM dims an LED: half the time high is half the current, not an LED on half the voltage", () => {
        const { circuit, ids } = blink();
        const solver = new LiveSolver();
        const full = solver.solve(circuit, conditions({ duties: { D13: 1 } })).view.parts[ids[2]];
        const half = solver.solve(circuit, conditions({ duties: { D13: 0.5 } })).view.parts[ids[2]];
        const little = solver.solve(circuit, conditions({ duties: { D13: 0.1 } })).view.parts[ids[2]];
        expect(half.amp).toBeCloseTo(full.amp / 2, 9);
        expect(little.amp).toBeCloseTo(full.amp / 10, 9); // on 0.5 V it would be dark
        expect(half.light).toBeLessThan(full.light);
        expect(little.light).toBeGreaterThan(0.1);
        expect(little.light).toBeLessThan(half.light);
    });

    test("two pins with their own share: each LED follows its pin", () => {
        const { circuit, ids } = build(["wire", D13, "a1"], ["resistor", "b1", "b5", 220], ["led", "c5", "c6"], ["wire", "a6", MINUS],
            ["wire", D12, "f1"], ["resistor", "g1", "g5", 220], ["led", "h5", "h6"], ["wire", "j6", "xl2"]);
        const view = new LiveSolver().solve(circuit, conditions({ duties: { D13: 0.25, D12: 0.75 } })).view;
        expect(view.parts[ids[6]].amp).toBeCloseTo(3 * view.parts[ids[2]].amp, 9);
    });

    test("an LED without a resistor breaks: it is dark, the rest goes on, and it stays broken", () => {
        const { circuit, ids } = build(["wire", D13, "a5"], ["led", "c5", "c6"], ["wire", "a6", MINUS],
            ["wire", D12, "f1"], ["resistor", "g1", "g5", 220], ["led", "h5", "h6"], ["wire", "j6", "xl2"]);
        const solver = new LiveSolver();
        const first = solver.solve(circuit, conditions({ duties: { D13: 1, D12: 1 } }));
        expect([...first.broken]).toEqual([ids[1]]);
        expect(first.view.problems).toEqual([{ kind: "ledBroken", part: ids[1] }]); // the pin's current is gone with the LED
        expect(first.view.parts[ids[1]]).toMatchObject({ broken: true, light: 0, amp: null });
        expect(first.view.parts[ids[5]].light).toBeGreaterThan(0.7);
        // The pin goes low: the LED is still broken.
        const later = solver.solve(circuit, conditions({ duties: { D13: 0, D12: 1 }, broken: first.broken }));
        expect(later.view.problems).toEqual([{ kind: "ledBroken", part: ids[1] }]);
    });

    test("too much current during a small share of the time breaks the LED too", () => {
        const { circuit, ids } = build(["wire", D13, "a5"], ["led", "c5", "c6"], ["wire", "a6", MINUS]);
        expect([...new LiveSolver().solve(circuit, conditions({ duties: { D13: 0.1 } })).broken]).toEqual([ids[1]]);
    });

    test("a loose input is a problem only when the program reads the pin; the pin is marked loose either way", () => {
        const { circuit } = build(["button", "e5"], ["wire", PLUS, "a5"], ["wire", D12, "a7"]);
        const solver = new LiveSolver();
        const unread = solver.solve(circuit, conditions());
        expect(unread.view.problems).toEqual([]);
        expect(unread.pins.D12).toEqual({ volt: null, loose: true });
        expect(solver.solve(circuit, conditions({ read: new Set(["D12"]) })).view.problems).toEqual([{ kind: "looseInput", pin: "D12" }]);
        expect(unread.pins.D11).toEqual({ volt: null, loose: false }); // nothing in its socket
    });

    test("a short: nothing has a value, and it is said once", () => {
        const { circuit, ids } = build(["wire", PLUS, MINUS], ["wire", D13, "a1"], ["resistor", "b1", "b5", 220], ["led", "c5", "c6"], ["wire", "a6", "xl2"]);
        const result = new LiveSolver().solve(circuit, conditions({ duties: { D13: 0.5 } }));
        expect(result.view.problems).toEqual([{ kind: "short" }]);
        expect(result.view.parts[ids[3]]).toEqual({ amp: null, volt: null, light: 0, broken: false });
        expect(result.pins.D13.volt).toBeNull();
    });

    test("the same step again is not solved again, and a changed circuit is", () => {
        const { circuit } = blink();
        const solver = new LiveSolver();
        const one = solver.solve(circuit, conditions({ duties: { D13: 1 } }));
        const two = solver.solve(circuit, conditions({ duties: { D13: 1 } }));
        expect(two.view).toEqual(one.view);
        const other = blink(1000);
        expect(solver.solve(other.circuit, conditions({ duties: { D13: 1 } })).view.parts[other.ids[2]].amp).toBeLessThan(one.view.parts[other.ids[2]].amp);
    });
});

describe("the board's pins and a circuit's voltage", () => {
    test("a digital read has two thresholds and keeps its value between them; an analog read gives the voltage", () => {
        const board = new BoardState("dwenguino");
        board.setInputVolt("D12", 5);
        expect(board.input("D12")).toBe(1);
        board.setInputVolt("D12", 2.5); // between 1.5 V and 3 V
        expect(board.input("D12")).toBe(1);
        board.setInputVolt("D12", 1.4);
        expect(board.input("D12")).toBe(0);
        board.setInputVolt("D12", 2.5);
        expect(board.input("D12")).toBe(0);
        board.setInputVolt("A0", 2.5);
        expect(board.inputAnalog("A0")).toBe(512);
        board.setInputVolt("A0", 7);
        expect(board.inputAnalog("A0")).toBe(1023);
        const v3 = new BoardState("dwenguino_v3");
        v3.setInputVolt("A0", 3.3);
        expect(v3.inputAnalog("A0")).toBe(4095);
        v3.setInputVolt("A0", 0);
        v3.setInputVolt("A0", 1.9);
        expect(v3.input("A0")).toBe(0); // under 0.6 of 3.3 V, from low
    });

    test("without a circuit a read is what it was: a part's value, and after clearInput the program's own", () => {
        const board = new BoardState("dwenguino");
        board.setInput("A0", 300);
        expect(board.inputAnalog("A0")).toBe(300);
        board.output("D12", "level", 1);
        board.setInputVolt("D12", 0);
        expect(board.input("D12")).toBe(0);
        board.clearInput("D12");
        expect(board.input("D12")).toBe(1);
        expect(board.inputOn("D12")).toBeNull();
    });

    test("outputDuty: the share of the time the program held the pin high, and null for a pin it does not drive", () => {
        let now = 0;
        const board = new BoardState("dwenguino");
        board.setClock(() => now);
        expect(board.outputDuty("D13")).toBeNull();
        board.output("D13", "level", 1);
        now = 5;
        board.output("D13", "level", 0);
        now = 20;
        board.tick();
        expect(board.outputDuty("D13")).toBeCloseTo(0.25, 9);
        board.output("D11", "pwm", 51);
        board.settle();
        expect(board.outputDuty("D11")).toBeCloseTo(0.2, 9);
        board.output("D10", "servo", 90);
        expect(board.outputDuty("D10")).toBeNull();
        expect(board.isUsedAs("D13", "output")).toBe(true);
        expect(board.isUsedAs("D13", "input")).toBe(false);
    });
});

describe("the breadboard scenario with a program", () => {
    let now, board, scenario;
    const editor = () => document.getElementById("sim_breadboard");
    const step = () => { now += 20; board.tick(); scenario.update(20, board); };

    beforeEach(async () => {
        globalThis.DwengoUI = { t: (id) => id };
        globalThis.settings = { basepath: "/" };
        document.body.innerHTML = '<div id="panes"></div>';
        now = 0;
        board = new BoardState("dwenguino");
        board.setClock(() => now);
        scenario = (await manifest.load()).default.create(null, manifest.name);
        scenario.init(board, "panes");
    });
    const give = (circuit) => editor().dispatchEvent(new CustomEvent("circuit-change", { detail: { circuit } }));

    test("without a run the circuit is a drawing; with one the LED follows the pin (the blinking LED)", () => {
        const { circuit, ids } = blink();
        give(circuit);
        scenario.render(board);
        expect(editor().live).toBeNull();
        scenario.setRunState("running");
        board.output("D13", "level", 1);
        step();
        expect(editor().live.parts[ids[2]].light).toBeGreaterThan(0.7);
        board.output("D13", "level", 0);
        step();
        expect(editor().live.parts[ids[2]].light).toBe(0);
        scenario.setRunState("stopped");
        expect(editor().live).toBeNull();
    });

    test("a button with a pull-down resistor: the program reads 0, and 1 while the button is held down", () => {
        const { circuit, ids } = build(["button", "e5"], ["wire", PLUS, "a5"], ["wire", D12, "a7"], ["resistor", "b7", "b11", 10000], ["wire", "a11", MINUS]);
        give(circuit);
        scenario.setRunState("running");
        step();
        expect(board.input("D12")).toBe(0);
        editor().dispatchEvent(new CustomEvent("part-input", { detail: { part: ids[0], inputs: { pressed: true } } }));
        expect(board.input("D12")).toBe(1); // at once, also while the run is paused
        expect(editor().live.inputs).toEqual({ [ids[0]]: { pressed: true } });
        editor().dispatchEvent(new CustomEvent("part-input", { detail: { part: ids[0], inputs: {} } }));
        expect(board.input("D12")).toBe(0);
        expect(editor().live.problems).toEqual([]);
    });

    test("a potentiometer on an analog pin dims an LED through the program", () => {
        const { circuit, ids } = build(["pot", "h1", 10000, 25], ["wire", PLUS, "j1"], ["wire", MINUS, "j3"], ["wire", A0, "j2"],
            ["wire", D11, "a1"], ["resistor", "b1", "b5", 220], ["led", "c5", "c6"], ["wire", "a6", "xl2"]);
        give(circuit);
        scenario.setRunState("running");
        step();
        const value = board.inputAnalog("A0");
        expect(value).toBeGreaterThan(760); // 25 % from "+": 3.75 V
        expect(value).toBeLessThan(775);
        board.output("D11", "pwm", value / 4); // what analogWrite(11, analogRead(A0) / 4) does
        step();
        const bright = editor().live.parts[ids[6]].amp;
        // The knob to 90 %: 0.5 V.
        give({ ...circuit, parts: circuit.parts.map((part) => (part.id === ids[0] ? { ...part, props: { ohm: 10000, position: 90 } } : part)) });
        step();
        board.output("D11", "pwm", board.inputAnalog("A0") / 4);
        step();
        expect(editor().live.parts[ids[6]].amp).toBeLessThan(bright / 5);
        expect(editor().live.parts[ids[6]].amp).toBeGreaterThan(0);
    });

    test("a missing resistor is named: the LED breaks, and is whole again after Stop or a change of the circuit", () => {
        const { circuit, ids } = build(["wire", D13, "a5"], ["led", "c5", "c6"], ["wire", "a6", MINUS]);
        give(circuit);
        scenario.setRunState("running");
        board.output("D13", "level", 1);
        step();
        expect(editor().live.problems).toEqual([{ kind: "ledBroken", part: ids[1] }]);
        board.output("D13", "level", 0);
        step();
        expect(editor().live.parts[ids[1]].broken).toBe(true);
        // Stop and a new run.
        scenario.setRunState("stopped");
        scenario.reset(board);
        scenario.setRunState("running");
        step();
        expect(editor().live.parts[ids[1]].broken).toBe(false);
        // It breaks again, and the user puts a resistor in.
        board.output("D13", "level", 1);
        step();
        expect(editor().live.parts[ids[1]].broken).toBe(true);
        give(blink().circuit);
        step();
        expect(editor().live.problems).toEqual([]);
    });

    test("a pin the circuit no longer reaches gets back what the board had on it", () => {
        // SW_C of the Dwenguino is on a pin of the shield: not pressed it reads 1.
        const name = Object.values(board.definition.parts.buttons)[0];
        const pin = board.pinOf(name);
        const socket = { D16: "xl18", D17: "xl17", D18: "xl16", D19: "xl15", D20: "xl14", D21: "xl13", D22: "xl12", D23: "xl11" }[pin];
        expect(socket).toBeDefined();
        expect(board.input(name)).toBe(1);
        const { circuit } = build(["wire", socket, MINUS]);
        give(circuit);
        scenario.setRunState("running");
        step();
        expect(board.input(name)).toBe(0);
        give(EMPTY_CIRCUIT);
        step();
        expect(board.input(name)).toBe(1);
    });

    test("a wire from a button pin of the board to nothing: the board's pull-up decides, it is not loose", () => {
        const name = Object.values(board.definition.parts.buttons)[0];
        const pin = board.pinOf(name);
        const socket = { D16: "xl18", D17: "xl17", D18: "xl16", D19: "xl15", D20: "xl14", D21: "xl13", D22: "xl12", D23: "xl11" }[pin];
        expect(socket).toBeDefined();
        give(build(["wire", socket, "a1"]).circuit);
        scenario.setRunState("running");
        board.input(name);
        step();
        expect(editor().live.problems).toEqual([]);
        expect(board.input(name)).toBe(1);
    });
});
