/*
 * Dwengo's own Blockly messages: texts for the blocks Dwengo added (typed variables, arrays,
 * random seed), a few changed texts, and the block colours. Blockly's own texts come from its
 * language file (blockly/msg/<lang>.js from npm), which the page loads first.
 */
(function () {
  var COLOURS = {
    LOGIC_HUE: "0",
    MATH_HUE: "45",
    TEXTS_HUE: "225",
    VARIABLES_HUE: "90",
    DWENGUINO_HUE: "315",
    COMMENTS_HUE: "195",
    DRAWINGROBOT_HUE: "230",
  };
  var MESSAGES = {
    en: {
      MATH_RANDOM_SEED: "set random seed to %1",
      MATH_RANDOM_SEED_TOOLTIP: "Set the seed for the random number generator. Using the same seed will produce the same sequence of random numbers.",
      VARIABLES_SET_INT: "set %1 to number %2",
      VARIABLES_SET_STRING: "set %1 to text %2",
      ARRAY_CREATE: "create array %1 of type %2 with size %3",
      ARRAY_CREATE_TOOLTIP: "Create a new array with the given name, type, and number of elements",
      ARRAY_GET_INDEX: "in array %1 get index %2",
      ARRAY_GET_INDEX_TOOLTIP: "Get the value from the array at the given index",
      ARRAY_SET_INDEX: "in array %1 set index %2 to %3",
      ARRAY_SET_INDEX_TOOLTIP: "Set the value of the array at the given index",
      ARRAY_LENGTH: "length of array %1",
      ARRAY_LENGTH_TOOLTIP: "Returns the number of elements in the array",
    },
    nl: {
      CONTROLS_FOR_TITLE: "tellen met %1 van %2 tot %3 in stappen van %4",
      MATH_RANDOM_SEED: "stel willekeurige seed in op %1",
      MATH_RANDOM_SEED_TOOLTIP: "Stel de seed in voor de willekeurige getallengenerator. Dezelfde seed levert dezelfde reeks willekeurige getallen op.",
      PROCEDURES_MUTATORARG_TITLE: "argument:",
      VARIABLES_SET_INT: "stel %1 in op getal %2",
      VARIABLES_SET_STRING: "stel %1 in op tekst %2",
      ARRAY_CREATE: "maak array %1 van type %2 met grootte %3",
      ARRAY_CREATE_TOOLTIP: "Maak een nieuwe array aan met de opgegeven naam, type en aantal elementen",
      ARRAY_GET_INDEX: "in array %1 haal index %2",
      ARRAY_GET_INDEX_TOOLTIP: "Haal de waarde op uit de array op de opgegeven index",
      ARRAY_SET_INDEX: "in array %1 zet index %2 op %3",
      ARRAY_SET_INDEX_TOOLTIP: "Stel de waarde in van de array op de opgegeven index",
      ARRAY_LENGTH: "lengte van array %1",
      ARRAY_LENGTH_TOOLTIP: "Geeft het aantal elementen in de array terug",
      CONTROLS_IF_MSG_THEN: "dan",
    },
    es: {
      VARIABLES_SET_INT: "establecer el número %1 a %2",
      VARIABLES_SET_STRING: "establecer texto %1 en %2",
    },
    fr: {
      VARIABLES_SET_INT: "fixer %1 à %2",
      VARIABLES_SET_STRING: "fixer %1 à %2",
    },
    it: {
      VARIABLES_SET_INT: "imposta %1 a %2",
      VARIABLES_SET_STRING: "imposta %1 a %2",
    },
    de: {
      VARIABLES_SET_INT: "setze %1 auf nummer %2",
      VARIABLES_SET_STRING: "setze %1 auf text %2",
    },
    el: {
      DUPLICATE_BLOCK: "Αντίγραφο",
      VARIABLES_SET_INT: "όρισε %1 μέχρι το %2",
      VARIABLES_SET_STRING: "όρισε %1 μέχρι το %2",
    },
  };

  /** Applies the colours, the English texts, then the texts of the given language. */
  function apply(lang) {
    Object.assign(Blockly.Msg, COLOURS, MESSAGES.en, MESSAGES[lang] || {});
  }

  window.DwengoBlocklyMessages = { apply: apply };
  if (window.DwenguinoBlocklyLanguageSettings) {
    apply(DwenguinoBlocklyLanguageSettings.getLang());
  }
})();
