/**
 * The simulated board (REFACTORING_PLAN.md, A12.3).
 *
 * The board is the one that is selected: its pins, its voltage and its built-in parts come from
 * the pin table (shared/types/board_pins.ts). A pin is a pin of the real board: a name such as
 * SW_N is another name for D16 on the Dwenguino, and both give the same pin here.
 *
 * A pin holds two things: what the program puts on it (a level, a PWM value, a servo angle, a
 * tone), and what a part puts on it (a button, a sensor). A read gives the one that was set
 * last. Parts that are not on a pin of their own keep their state here too: the LCD, the DC
 * motors, a sonar.
 *
 * The board also writes down what the program used each pin for, and gives a note when one pin
 * is used for two things at once. Notes never stop the run (the errors below do).
 */
import { ALL_PINS, BOARD_PINS, boardHas, legacyNumberToPin, pinOnBoard, pinToLegacyNumber, type BoardPart, type BoardPins, type ButtonName } from "../../../../../shared/types/board_pins.ts";
import type { BoardKey } from "../../../../../shared/types/boards";
import ButtonMap from "./button_map.js";

/** What the program can put on a pin. */
export type SignalKind = "level" | "pwm" | "servo" | "tone" | "data";

export interface Signal {
    kind: SignalKind;
    /** level: 0 or 1; pwm: 0 to 255; servo: an angle or a speed; tone: a frequency in Hz; data: what a part understands. */
    value: unknown;
}

/** What the program used a pin for. */
export type PinUse = "output" | "servo" | "tone" | "input" | "sonar";

/** Something the user should know about the run; it does not stop the run. */
export type BoardNote =
    | { id: "sharedPin"; pin: string; uses: [{ use: PinUse; name: string }, { use: PinUse; name: string }] }
    | { id: "lcdRow"; row: number; rows: number }
    | { id: "missingPart"; part: "lcd" | "motors" }
    | { id: "missingPin"; name: string }
    /** A block of another scenario (its name), or of a scenario that cannot be chosen (null): it did nothing. */
    | { id: "otherScenario"; scenario: string | null };

interface Pin {
    /** What the program put on the pin last, or null. */
    out: Signal | null;
    /** What a part puts on the pin, or null when no part does. */
    in: unknown;
    /** The voltage a circuit puts on the pin, when `in` comes from one (the breadboard); else null. */
    volt: number | null;
    /** Which of the two was set last: a read gives that one. */
    last: "out" | "in" | null;
    /** The share of the time the pin was high, for a part that shows it: now, and summed since the last tick. */
    duty: number;
    dutySince: number;
    dutySum: number;
    /** The share of the time the pin was high in the last step of the scenario. */
    shown: number;
}

const DEFAULT_BOARD: BoardKey = "dwenguino";

/** No more notes than this in one run: a program in a loop cannot fill the page. */
const MAX_NOTES = 12;

/** The name of a pin as the user knows it: an old pin number is shown as the name it stands for. */
const shownName = (name: unknown): string => legacyNumberToPin(name) ?? String(name);

/** The use that goes with each kind of signal. */
const USE_OF: Record<SignalKind, PinUse> = { level: "output", pwm: "output", data: "output", servo: "servo", tone: "tone" };

class BoardState {
    /**
     * The errors a program can cause on the board. The text is what the runner gets; the
     * controls translate it for the user (simulation_controls_controller.js).
     */
    static errors = {
        motorNumber: "Motor does not exist",
        backlight: "Backlight is on or off",
    };

    /**
     * The words a program uses for a pin: the generated code names a pin with its name (LED0,
     * SW_N). A word is the old number of the pin when it has one, so that a program can count
     * with pins as on the board (from LED0 to LED7), and else the name as a text. The board
     * reads both as the name (pinOf).
     */
    static pinConstants(): Record<string, string | number> {
        const constants: Record<string, string | number> = {};
        for (const name of Object.keys(ALL_PINS)) {
            constants[name] = pinToLegacyNumber(name) ?? name;
        }
        return constants;
    }

