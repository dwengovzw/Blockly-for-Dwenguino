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
const conditions = (changes = {}) => ({ board: "dwenguino", duties: {}, pullups: [], read: new Set(), signals: {}, inputs: {}, broken: new Set(), ...changes });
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
        expect(result.view.parts[ids[3]]).toEqual({ amp: null, volt: null, light: 0, lights: [0], signal: null, broken: false });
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

describe("modules and the other parts of A12.9b", () => {
    /** A part with its pins in a row down a column, from `anchor`. */
    const module = (circuit, type, anchor, props) => {
        const placed = addFootprintPart(circuit, type, anchor, 1);
        if (!placed.ok) throw new Error(type + ": " + placed.problem);
        return { id: placed.id, circuit: props ? { ...placed.circuit, parts: placed.circuit.parts.map((part) => (part.id === placed.id ? { ...part, props } : part)) } : placed.circuit };
    };
    const wired = (circuit, ...wires) => wires.reduce((result, [from, to]) => {
        const placed = addWire(result, from, to, "red");
        if (!placed.ok) throw new Error(`wire ${from} ${to}: ${placed.problem}`);
        return placed.circuit;
    }, circuit);

    test("a servo with its supply turns to the angle of the program; without it, it does nothing and that is said", () => {
        // The servo in h1 (−), h2 (+), h3 (signal).
        const servo = module(EMPTY_CIRCUIT, "servo", "h1");
        const full = wired(servo.circuit, [MINUS, "j1"], [PLUS, "j2"], [D11, "j3"]);
        const signals = { D11: { kind: "servo", value: 135 } };
        const solver = new LiveSolver();
        const turned = solver.solve(full, conditions({ duties: { D11: 0 }, signals }));
        expect(turned.view.parts[servo.id].signal).toBe(135);
        expect(turned.view.parts[servo.id].amp * 1000).toBeCloseTo(5, 6); // 5 V over 1 kΩ at rest
        expect(turned.view.problems).toEqual([]);
        const noPlus = wired(servo.circuit, [MINUS, "j1"], [D11, "j3"]);
        const still = solver.solve(noPlus, conditions({ duties: { D11: 0 }, signals }));
        expect(still.view.parts[servo.id].signal).toBeNull();
        expect(still.view.problems).toEqual([{ kind: "noSupply", part: servo.id }]);
        // A module on the breadboard with no pin of the board on it is not named.
        expect(solver.solve(servo.circuit, conditions()).view.problems).toEqual([]);
        // A tone on its pin is not an angle.
        expect(solver.solve(full, conditions({ duties: { D11: 0.5 }, signals: { D11: { kind: "tone", value: 440 } } })).view.parts[servo.id].signal).toBeNull();
    });

    test("a sonar with its supply gives its distance on the pins of its trigger and echo", () => {
        // h1 (+), h2 (trigger), h3 (echo), h4 (−).
        const sonar = module(EMPTY_CIRCUIT, "sonar", "h1", { distance: 37 });
        const full = wired(sonar.circuit, [PLUS, "j1"], [D11, "j2"], [D12, "j3"], [MINUS, "j4"]);
        const solver = new LiveSolver();
        const result = solver.solve(full, conditions({ read: new Set(["D12"]) }));
        expect(result.sonars).toEqual([{ trig: "D11", echo: "D12", distance: 37 }]);
        expect(result.view.problems).toEqual([]); // the echo pin is not loose: the sonar holds it low
        expect(result.pins.D12.volt).toBeCloseTo(0, 6);
        const noMinus = wired(sonar.circuit, [PLUS, "j1"], [D11, "j2"], [D12, "j3"]);
        const without = solver.solve(noMinus, conditions());
        expect(without.sonars).toEqual([]);
        expect(without.view.problems).toEqual([{ kind: "noSupply", part: sonar.id }]);
    });

    test("a buzzer sounds at the tone on its pin when its other leg goes to −", () => {
        const { circuit, ids } = build(["wire", D11, "a1"], ["wire", MINUS, "a4"]);
        const placed = addPart(circuit, "buzzer", ["b1", "b4"]);
        const solver = new LiveSolver();
        const tone = { duties: { D11: 0.5 }, signals: { D11: { kind: "tone", value: 440 } } };
        expect(solver.solve(placed.circuit, conditions(tone)).view.parts[placed.id].signal).toBe(440);
        expect(solver.solve(placed.circuit, conditions({ duties: { D11: 0 }, signals: { D11: { kind: "tone", value: 0 } } })).view.parts[placed.id].signal).toBeNull();
        // Without its way to −, no current and no sound.
        const loose = addPart(build(["wire", D11, "a1"]).circuit, "buzzer", ["b1", "b4"]);
        expect(solver.solve(loose.circuit, conditions(tone)).view.parts[loose.id].signal).toBeNull();
        expect(ids.length).toBe(2);
    });

    test("a light sensor with a resistor makes a voltage that follows the light", () => {
        // "+" - light sensor - row 4 - 10 kΩ - "-"; A0 on row 4.
        const at = (light) => {
            const { circuit } = build(["wire", PLUS, "a1"], ["resistor", "b4", "b8", 10000], ["wire", "a8", MINUS], ["wire", A0, "a4"]);
            return addPart(circuit, "light_sensor", ["c1", "c4"], { light }).circuit;
        };
        const volt = (light) => new LiveSolver().solve(at(light), conditions()).pins.A0.volt;
        expect(volt(0)).toBeCloseTo(5 * 10000 / 1010000, 4); // dark: 1 MΩ
        expect(volt(100)).toBeCloseTo(5 * 10000 / 11000, 4); // full light: 1 kΩ
        expect(volt(50)).toBeGreaterThan(volt(25));
    });

    test("an RGB LED mixes its three colours, each with its own resistor", () => {
        // h1 (red), h2 (common −), h3 (green), h4 (blue).
        const led = module(EMPTY_CIRCUIT, "rgb_led", "h1");
        let circuit = wired(led.circuit, [MINUS, "j2"], [D11, "a1"], [D12, "a3"]);
        circuit = addPart(circuit, "resistor", ["e1", "g1"], { ohm: 220 }).circuit; // pin 11 - red
        circuit = addPart(circuit, "resistor", ["e3", "g3"], { ohm: 220 }).circuit; // pin 12 - green
        const view = new LiveSolver().solve(circuit, conditions({ duties: { D11: 1, D12: 0.25 } })).view;
        const [red, green, blue] = view.parts[led.id].lights;
        expect(red).toBeGreaterThan(0.7);
        expect(green).toBeGreaterThan(0.1);
        expect(green).toBeLessThan(red);
        expect(blue).toBe(0);
        expect(view.parts[led.id].light).toBe(red);
        expect(view.problems).toEqual([]);
        // Without a resistor a colour gets too much, and the LED breaks.
        const direct = wired(led.circuit, [MINUS, "j2"], [D11, "j1"]);
        expect([...new LiveSolver().solve(direct, conditions({ duties: { D11: 1 } })).broken]).toEqual([led.id]);
    });

    test("a sound, touch or motion sensor gives a high output while the user acts on it", () => {
        for (const type of ["sound_sensor", "touch_sensor", "pir_sensor"]) {
            // h1 (−), h2 (+), h3 (output).
            const sensor = module(EMPTY_CIRCUIT, type, "h1");
            const circuit = wired(sensor.circuit, [MINUS, "j1"], [PLUS, "j2"], [D12, "j3"]);
            const solver = new LiveSolver();
            const read = new Set(["D12"]);
            const quiet = solver.solve(circuit, conditions({ read }));
            expect(quiet.pins.D12.volt).toBeCloseTo(0, 6);
            expect(quiet.view.problems).toEqual([]);
            const active = solver.solve(circuit, conditions({ read, inputs: { [sensor.id]: { pressed: true } } }));
            expect(active.pins.D12.volt).toBeCloseTo(5, 6);
            // On the V3 the output is 3.3 V: safe for its pins.
            expect(solver.solve(circuit, conditions({ board: "dwenguino_v3", inputs: { [sensor.id]: { pressed: true } } })).pins.D12.volt).toBeCloseTo(3.3, 6);
            // Without supply: nothing on its output, the pin is loose, and both are said.
            const unpowered = wired(sensor.circuit, [MINUS, "j1"], [D12, "j3"]);
            const kinds = solver.solve(unpowered, conditions({ read, inputs: { [sensor.id]: { pressed: true } } })).view.problems.map((problem) => problem.kind).sort();
            expect(kinds).toEqual(["looseInput", "noSupply"]);
        }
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

    test("a servo, a sonar and a buzzer on the breadboard act on the program's blocks", () => {
        let circuit = EMPTY_CIRCUIT;
        const place = (type, anchor, props) => {
            const placed = addFootprintPart(circuit, type, anchor, 1);
            circuit = props ? { ...placed.circuit, parts: placed.circuit.parts.map((part) => (part.id === placed.id ? { ...part, props } : part)) } : placed.circuit;
            return placed.id;
        };
        const wire = (from, to) => { circuit = addWire(circuit, from, to, "red").circuit; };
        const servo = place("servo", "h1"); // −, +, signal
        wire(MINUS, "j1"); wire(PLUS, "j2"); wire(D11, "j3");
        const sonar = place("sonar", "h6", { distance: 42 }); // +, trigger, echo, −
        wire("xr2", "j6"); wire("xr8", "j7"); wire("xr9", "j8"); wire("xl2", "j9"); // pins 10 and 9
        const buzzer = addPart(circuit, "buzzer", ["b1", "b4"]);
        circuit = buzzer.circuit;
        wire(D12, "a1"); wire("xl19", "a4");
        give(circuit);
        scenario.setRunState("running");
        board.output("D11", "servo", 60);
        board.output("D12", "tone", 880);
        step();
        expect(editor().live.parts[servo].signal).toBe(60);
        expect(editor().live.parts[buzzer.id].signal).toBe(880);
        expect(board.sonar("D10", "D9")).toBe(42);
        expect(board.sonar("D5", "D6")).toBe(0); // no sonar on these pins
        expect(editor().live.problems).toEqual([]);
        expect(sonar).toBeDefined();
        board.output("D12", "tone", 0);
        step();
        expect(editor().live.parts[buzzer.id].signal).toBeNull();
        // The sonar is taken away: its pins read nothing any more.
        give({ ...circuit, parts: circuit.parts.filter((part) => part.id !== sonar) });
        step();
        expect(board.sonar("D10", "D9")).toBe(0);
    });
});
