export {};

declare global {
    /**
     * Set by dashboards.bundle.js, which the page loads before the IDE: see
     * dashboards/js/src/components/ide/index.ts (dialogs) and localization/ide_page.ts (texts).
     */
    var DwengoUI: {
        /** The IDE text with this id (the old translation key, parts joined with "."). */
        t(id: string): string;
        /** The page's language code ("nl", "en", ...). */
        getLanguage(): string;
        /** Language code → its name in that language. */
        languages: Record<string, string>;
        localeReady: Promise<void>;
        showDialog(options: unknown): unknown;
    };
}