    /** The pin table of the board that is simulated. */
    definition: BoardPins;
    private pins = new Map<string, Pin>();
    private lcdContent: string[] = [];
    private motorSpeeds: number[] = [];
    /** The distance of each sonar part, by the pin of its echo. */
    private sonars = new Map<string, number>();
    /**
     * The distance the scenario's own sonar measures (the slider next to the board, the robot at
     * the wall), or null for a scenario without one. It is not tied to pins: the program reads it
     * on whichever pins its sonar block names.
     */
    private scenarioSonarDistance: number | null = null;
    /** Values of a scenario's own parts that are on no pin (the drawing robot's motors and pen). */
    private scenarioValues = new Map<string, number>();
    /** What the program used each pin for in this run, with the name it used. */
    private uses = new Map<string, Map<PinUse, string>>();
    private notes: BoardNote[] = [];
    private noteKeys = new Set<string>();
    /** The simulated time, for the share of the time a pin is high. */
    private now: () => number = () => 0;
    private lastTick = 0;

    constructor(board: BoardKey = DEFAULT_BOARD) {
        this.definition = BOARD_PINS[board] || BOARD_PINS[DEFAULT_BOARD];
        this.resetBoard();
    }

    // ------------------------------------------------------------------------------------------
    // The board
    // ------------------------------------------------------------------------------------------

    get boardKey(): BoardKey {
        return this.definition.key;
    }

    /** Makes this the simulated board; it starts in its first state. */
    setBoard(board: BoardKey): void {
        this.definition = BOARD_PINS[board] || BOARD_PINS[DEFAULT_BOARD];
        this.resetBoard();
    }

    /** The clock of the simulation (program_runner.ts), in ms. */
    setClock(now: () => number): void {
        this.now = now;
        this.lastTick = now();
    }

    /** Puts the board in its first state: nothing on its pins, an empty LCD, no notes. */
    resetBoard(): void {
        this.pins.clear();
        const lcd = this.definition.parts.lcd;
        this.lcdContent = lcd ? Array.from({ length: lcd.rows }, () => " ".repeat(lcd.columns)) : [];
        this.motorSpeeds = new Array(this.definition.parts.motors).fill(0);
        // A button that is not pressed gives a high level.
        for (const name of Object.values(this.definition.parts.buttons || {})) {
            this.setInput(name, 1);
        }
        // The scenario's own sonar is kept: its distance belongs to the scenario's world (the robot
        // before a wall, the slider), so a program reads it right from its first instruction.
        this.sonars.clear();
        this.scenarioValues.clear();
        this.uses.clear();
        this.notes = [];
        this.noteKeys.clear();
        this.lastTick = this.now();
    }

    // ------------------------------------------------------------------------------------------
    // Pin names
    // ------------------------------------------------------------------------------------------

    /**
     * The pin of this board that a name stands for. Two names with the same answer are one pin.
     * An old pin number (the numbering of the Dwenguino) is read as the name it had.
     * @returns null when the board has no such pin
     */
    pinOf(name: unknown): string | null {
        return pinOnBoard(name, this.definition);
    }

    /** @returns true when the pin of this name can give values between off and on (analogWrite) */
    isPWMPin(name: unknown): boolean {
        const text = String(name);
        const abilities = this.definition.pins[text] || this.definition.pins[legacyNumberToPin(text) || ""];
        return !!abilities && abilities.pwm;
    }

    private pin(name: unknown): Pin | null {
        const id = this.pinOf(name);
        if (id === null) {
            return null;
        }
        let pin = this.pins.get(id);
        if (!pin) {
            pin = { out: null, in: null, volt: null, last: null, duty: 0, dutySince: this.now(), dutySum: 0, shown: 0 };
            this.pins.set(id, pin);
        }
        return pin;
    }

    // ------------------------------------------------------------------------------------------
    // The program's side (simulation_sandbox.js)
    // ------------------------------------------------------------------------------------------

    /**
     * The program puts a signal on a pin. The use is written down, and the pin's parts see the
     * signal from now on.
     */
    output(name: unknown, kind: SignalKind, value: unknown): void {
        const pin = this.usedPin(name, USE_OF[kind]);
        if (!pin) {
            return;
        }
        this.closeDuty(pin);
        pin.out = { kind, value };
        pin.last = "out";
        pin.duty = kind === "level" ? (Number(value) ? 1 : 0) : kind === "pwm" ? Math.max(0, Math.min(1, Number(value) / 255)) : 0;
    }

    /** The program reads a pin: what was put on it last, by a part or by the program itself. */
    input(name: unknown): unknown {
        const pin = this.usedPin(name, "input");
        return pin ? this.valueOf(pin) : 0;
    }

