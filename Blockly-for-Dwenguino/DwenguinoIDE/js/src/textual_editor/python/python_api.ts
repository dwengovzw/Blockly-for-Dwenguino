/**
 * The description of the firmware's `dwenguino` package (A18.6): dwenguino_api.json in the
 * board's firmware folder, written from the package's source in the firmware repository. The
 * code view's help for Python comes from it, so it always fits the firmware the editor offers.
 */
export interface ApiParameter {
    name: string;
    /** The value when it is left out, as Python text. */
    default?: string;
}

export interface ApiCallable {
    name: string;
    parameters: ApiParameter[];
    doc: string;
}

export interface ApiClass extends ApiCallable {
    methods: ApiCallable[];
    /** What an object of the class has besides methods; "[]" is what an index gives (leds[0]). */
    attributes: { name: string; type: string }[];
}

export interface PythonApi {
    /** The objects a program gets from `from dwenguino import *`, with their class. */
    objects: { name: string; type: string }[];
    functions: ApiCallable[];
    classes: ApiClass[];
    /** Pin names, HIGH and LOW. */
    constants: string[];
    /** The classes a program makes objects of itself (Sonar, Servo, ...). */
    constructible: string[];
}

const isName = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z_\[][A-Za-z0-9_\]]{0,60}$/.test(value);

function callable(json: unknown): ApiCallable | null {
    const { name, parameters, doc } = (json ?? {}) as Record<string, unknown>;
    if (!isName(name) || !Array.isArray(parameters)) {
        return null;
    }
    return {
        name,
        doc: typeof doc === "string" ? doc : "",
        parameters: parameters.filter((p) => isName(p?.name)).map((p) => (typeof p.default === "string" ? { name: p.name, default: p.default } : { name: p.name })),
    };
}

/** The description as the help uses it; null when the JSON is not one. What it does not understand is left out. */
export function readPythonApi(json: unknown): PythonApi | null {
    if (!json || typeof json !== "object") {
        return null;
    }
    const data = json as Record<string, unknown>;
    const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
    const typed = (value: unknown) => list(value).filter((o: any) => isName(o?.name) && isName(o?.type)).map((o: any) => ({ name: o.name as string, type: o.type as string }));
    const classes: ApiClass[] = [];
    for (const entry of list(data.classes)) {
        const base = callable(entry);
        if (base) {
            const raw = entry as Record<string, unknown>;
            classes.push({ ...base, methods: list(raw.methods).map(callable).filter((m): m is ApiCallable => m !== null), attributes: typed(raw.attributes) });
        }
    }
    if (classes.length === 0 && list(data.functions).length === 0) {
        return null;
    }
    return {
        objects: typed(data.objects),
        functions: list(data.functions).map(callable).filter((f): f is ApiCallable => f !== null),
        classes,
        constants: list(data.constants).filter(isName),
        constructible: list(data.constructible).filter(isName),
    };
}
