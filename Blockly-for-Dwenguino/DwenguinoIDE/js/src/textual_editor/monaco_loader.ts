import type * as Monaco from "monaco-editor/editor";
import { loadMonacoMessages } from "./monaco_language";

export type MonacoApi = typeof Monaco;

let loading: Promise<MonacoApi> | null = null;

/** The page's language; English when the page doesn't say (the unit tests). */
function pageLanguage(): string {
    return globalThis.DwengoUI?.getLanguage?.() ?? "en";
}

/**
 * Monaco is a chunk of its own (A9.2): the IDE loads it the first time the code view is shown, so
 * students who only use blocks never download it. Its own texts in the page's language are set first
 * (A9.7), because Monaco reads them when its code runs. Every call returns the same promise.
 */
export function loadMonaco(): Promise<MonacoApi> {
    loading ??= loadMonacoMessages(pageLanguage())
        .then(() => import(/* webpackChunkName: "monaco" */ "./monaco_setup"))
        .then((setup) => setup.monaco);
    return loading;
}
