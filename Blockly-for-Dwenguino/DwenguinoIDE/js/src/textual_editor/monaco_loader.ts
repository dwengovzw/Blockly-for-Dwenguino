import type * as Monaco from "monaco-editor/editor";

export type MonacoApi = typeof Monaco;

let loading: Promise<MonacoApi> | null = null;

/**
 * Monaco is a chunk of its own (A9.2): the IDE loads it the first time the code view is shown, so
 * students who only use blocks never download it. Every call returns the same promise.
 */
export function loadMonaco(): Promise<MonacoApi> {
    loading ??= import(/* webpackChunkName: "monaco" */ "./monaco_setup").then((setup) => setup.monaco);
    return loading;
}
