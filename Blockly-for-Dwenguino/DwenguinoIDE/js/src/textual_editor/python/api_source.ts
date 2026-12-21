/**
 * Where the code view finds the description of the `dwenguino` package (A18.6): the IDE sets the
 * address of dwenguino_api.json in the firmware folder (dwenguino_blockly.js); it is fetched the
 * first time a Python file asks for help, and once.
 */
import { readPythonApi, type PythonApi } from "./python_api";

let address = "";
let loading: Promise<PythonApi | null> | null = null;

export function setPythonApiAddress(url: string): void {
    if (url !== address) {
        address = url;
        loading = null;
    }
}

/** The description, or null when the site has none (the help then says nothing). */
export function pythonApi(): Promise<PythonApi | null> {
    if (!address) {
        return Promise.resolve(null);
    }
    loading ??= fetch(address)
        .then(async (response) => (response.ok ? readPythonApi(await response.json()) : null))
        .catch(() => null);
    return loading;
}