    /**
     * The program reads a pin with analogRead. A pin with a voltage of a circuit on it gives that
     * voltage as a number from 0 to the board's highest value; any other pin gives what input() gives.
     */
    inputAnalog(name: unknown): unknown {
        const pin = this.usedPin(name, "input");
        if (pin && pin.last === "in" && pin.volt !== null) {
            const share = Math.max(0, Math.min(1, pin.volt / this.definition.voltage));
            return Math.round(share * this.definition.analogMax);
        }
        return pin ? this.valueOf(pin) : 0;
    }

    /** The program uses these pins for a sonar; it gets the distance in cm. */
    sonar(trigPin: unknown, echoPin: unknown): number {
        this.usedPin(trigPin, "sonar");
        this.usedPin(echoPin, "sonar");
        return this.getSonarDistance(trigPin, echoPin);
    }

    /** Writes a note for the user; the same note is given once per run. */
    addNote(note: BoardNote): void {
        const key = JSON.stringify(note);
        if (!this.noteKeys.has(key) && this.notes.length < MAX_NOTES) {
            this.noteKeys.add(key);
            this.notes.push(note);
        }
    }

    /** The notes of this run, oldest first. */
    getNotes(): BoardNote[] {
        return this.notes.slice();
    }

    /** The pin, with the use written down; null and a note when the board has no such pin. */
    private usedPin(name: unknown, use: PinUse): Pin | null {
        const id = this.pinOf(name);
        if (id === null) {
            this.addNote({ id: "missingPin", name: shownName(name) });
            return null;
        }
        const pin = this.pin(id) as Pin;
        let uses = this.uses.get(id);
        if (!uses) {
            uses = new Map();
            this.uses.set(id, uses);
        }
        if (!uses.has(use)) {
            for (const [other, otherName] of uses) {
                if (this.clash(pin, other, use)) {
                    this.addNote({ id: "sharedPin", pin: id, uses: [{ use: other, name: otherName }, { use, name: shownName(name) }] });
                }
            }
            uses.set(use, shownName(name));
        }
        return pin;
    }

    /**
     * Two uses of one pin in one run are two things at once, with one exception: a program may
     * read back a pin it writes (to toggle an LED), as long as no part puts a value on that pin.
     */
    private clash(pin: Pin, a: PinUse, b: PinUse): boolean {
        const readBack = (a === "output" && b === "input") || (a === "input" && b === "output");
        return !readBack || pin.in !== null;
    }

    // ------------------------------------------------------------------------------------------
    // The parts' side (the board picture, the parts of a scenario)
    // ------------------------------------------------------------------------------------------

    /** A part puts a value on a pin (a button, a sensor). */
    setInput(name: unknown, value: unknown): void {
        const pin = this.pin(name);
        if (pin) {
            pin.in = value;
            pin.volt = null;
            pin.last = "in";
        }
    }

    /**
     * A circuit puts a voltage on a pin (the breadboard). A digital read gives 1 from 0.6 of the
     * board's voltage on and 0 up to 0.3 of it, as the chips do; between the two it keeps what it
     * gave before. An analog read gives the voltage (inputAnalog).
     */
    setInputVolt(name: unknown, volt: number): void {
        const pin = this.pin(name);
        if (pin) {
            const share = volt / this.definition.voltage;
            const before = pin.volt !== null && pin.in === 1 ? 1 : 0;
            pin.in = share >= 0.6 ? 1 : share <= 0.3 ? 0 : before;
            pin.volt = volt;
            pin.last = "in";
        }
    }

    /** No part puts a value on the pin any more: a read gives what the program wrote, or 0. */
    clearInput(name: unknown): void {
        const pin = this.pin(name);
        if (pin) {
            pin.in = null;
            pin.volt = null;
            pin.last = pin.out ? "out" : null;
        }
    }

    /**
     * The share of the time the program held the pin high in the last step of the scenario (0 to 1;
     * a PWM value counts as its share). null when the program does not drive the pin high or low:
     * it wrote nothing to it, or a servo or tone signal.
     */
    outputDuty(name: unknown): number | null {
        const pin = this.pin(name);
        return pin && pin.out && (pin.out.kind === "level" || pin.out.kind === "pwm") ? pin.shown : null;
    }

    /** The signal the program put on the pin last; null when it wrote nothing to it. */
    outputSignal(name: unknown): Signal | null {
        const pin = this.pin(name);
        return pin && pin.out ? { ...pin.out } : null;
    }

    /** @returns true when the program used the pin for this in this run */
    isUsedAs(name: unknown, use: PinUse): boolean {
        const id = this.pinOf(name);
        return id !== null && !!this.uses.get(id)?.has(use);
    }

