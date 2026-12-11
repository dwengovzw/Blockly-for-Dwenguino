/**
 * window.DwengoUI as the IDE page has it (dashboards/js/src/components/ide/index.ts), with the real
 * texts in English: without a locale set, @lit/localize's msg() gives the English source.
 */
import { t, applyBlocklyMessages } from "../../../../Blockly-for-Dwenguino/dashboards/js/src/localization/ide_text.ts";

export { applyBlocklyMessages };

export const DwengoUI = {
    t,
    getLanguage: () => "en",
    languages: { en: "English" },
    localeReady: Promise.resolve(),
    showDialog: () => {},
};
