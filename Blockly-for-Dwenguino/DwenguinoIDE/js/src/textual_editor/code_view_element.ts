/**
 * What the IDE uses of <dwengo-code-view> (dashboards/js/src/components/ide/code_view.ts, A9.4). The
 * element comes from the dashboards bundle; this bundle only talks to it through these properties,
 * methods and events.
 */
export interface CodeFile {
    id: string;
    title: string;
    unsaved: boolean;
}

export type CodePanel = "output" | "serial";

export interface EditorSettings {
    fontSize: number;
    compact: boolean;
}

export interface CodeViewElement extends HTMLElement {
    files: CodeFile[];
    selected: string | null;
    examples: string[];
    readonly fontSize?: number;
    readonly compact?: boolean;
    showStatus?(text: string): void;
    revealPanel?(panel: CodePanel): void;
    revealEditor?(): void;
}
