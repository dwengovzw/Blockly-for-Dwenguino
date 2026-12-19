/**
 * What a student's program can use on each board (A9.5), curated by hand from the boards' headers.
 * backend/compilation/scripts/extract_code_catalog.mjs lists what the headers declare per board: run it
 * after adding a board or a library, and compare. The descriptions are in
 * dashboards/js/src/localization/ide_code_messages.ts.
 *
 * Signatures are written for students: readable parameter names, the types of the Dwenguino (AVR)
 * where the boards differ only in integer width.
 */
import type { BoardKey, Catalog, CatalogCallable, CatalogClass, CatalogConstant, CatalogObject } from "./types";

const V3: BoardKey[] = ["dwenguino_v3"];
const HALBERD: BoardKey[] = ["halberd"];
const NOT_V3: BoardKey[] = ["dwenguino", "halberd"];
const NOT_HALBERD: BoardKey[] = ["dwenguino", "dwenguino_v3"];

/** The name of "int digitalRead(uint8_t pin)": digitalRead. */
export function signatureName(signature: string): string {
    const match = /([A-Za-z_]\w*)\s*\(/.exec(signature);
    if (!match) {
        throw new Error(`Not a signature: ${signature}`);
    }
    return match[1];
}

/** Callables from signatures; consecutive signatures with the same name are overloads of one. */
function callables(prefix: string, signatures: (string | [string, { boards?: BoardKey[]; doc?: string }])[]): CatalogCallable[] {
    const result: CatalogCallable[] = [];
    for (const item of signatures) {
        const [signature, options] = typeof item === "string" ? [item, {}] : item;
        const name = signatureName(signature);
        const last = result[result.length - 1];
        if (last && last.name === name) {
            last.signatures.push(signature);
            continue;
        }
        result.push({ name, signatures: [signature], doc: options.doc ?? `code.${prefix}${name}`, ...(options.boards ? { boards: options.boards } : {}) });
    }
    return result;
}

const functions = (...signatures: Parameters<typeof callables>[1]) => callables("", signatures);
const methods = (className: string, ...signatures: Parameters<typeof callables>[1]) => callables(`${className}.`, signatures);

function constants(type: string, names: string[], options: { boards?: BoardKey[]; doc?: string } = {}): CatalogConstant[] {
    return names.map((name) => ({ name, type, doc: options.doc ?? `code.${name}`, ...(options.boards ? { boards: options.boards } : {}) }));
}

function cls(name: string, entry: Omit<CatalogClass, "name" | "doc"> & { doc?: string }): CatalogClass {
    return { name, doc: `code.${name}`, ...entry };
}

function object(name: string, className: string, options: Partial<CatalogObject> = {}): CatalogObject {
    return { name, className, doc: `code.${name}`, ...options };
}

export const CATALOG: Catalog = {
    functions: functions(
        // Digital and analog pins
        "void pinMode(uint8_t pin, uint8_t mode)",
        "void digitalWrite(uint8_t pin, uint8_t value)",
        "int digitalRead(uint8_t pin)",
        "int analogRead(uint8_t pin)",
        ["uint32_t analogReadMilliVolts(uint8_t pin)", { boards: V3 }],
        "void analogWrite(uint8_t pin, int value)",
        ["void analogReference(uint8_t mode)", { boards: NOT_V3 }],
        // Sound
        "void tone(uint8_t pin, unsigned int frequency)",
        "void tone(uint8_t pin, unsigned int frequency, unsigned long duration)",
        "void noTone(uint8_t pin)",
        // Time
        "void delay(unsigned long ms)",
        "void delayMicroseconds(unsigned int us)",
        "unsigned long millis()",
        "unsigned long micros()",
        "unsigned long pulseIn(uint8_t pin, uint8_t state)",
        "unsigned long pulseIn(uint8_t pin, uint8_t state, unsigned long timeout)",
        // Bits and bytes
        "uint8_t shiftIn(uint8_t dataPin, uint8_t clockPin, uint8_t bitOrder)",
        "void shiftOut(uint8_t dataPin, uint8_t clockPin, uint8_t bitOrder, uint8_t value)",
        "bitRead(value, bit)",
        "bitWrite(value, bit, bitValue)",
        "bitSet(value, bit)",
        "bitClear(value, bit)",
        "bit(n)",
        "lowByte(w)",
        "highByte(w)",
        // Interrupts
        "void attachInterrupt(uint8_t interrupt, void (*function)(void), int mode)",
        "void detachInterrupt(uint8_t interrupt)",
        "digitalPinToInterrupt(pin)",
        "void interrupts()",
        "void noInterrupts()",
        // Calculations
        "min(a, b)",
        "max(a, b)",
        "abs(x)",
        "constrain(x, low, high)",
        "long map(long value, long fromLow, long fromHigh, long toLow, long toHigh)",
        "double pow(double base, double exponent)",
        "double sqrt(double x)",
        "sq(x)",
        "round(x)",
        "double sin(double radians)",
        "double cos(double radians)",
        "double tan(double radians)",
        "radians(degrees)",
        "degrees(radians)",
        "long random(long max)",
        "long random(long min, long max)",
        "void randomSeed(unsigned long seed)",
        // Characters
        "bool isDigit(int c)",
        "bool isAlpha(int c)",
        "bool isAlphaNumeric(int c)",
        "bool isSpace(int c)",
        "bool isUpperCase(int c)",
        "bool isLowerCase(int c)",
        // The Dwenguino library
        "void initDwenguino()",
    ),

    constants: [
        ...constants("int", ["HIGH", "LOW"]),
        ...constants("int", ["INPUT", "OUTPUT", "INPUT_PULLUP"]),
        ...constants("int", ["CHANGE", "RISING", "FALLING"]),
        ...constants("int", ["LSBFIRST", "MSBFIRST"]),
        ...constants("int", ["DEC", "HEX", "BIN"]),
        ...constants("double", ["PI", "HALF_PI", "TWO_PI"]),
        ...constants("int", ["PRESSED"]),
        ...constants("uint8_t", ["LEDS"], { boards: NOT_HALBERD }),
        ...constants("uint8_t", ["MOTOR_1_0", "MOTOR_2_0"], { doc: "code.MOTOR_PWM" }),
        ...constants("uint8_t", ["MOTOR_1_1", "MOTOR_2_1"], { doc: "code.MOTOR_DIR" }),
    ],

    classes: [
        // Printing (Serial, dwenguinoLCD) and reading (Serial)
        cls("Print", {
            internal: true,
            constructors: [],
            methods: methods("Print",
                "size_t print(value)",
                "size_t print(value, int format)",
                "size_t println()",
                "size_t println(value)",
                "size_t println(value, int format)",
                "size_t write(uint8_t byte)",
            ),
        }),
        cls("Stream", {
            internal: true,
            base: "Print",
            constructors: [],
            methods: methods("Stream",
                "int available()",
                "int read()",
                "int peek()",
                "void setTimeout(unsigned long ms)",
                "long parseInt()",
                "float parseFloat()",
                "String readString()",
                "String readStringUntil(char terminator)",
            ),
        }),
        cls("HardwareSerial", {
            internal: true,
            base: "Stream",
            constructors: [],
            methods: methods("HardwareSerial",
                "void begin(unsigned long baud)",
                "void end()",
                "void flush()",
            ),
        }),
        cls("BufferedLCD", {
            internal: true,
            base: "Print",
            header: "Dwenguino.h",
            constructors: [],
            methods: methods("BufferedLCD",
                "void clear()",
                "void home()",
                "void setCursor(uint8_t column, uint8_t row)",
                "void backlightOn()",
                "void backlightOff()",
                "void display()",
                "void noDisplay()",
                "void cursor()",
                "void noCursor()",
                "void blink()",
                "void noBlink()",
                "void scrollDisplayLeft()",
                "void scrollDisplayRight()",
                "void createChar(uint8_t location, uint8_t charmap[])",
            ),
        }),
        cls("DCMotor", {
            header: "DwenguinoMotor.h",
            constructors: ["DCMotor(uint8_t pwmPin, uint8_t directionPin)"],
            methods: methods("DCMotor",
                "void init()",
                "void setSpeed(int speed)",
            ),
        }),
        cls("Servo", {
            header: "Servo.h",
            constructors: ["Servo()"],
            methods: methods("Servo",
                "uint8_t attach(int pin)",
                "uint8_t attach(int pin, int minMicroseconds, int maxMicroseconds)",
                "void write(int angle)",
                "void writeMicroseconds(int us)",
                "int read()",
                "bool attached()",
                "void detach()",
            ),
        }),
        cls("NewPing", {
            boards: NOT_V3,
            header: "NewPing.h",
            constructors: ["NewPing(uint8_t triggerPin, uint8_t echoPin, unsigned int maxDistanceCm)"],
            methods: methods("NewPing",
                "unsigned int ping()",
                "unsigned long ping_cm()",
                "unsigned long ping_in()",
                "unsigned long ping_median(uint8_t iterations)",
                "unsigned int convert_cm(unsigned int echoTime)",
            ),
        }),
        cls("TwoWire", {
            internal: true,
            base: "Stream",
            header: "Wire.h",
            constructors: [],
            methods: methods("TwoWire",
                "void begin()",
                "void setClock(uint32_t frequency)",
                "void beginTransmission(uint8_t address)",
                "uint8_t endTransmission()",
                "uint8_t requestFrom(uint8_t address, uint8_t quantity)",
                "void onReceive(void (*function)(int))",
                "void onRequest(void (*function)(void))",
            ),
        }),
        cls("EEPROMClass", {
            internal: true,
            boards: NOT_HALBERD,
            header: "EEPROM.h",
            constructors: [],
            methods: methods("EEPROMClass",
                "uint8_t read(int address)",
                "void write(int address, uint8_t value)",
                "void update(int address, uint8_t value)",
                ["bool begin(size_t size)", { boards: V3 }],
                ["bool commit()", { boards: V3 }],
            ),
        }),
        cls("String", {
            constructors: ["String(value)"],
            methods: methods("String",
                "unsigned int length()",
                "char charAt(unsigned int index)",
                "int indexOf(value)",
                "String substring(unsigned int from)",
                "String substring(unsigned int from, unsigned int to)",
                "long toInt()",
                "float toFloat()",
                "void trim()",
                "void toUpperCase()",
                "void toLowerCase()",
                "bool equals(String other)",
                "bool startsWith(String prefix)",
            ),
        }),
        cls("WiFiClass", {
            internal: true,
            boards: V3,
            header: "WiFi.h",
            constructors: [],
            methods: methods("WiFiClass",
                "wl_status_t begin(const char* ssid, const char* password)",
                "wl_status_t status()",
                "IPAddress localIP()",
                "bool disconnect()",
            ),
        }),
        cls("HalberdGripper", {
            boards: HALBERD,
            header: "HalberdGripper.h",
            constructors: ["HalberdGripper()"],
            methods: methods("HalberdGripper",
                "bool begin(const char* name)",
                "void update()",
                "bool isConnected()",
                "void configureAxis(uint8_t axisId, float minValue, float maxValue, float maxSpeed)",
                "void definePose(const char* name, const float* axisTargets)",
                "void reportPosition(uint8_t axisId, float position)",
                "void setGrasped(bool grasped)",
                "void setMoving(bool moving)",
                "void commandDone()",
                "void onOpen(void (*function)())",
                "void onClose(void (*function)())",
                "void onStop(void (*function)())",
            ),
        }),
        cls("HalberdGripperSensor", {
            boards: HALBERD,
            header: "HalberdGripperSensor.h",
            constructors: ["HalberdGripperSensor()"],
            methods: methods("HalberdGripperSensor",
                "bool begin()",
                "uint16_t readPressureRaw()",
                "float readPressureVoltage()",
                "bool readDistance(uint16_t& distanceMm)",
                "uint16_t lastDistanceMm()",
                "bool distanceSensorConnected()",
            ),
        }),
    ],

    objects: [
        object("Serial", "HardwareSerial"),
        object("dwenguinoLCD", "BufferedLCD", { header: "Dwenguino.h" }),
        object("Wire", "TwoWire", { header: "Wire.h" }),
        object("EEPROM", "EEPROMClass", { header: "EEPROM.h", boards: NOT_HALBERD }),
        object("WiFi", "WiFiClass", { header: "WiFi.h", boards: V3 }),
    ],

    keywords: [
        "void", "bool", "boolean", "char", "byte", "int", "long", "unsigned", "float", "double", "String",
        "uint8_t", "int8_t", "uint16_t", "int16_t", "uint32_t", "int32_t", "const", "static", "volatile",
        "if", "else", "for", "while", "do", "switch", "case", "default", "break", "continue", "return",
        "true", "false", "sizeof", "struct", "#include", "#define",
    ],

    snippets: [
        { label: "setup / loop", body: "void setup() {\n\t${1:initDwenguino();}\n}\n\nvoid loop() {\n\t$0\n}", doc: "code.snippet.program" },
        { label: "if", body: "if (${1:condition}) {\n\t$0\n}", doc: "code.snippet.if" },
        { label: "if / else", body: "if (${1:condition}) {\n\t$2\n} else {\n\t$0\n}", doc: "code.snippet.ifElse" },
        { label: "for", body: "for (int ${1:i} = 0; ${1:i} < ${2:10}; ${1:i}++) {\n\t$0\n}", doc: "code.snippet.for" },
        { label: "while", body: "while (${1:condition}) {\n\t$0\n}", doc: "code.snippet.while" },
        { label: "switch", body: "switch (${1:value}) {\n\tcase ${2:1}:\n\t\t$0\n\t\tbreak;\n\tdefault:\n\t\tbreak;\n}", doc: "code.snippet.switch" },
        { label: "function", body: "${1:void} ${2:name}(${3}) {\n\t$0\n}", doc: "code.snippet.function" },
    ],
};

/** Whether an entry is on the board. */
export function onBoard(entry: { boards?: readonly BoardKey[] }, board: BoardKey): boolean {
    return !entry.boards || entry.boards.includes(board);
}

/** The catalog of one board: entries and methods the board lacks are left out. */
export function catalogFor(board: BoardKey, catalog: Catalog = CATALOG): Catalog {
    return {
        functions: catalog.functions.filter((f) => onBoard(f, board)),
        constants: catalog.constants.filter((c) => onBoard(c, board)),
        classes: catalog.classes.filter((c) => onBoard(c, board)).map((c) => ({ ...c, methods: c.methods.filter((m) => onBoard(m, board)) })),
        objects: catalog.objects.filter((o) => onBoard(o, board)),
        keywords: catalog.keywords,
        snippets: catalog.snippets,
    };
}