    /** What a part puts on the pin; null when no part does. */
    inputOn(name: unknown): unknown {
        const pin = this.pin(name);
        return pin ? pin.in : null;
    }

    /** What is on the pin: what was put on it last, by the program or by a part; 0 for nothing. */
    getIoPinState(name: unknown): any {
        const pin = this.pin(name);
        return pin ? this.valueOf(pin) : 0;
    }

    /** As setInput: for the parts of a scenario. */
    setIoPinState(name: unknown, state: unknown): void {
        this.setInput(name, state);
    }

    /**
     * What the program puts on the pin as this kind of signal: a servo sees only a servo signal.
     * @returns the value, or null when the program's last signal on the pin is of another kind
     */
    signalOn(name: unknown, kind: SignalKind): unknown {
        const pin = this.pin(name);
        return pin && pin.out && pin.out.kind === kind ? pin.out.value : null;
    }

    /**
     * How bright an LED on this pin is, from 0 to 1: the share of the time the pin was high in
     * the last step of the scenario. A pin that switches faster than the eye looks dim, and so
     * does a PWM value.
     */
    brightness(name: unknown): number {
        const pin = this.pin(name);
        return pin ? pin.shown : 0;
    }

    /**
     * A step of the scenario begins: the share of the time each pin was high since the last one is
     * what its LED shows. When no time has passed (a pause, a stop), it is the level of now.
     */
    tick(): void {
        const now = this.now();
        const dt = now - this.lastTick;
        for (const pin of this.pins.values()) {
            this.closeDuty(pin);
            pin.shown = dt > 0 ? Math.max(0, Math.min(1, pin.dutySum / dt)) : pin.duty;
            pin.dutySum = 0;
        }
        this.lastTick = now;
    }

    /**
     * The run stands still (a pause, a step that is done, the end of the program): every LED shows
     * the level of this moment, not a share of the last step.
     */
    settle(): void {
        for (const pin of this.pins.values()) {
            this.closeDuty(pin);
            pin.shown = pin.duty;
            pin.dutySum = 0;
        }
        this.lastTick = this.now();
    }

    private closeDuty(pin: Pin): void {
        const now = this.now();
        pin.dutySum += pin.duty * Math.max(0, now - Math.max(pin.dutySince, this.lastTick));
        pin.dutySince = now;
    }

    private valueOf(pin: Pin): unknown {
        if (pin.last === "in") {
            return pin.in;
        }
        return pin.last === "out" && pin.out ? pin.out.value : 0;
    }

    // ------------------------------------------------------------------------------------------
    // Built-in parts
    // ------------------------------------------------------------------------------------------

    /** @returns true when the board has this part built in */
    has(part: BoardPart): boolean {
        return boardHas(this.definition, part);
    }

    /** The number of rows of the LCD; 0 for a board without one. */
    get lcdRows(): number {
        return this.lcdContent.length;
    }

    setLcdContent(line: number, text: string): void {
        if (line < 0 || line >= this.lcdContent.length) {
            return; // not on the screen
        }
        const columns = (this.definition.parts.lcd as { columns: number }).columns;
        this.lcdContent[line] = text.length > columns ? text.substring(0, columns) : text;
    }

    /** The text on a row of the LCD; an empty row for a row that does not exist. */
    getLcdContent(line: number): string {
        return this.lcdContent[line] ?? " ".repeat(this.definition.parts.lcd?.columns ?? 16);
    }

    setBacklight(status: unknown): void {
        if (status != 1 && status != 0) {
            throw new Error(BoardState.errors.backlight);
        }
        const lcd = this.definition.parts.lcd;
        if (lcd) {
            this.output(lcd.backlight, "level", status == 1 ? 1 : 0);
        }
    }

    getBackLightStatus(): number {
        const lcd = this.definition.parts.lcd;
        return lcd && this.signalOn(lcd.backlight, "level") ? 1 : 0;
    }

    /** The frequency the buzzer plays, in Hz; 0 for silence. */
    getTonePlaying(): number {
        return Number(this.signalOn("BUZZER", "tone")) || 0;
    }

    /** The angle of the servo on connector 1, 2, ... of the board. */
    getServoAngle(servoNr: number): number {
        const name = this.definition.parts.servos[servoNr - 1];
        return name ? Number(this.signalOn(name, "servo")) || 0 : 0;
    }

    setServoAngle(servoNr: number, angle: number): void {
        const name = this.definition.parts.servos[servoNr - 1];
        if (name) {
            this.output(name, "servo", angle);
        }
    }

