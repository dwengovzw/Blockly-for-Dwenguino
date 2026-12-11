// shared/constants/languages.ts
//
// The languages of the IDE and the dashboards. The backend renders the chosen language into the
// IDE page (its translation and Blockly's language file); the frontend sets it with @lit/localize.
// Every code except "en" is a target locale in Blockly-for-Dwenguino/dashboards/lit-localize.json.

/** Language code → its name in that language. "my" holds Malay (its ISO code is "ms"; "my" stays for old links). */
export const LANGUAGE_NAMES = {
    en: "English",
    nl: "Nederlands",
    fr: "Français",
    de: "Deutsch",
    es: "Español",
    it: "Italiano",
    el: "Ελληνικά",
    pl: "Polski",
    ar: "العربية",
    my: "Bahasa Melayu",
} as const;

export type LanguageCode = keyof typeof LANGUAGE_NAMES;

export const DEFAULT_LANGUAGE: LanguageCode = "nl";

export function isLanguageCode(value: unknown): value is LanguageCode {
    return typeof value === "string" && Object.prototype.hasOwnProperty.call(LANGUAGE_NAMES, value);
}

/** The language a ?lang= value asks for; the default when it names none we have. */
export function languageOrDefault(value: unknown): LanguageCode {
    return isLanguageCode(value) ? value : DEFAULT_LANGUAGE;
}
