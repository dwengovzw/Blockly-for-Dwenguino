/**
 * Monaco's own texts in Dutch (A9.7): Monaco has no Dutch translation, so these are ours, for what students
 * see in the code view: the context menu, find and replace, go to line, the suggestion list, the hover of a
 * compile error, folding and the Tab key messages. Keys are Monaco's English texts exactly ({0} is filled in
 * by Monaco); every Monaco text not listed here stays English.
 *
 * After changing this file or upgrading monaco-editor, run `npm run monaco-messages`: it writes
 * ./monaco_messages_nl.ts, the table Monaco reads (by the numbers of the texts in the installed version).
 */
export const MONACO_TEXTS_NL: Record<string, string> = {
    // Context menu
    "Cut": "Knippen",
    "Copy": "Kopiëren",
    "Paste": "Plakken",
    "Change All Occurrences": "Alle voorkomens wijzigen",

    // Find and replace
    "Find": "Zoeken",
    "Replace": "Vervangen",
    "Find / Replace": "Zoeken / vervangen",
    "Match Case": "Hoofdlettergevoelig",
    "Match Whole Word": "Alleen hele woorden",
    "Use Regular Expression": "Reguliere expressie gebruiken",
    "Preserve Case": "Hoofdletters behouden",
    "Previous Match": "Vorige overeenkomst",
    "Next Match": "Volgende overeenkomst",
    "Find in Selection": "Zoeken in selectie",
    "Close": "Sluiten",
    "Replace All": "Alles vervangen",
    "Toggle Replace": "Vervangen tonen of verbergen",
    "{0} of {1}": "{0} van {1}",
    "No results": "Geen resultaten",
    "{0} found": "{0} gevonden",
    "{0} found for '{1}'": "{0} gevonden voor '{1}'",
    "{0} found for '{1}', at {2}": "{0} gevonden voor '{1}', op {2}",
    "Only the first {0} results are highlighted, but all find operations work on the entire text.":
        "Alleen de eerste {0} resultaten zijn gemarkeerd, maar zoeken en vervangen werken op de hele tekst.",
    "Press {0} for accessibility help": "Druk op {0} voor hulp bij toegankelijkheid",

    // Go to line (Ctrl+G)
    "Go to line. Type a line number, optionally followed by colon and column number.":
        "Ga naar regel. Typ een regelnummer, eventueel gevolgd door een dubbelpunt en een kolomnummer.",
    "Type a line number to go to (from 1 to {0}).": "Typ het nummer van de regel waarnaar je wilt gaan (van 1 tot {0}).",
    "Press 'Enter' to go to line {0} or enter colon : to add a column number.":
        "Druk op Enter om naar regel {0} te gaan, of typ een dubbelpunt : om een kolomnummer toe te voegen.",
    "Press 'Enter' to go to line {0} or enter a column number (from 1 to {1}).":
        "Druk op Enter om naar regel {0} te gaan, of typ een kolomnummer (van 1 tot {1}).",
    "Press 'Enter' to go to line {0} at column {1}.": "Druk op Enter om naar regel {0}, kolom {1} te gaan.",
    "Go to line {0}, column {1}. Press Enter to navigate.": "Ga naar regel {0}, kolom {1}. Druk op Enter om erheen te gaan.",
    "OK": "OK",
    "{0} Results": "{0} resultaten",
    "{0} Selected": "{0} geselecteerd",
    "Type to narrow down results.": "Typ om de resultaten te beperken.",
    "Toggle all checkboxes": "Alle selectievakjes aan- of uitzetten",

    // The suggestion list
    "Loading...": "Laden...",
    "No suggestions.": "Geen suggesties.",
    "Suggest": "Suggesties",
    "Read More": "Meer lezen",
    "{0}, docs: {1}": "{0}, uitleg: {1}",

    // The hover of a compile error (A9.6) and the problem view (Alt+F8)
    "View Problem": "Probleem bekijken",
    "No quick fixes available": "Geen snelle oplossingen beschikbaar",
    "Checking for quick fixes...": "Zoeken naar snelle oplossingen...",
    "Quick Fix...": "Snelle oplossing...",
    "Error": "Fout",
    "Warning": "Waarschuwing",
    "{0} of {1} problems": "{0} van {1} problemen",
    "{0} of {1} problem": "{0} van {1} probleem",

    // Folding
    "Click to expand the range.": "Klik om dit deel uit te vouwen.",
    "Click to collapse the range.": "Klik om dit deel samen te vouwen.",

    // Ctrl+M (the code view's shortcuts list it)
    "Pressing Tab will now move focus to the next focusable element": "Tab gaat nu naar het volgende onderdeel van de pagina",
    "Pressing Tab will now insert the tab character": "Tab voegt nu een tab in",
    "Toggle Tab Key Moves Focus": "Tab-toets: naar het volgende onderdeel of een tab invoegen",
};