    /** Motor 1 and 2 exist as blocks on every board; another number is an error of the program. */
    setMotorSpeed(motorNr: unknown, speed: number): void {
        if (motorNr != 1 && motorNr != 2) {
            throw new Error(BoardState.errors.motorNumber);
        }
        if (Number(motorNr) > this.motorSpeeds.length) {
            this.addNote({ id: "missingPart", part: "motors" });
            return;
        }
        this.motorSpeeds[Number(motorNr) - 1] = Math.max(-255, Math.min(255, speed));
    }

    getMotorSpeed(motorNr: unknown): number {
        if (motorNr != 1 && motorNr != 2) {
            throw new Error(BoardState.errors.motorNumber);
        }
        return this.motorSpeeds[Number(motorNr) - 1] || 0;
    }

    /** The pin name of an LED of the board: 0 to 7 for the row, 8 for LED 13. Null when the board has no such LED. */
    private ledName(index: number): string | null {
        const parts = this.definition.parts;
        return index === 8 ? parts.led13 : parts.leds[index] ?? null;
    }

    setLedState(index: number, state: unknown): void {
        // A board without that LED still has the name (on the Halberd every LED name is its one LED).
        this.output(index === 8 ? "LED13" : "LED" + index, "level", Number(state) ? 1 : 0);
    }

    /** @returns 1 when the LED is on, 0 when it is off */
    getLedState(index: number): number {
        const name = this.ledName(index);
        return name && this.getIoPinState(name) ? 1 : 0;
    }

    /** How bright an LED of the board is, from 0 to 1 (see brightness). */
    getLedBrightness(index: number): number {
        const name = this.ledName(index);
        return name ? this.brightness(name) : 0;
    }

    /** The built-in RGB LED: how bright its red, green and blue are, each from 0 to 1. Null without one. */
    getRgbLed(): [number, number, number] | null {
        const pins = this.definition.parts.rgbLed;
        return pins ? [this.brightness(pins[0]), this.brightness(pins[1]), this.brightness(pins[2])] : null;
    }

    private buttonName(index: number): string | null {
        const buttons = this.definition.parts.buttons;
        const pinName: string | undefined = ButtonMap.mapIndexToButtonPinName(index);
        return buttons && pinName ? buttons[pinName.replace("SW_", "") as ButtonName] ?? null : null;
    }

    /** @param state 0 when the button is pressed, 1 when it is not */
    setButtonState(index: number, state: unknown): void {
        const name = this.buttonName(index);
        if (name && this.pin(name)!.in !== state) {
            this.setInput(name, state);
        }
    }

    getButtonState(index: number): unknown {
        const name = this.buttonName(index);
        return name ? this.pin(name)!.in : 1;
    }

    // ------------------------------------------------------------------------------------------
    // Sonars, and values of a scenario's own parts
    // ------------------------------------------------------------------------------------------

    /** For a sonar that is connected to pins of its own (a part of the social robot). */
    setSonarDistance(trigPin: unknown, echoPin: unknown, dist: number): void {
        const echo = this.pinOf(echoPin);
        if (echo !== null) {
            this.sonars.set(echo, dist);
        }
    }

    /** No sonar part is connected to any pin any more. */
    clearSonarDistances(): void {
        this.sonars.clear();
    }

    /**
     * What a sonar block with these pins reads: the scenario's own sonar when it has one, else
     * the sonar part that is connected to the echo pin.
     */
    getSonarDistance(trigPin: unknown, echoPin: unknown): number {
        if (this.scenarioSonarDistance !== null) {
            return this.scenarioSonarDistance;
        }
        const echo = this.pinOf(echoPin);
        return (echo !== null && this.sonars.get(echo)) || 0;
    }

    /** @param dist the distance in cm, or null when the scenario has no sonar */
    setScenarioSonarDistance(dist: number | null): void {
        this.scenarioSonarDistance = dist;
    }

    /** @returns the distance of the scenario's own sonar in cm; 0 when it has none */
    getScenarioSonarDistance(): number {
        return this.scenarioSonarDistance === null ? 0 : this.scenarioSonarDistance;
    }

    /** A value of a part of the scenario that is on no pin of the board. */
    getScenarioValue(key: string): number {
        return this.scenarioValues.get(key) || 0;
    }

    setScenarioValue(key: string, value: number): void {
        this.scenarioValues.set(key, value);
    }
}

export default BoardState;
