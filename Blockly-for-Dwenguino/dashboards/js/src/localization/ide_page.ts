/**
 * The language of an IDE page (index.ejs, readonly.ejs): sets the locale from ?lang= and gives the
 * legacy IDE code its texts through window.DwengoUI.
 *
 * The block scripts translate their texts when they load, right after this bundle. The page loads
 * the locale's chunk (locale-<lang>.chunk.js) before this bundle, so setLocale() finds it loaded and
 * finishes in microtasks, which run before the next <script>: the locale and Blockly.Msg are ready
 * when the first block script runs.
 */
import { languageFromUrl, setLocaleFromUrl } from "./localization";
import { t, applyBlocklyMessages } from "./ide_text";
import { LANGUAGE_NAMES, LanguageCode } from "../../../../../shared/constants/languages";

export interface DwengoLanguage {
    /** The IDE text with this id (the old translation key, parts joined with "."). */
    t: typeof t;
    /** The page's language code. */
    getLanguage: () => LanguageCode;
    /** Language code → its name in that language, for the language menu. */
    languages: typeof LANGUAGE_NAMES;
    /** Settles when the locale is active and Blockly.Msg has Dwengo's texts. */
    localeReady: Promise<void>;
}

declare global {
    interface Window {
        Blockly?: { Msg: Record<string, string> };
    }
}

let language: DwengoLanguage | undefined;

export function ideLanguage(): DwengoLanguage {
    if (!language) {
        const localeReady = setLocaleFromUrl().then(() => {
            if (window.Blockly) applyBlocklyMessages(window.Blockly.Msg);
        });
        // Not getLocale(): until the locale has loaded, that still says "en".
        const requested = languageFromUrl();
        language = { t, getLanguage: () => requested, languages: LANGUAGE_NAMES, localeReady };
    }
    return language;
}
