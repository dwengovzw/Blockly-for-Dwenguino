/* dutch translation file */

var MSG = {
  uf2HelpTitle: "Zet het programma op je bord",
  uf2StepConnect: "Verbind de %1 met een USB-kabel met je computer.",
  uf2StepBootDwenguinoV3: "Druk op RESET en druk binnen een halve seconde op S.",
  uf2StepBootHalberd: "Druk twee keer snel na elkaar op de resetknop.",
  uf2StepDrive: "Er verschijnt een USB-schijf met de naam %1.",
  uf2StepCopy: "Kopieer %1 naar die schijf. Het bord herstart en voert je programma uit.",
  uf2HelpDontShowAgain: "Niet meer tonen",
  pinNotOnBoardWarning: "Het %2-bord heeft geen pin %1. Kies een andere pin of een ander bord.",
  pinNoPwmWarning: "Pin %1 van het %2-bord heeft geen PWM en kan dus geen waarden tussen 0 en 255 uitsturen. Kies een andere pin.",
  pinNoAnalogWarning: "Pin %1 van het %2-bord kan geen analoge waarden lezen. Kies een A-pin.",
  pinNoServoWarning: "Pin %1 van het %2-bord kan geen servo aansturen. Kies een andere pin.",
  pinNoToneWarning: "Pin %1 van het %2-bord kan geen toon spelen. Kies een andere pin.",
  ArduinoWarningTitle: "Opgelet!",
  ArduinoWarning: "De Arduino editeermodus heeft een beperkte functionaliteit. Je kan enkel een kleine subset van programmeerblokken gebruiken. Ook de simulator gebruiken en je code uploaden naar de hardware kan niet in deze modus. Deze modus heeft enkel als doel om het mogelijk te maken eenvoudige grafische programma's te schrijven voor de Arduino.",
  arduinoCodeCopied: "Arduino-code werd gekopieerd naar het klembord",
  title: "DwenguinoBlockly",
  blocks: "Blokken",
  linkTooltip: "Opslaan en koppelen naar blokken.",
  runTooltip: "Voer het programma uit dat met de blokken in de werkruimte is gemaakt.",
  loadBlocksFileTooltip: "Laad een block bestand in dat je eerder hebt opgeslagen.",
  saveBlocksFileTooltip: "Sla de blokken op naar een lokaal bestand.",
  saveProjectToProfileTooltip: "Sla je project op in je account.",
  saveProjectToProfileFailed: "Het opslaan van het project is mislukt. Ben je ingelogd?",
  saveProjectToProfileFailedTitle: "Opslaan mislukt",
  confirmProjectSaved: "Je project is opgeslagen.",
  confirmProjectSavedTitle: "Opgeslagen",
  saveProjectNoLongerExists: "Het opslaan van het project is mislukt. Het project bestaat niet meer in je account. Wil je het project opnieuw opslaan in je account?",
  toggleSimulator: "Open of sluit het simulatorvenster.",
  compileAndDownload: "Compileer en download je code om het over te zetten naar de Dwenguino",
  compileEmptyProgram: "Download een leeg programma.",
  compileButton: "Compileer",
  moreActions: "Meer acties",
  boardSelection: "Bord",
  languageSelection: "Taal",
  resizePanes: "Sleep om de editor en de simulator groter of kleiner te maken",
  editorMode: "Wissel tussen blokken en code",
  simulatorTab: "Simulator",
  openTutorials: "Open de tutorials",
  badCode: "Programmafout:\n%1",
  timeout: "Het maximale aantal iteraties is overschreden.",
  trashTooltip: "Alle blokken verwijderen",
  catLogic: "Logica",
  catLoops: "Lussen",
  catMath: "Formules",
  catText: "Tekst",
  catLists: "Lijsten",
  catArrays: "Arrays",
  arrayCreate: "maak array %1 van type %2 met grootte %3",
  arrayGetIndex: "in array %1 haal index %2",
  arraySetIndex: "in array %1 zet index %2 op %3",
  arrayLength: "lengte van array %1",
  arrayCreateTooltip: "Maak een nieuwe array aan met de opgegeven naam, type en aantal elementen",
  arrayGetIndexTooltip: "Haal de waarde op uit de array op de opgegeven index",
  arraySetIndexTooltip: "Stel de waarde in van de array op de opgegeven index",
  arrayLengthTooltip: "Geeft het aantal elementen in de array terug",
  catColour: "Kleur",
  catVariables: "Variabelen",
  catFunctions: "Functies",
  catArduino: "Arduino",
  catDwenguino: "Dwenguino",
  catSocialRobot: "Sociale robot",
  catInput: "Invoer",
  catOutput: "Uitvoer",
  catConveyor: "Transportband",
  catComments: "Commentaar",
  catBoardIO: "IO",
  copy: "Kopiëren",
  createVar: "Maak nieuwe variabele",
  examples: "Voorbeelden",
  listVariable: "lijst",
  textVariable: "tekst",
  httpRequestError: "Er is een probleem opgetreden tijdens het verwerken van het verzoek.",
  linkAlert: "Deel uw blokken via deze koppeling:\n\n%1",
  hashError: "\"%1\" komt helaas niet overeen met een opgeslagen bestand.",
  xmlError: "Uw opgeslagen bestand kan niet geladen worden. Is het misschien gemaakt met een andere versie van Blockly?",
  badXml: "Fout tijdens het verwerken van de XML:\n%1\n\nSelecteer \"OK\" om uw wijzigingen te negeren of \"Annuleren\" om de XML verder te bewerken.",
  pressed: "INGEDRUKT",
  setup: "zet klaar",
  loop: "herhaal",
  dwenguino_main_program_structure: "Het eerste stukje code wordt maar een keer uitgevoerd bij het starten van het programma. De code in de 'herhaal' wordt steeds opnieuw herhaald tot het programma stopt (bv. wanneer je de stekker uit het bordje trekt).",
  catDwenguino: "Dwenguino",
  delay_help: "Wacht een opgegeven aantal miliseconden. (1 seconde = 1000 miliseconden)",
  delay: "wacht",
  clearLCD: "maak lcd-scherm leeg",
  dwenguinoLCD: "lcd-scherm %1 %2 %3 schrijf tekst: %4 op rij %5 vanaf kolom %6",
  pin: "pin",
  digitalPin: "Digitale pin",
  toneOnPin: "speel toon af op ",
  frequency: "met frequentie",
  noToneOnPin: "stop toon op",
  toneOnPinTooltip: "Speel een toon met een specifieke frequentie af op een pin",
  noToneOnPinTooltip: "stop toon op bepaalde pin",
  trig: "trig pin nummer",
  echo: "echo pin nummer",
  sonarTooltip: "Deze blok leest de afstand in van een sonar sensor",
  miliseconds: "ms",
  digitalRead: "lees digitale waarde van",
  digitalWriteToPin: "schrijf op",
  digitalWriteValue: "de digitale waarde",
  digitalWriteTooltip: "schrijf hoog of laag naar een pin van de Dwenguino",
  digitalReadTooltip: "lees een digitale waarde (1/hoog of 0/laag) vanaf een bepaalde pin",
  high: "HOOG",
  low: "LAAG",
  highLowTooltip: "Komt overeen met een hoge (1) of lage (0) waarde op een pin.",
  tutsIntroduction: "Introductie",
  tutsTheremin: "Theremin",
  tutsRobot: "Robot",
  tutsBasicTest: "Basis test",
  tutsHelloDwenguino: "Hallo Dwenguino!",
  tutsBlinkLED: "Knipperlicht",
  tutsHelloRobot: "Rijdende Robot",
  tutsLedOnButtonPress: "LED bij knop ingedrukt",
  tutsBitPatternOnLeds: "Bit patroon op leds",
  tutsAllButtons: "Alle knoppen",
  tutsDriveForward: "Vooruit rijden",
  tutsRideInSquare: "In vierkant rijden",
  tutsRideToWall: "Naar muur rijden",
  tutsAvoidWall: "Muur ontwijken",
  tutsNameOnLcdBasic: "Je naam op het LCD-scherm",
  tutsNameOnLcdWeGoSTEM: "Naam op LCD-scherm",
  tutsIntroduceYourselfWeGoSTEM: "Jezelf voorstellen",
  tutsShowNameAndDisappearWeGoSTEM: "Naam doen verdwijnen",
  tutsLampOnOffWeGoSTEM: "Knipperlicht",
  tutsPoem1: "Gedicht 1",
  tutsPoem2: "Gedicht 2",
  simulator: "Simulator",
  setLedState: "zet %1 %2",
  setLedStateTooltip: "Zet een LEdwenguinoDCMotorBlock op het arduino bord aan of uit",
  ledPinsTooltip: "Kies een LED die je aan of af wil zetten",
  dwenguinoOn: "AAN",
  dwenguinoOff: 'UIT',
  dwenguinoOnOffTooltip: "Selecteer AAN of UIT",
  dwenguinoLedBlock: "led",
  dwenguinoSonarBlock: "sonar %1 %2 %3 trig pin nummer %4 echo pin nummer %5",
  dwenguinoServoBlock: "servomotor %1 %2 %3 pin %4 hoek %5",
  dwenguinoContinuousServoBlock: "360° servomotor %1 %2 %3 pin %4 snelheid %5",
  dwenguinoServoDropdownBlock: "Servomotor %1",
  dwenguinoServoBlockTooltip: "Stel servo 1 of 2 in op een door jou gekozen hoek tussen 0 en 180 graden",
  dwenguinoContinuousServoBlockTooltip: "Stel een servo in op een door jou gekozen snelheid tussen -255 en 255",
  dwenguinoServoDropdownTooltip: "Select one of the two internal servo motors",
  dwenguinoDCMotorBlock: "dc-motor %1 %2 %3 nummer %4 snelheid %5",
  dwenguinoDCMotorBlockTooltip: "Stel de snelheid in van een van de twee motoren aangesloten op de Dwenguino. De snelheid is een waarde tussen -255 (volledige snelheid achteruit) en 255 (volledige snelheid vooruit)",
  dwenguinoAnalogWrite: "schrijf naar %1 de analoge waarde %2",
  dwenguinoAnalogWriteTooltip: "Schrijf een analoge waarde tussen 0 en 255 naar de opgegeven pin",
  dwenguinoAnalogRead: "lees analoge waarde van %1",
  dwenguinoAnalogWriteTooltip: "Lees een analoge waarde tussen 0 en 255 van de opgegeven pin",
  digitalReadSwitch: "lees waarde knop %1",
  waitForSwitch: "wacht tot knop %1 wordt ingedrukt",
  digitalReadSwitchTooltip: "lees de waarde van een van de dwenguino knoppen",
  north: "NOORD",
  east: "OOST",
  south: "ZUID",
  west: "WEST",
  center: "MIDDEN",
  ledsReg: "leds",
  dwenguinoLedsRegTooltip: "Met deze blok kan je leds 0 tot 7 met één binair getal aan of af zetten. Bijvoorbeeld: 0b00001111 zal leds 0 tot 3 aanzetten en de rest uit.",
  pressed: "INGEDRUKT",
  notPressed: "NIET INGEDRUKT",
  pressedTooltip: "Stelt de waarde van de knop voor. Vergelijk deze waarde met de waarde die je leest van een bepaalde knop.",
  sureYouWantToChangeTutorial: "Ben je zeker dat je dit boek wil starten?\n De blokken op het huidige werkblad zullen vervangen worden!",
  create: "Maak",
  with_type: "met type",
  create_global: "Maak globaal",
  socialRobotRgbLedBlock: "rgb-led",
  socialRobotPinRed: "pin rood",
  socialRobotPinGreen: "pin groen",
  socialRobotPinBlue: "pin blauw",
  socialRobotRgbLedOffBlock: "zet de rgb-led uit met",
  socialRobotRgbColorBlock: "rgb-kleur %1",
  socialRobotRgbColor: "rood %1 groen %2 blauw %3",
  socialRobotLedmatrixImageBlock: "Toon patroon op de ledmatrix",
  socialRobotLedmatrixImageBlockTooltip: "Toon het gekozen patroon op het gekozen ledmatrix-segment.",
  socialRobotLedmatrixEyePatternBlock: "Toon oogpatroon",
  socialRobotLedmatrixEyePatternBlockTooltip: 'Toon het gekozen oogpatroon op het gekozen ledmatrix-segment.',
  socialRobotLedmatrixEyePatternSegmentBlock: "op ledmatrix",
  socialRobotLedmatrixClearSegmentBlock: "Maak de ledmatrix leeg",
  socialRobotLedmatrixClearSegmentBlockTooltip: "Maak het gekozen ledmatrix-segment leeg.",
  socialRobotLedmatrixClearDisplayBlock: "Maak de ledmatrix leeg",
  socialRobotLedmatrixClearDisplayBlockTooltip: "Maak de volledige ledmatrix leeg.",
  next: "Volgende",
  previous: "Vorige",
  inputPirBlock: "bewegingssensor %1 %2 %3 trig pin nummer %4",
  inputPirBlockTooltip: "",
  inputSonarSensorSelectBlock: "sonar %1 %2 %3 op %4",
  inputSonarDropdownBlock: "sonarsensor",
  inputSoundSensorSelectBlock: "geluid %1 %2 %3 op %4",
  inputSoundDropdownBlock: "geluidssensor",
  inputSoundSensorBlock: "geluidssensor %1 %2 %3 pin %4",
  inputSoundSensorBlockTooltip: "",
  inputTouchSensorBlock: "aanraaksensor %1 %2 %3 pin %4",
  inputTouchSensorBlockTooltip: "",
  inputButtonBlock: "Button %1 %2 %3 pin %4",
  inputButtonBlockTooltip: "",
  inputLightSensorBlock: "Lichtsensor %1 %2 %3 op pin %4",
  inputLightSensorBlockTooltip: "Lichtsensor", 
  outputRgbLedSelectBlock: "rgb-led %1 %2 %3 %4 op %5",
  outputRgbLedSelectOffBlock: "zet de rgb-led uit %1 %2 %3 %4",
  outputRgbLedDropdownBlock: "rgb-led",
  outputRgbLedSelectBlockTooltip: "",
  outputRgbLedSelectOffBlockTooltip: "",
  socialrobotSetPinState: "zet %1 %2",
  socialrobotServoBlock: "servomotor %1 %2 %3 pin %4 hoek %5",
  socialrobotWaveArmesBlock: "zwaai armen %1 %2 servo pin rechterarm %3 %4 servo pin linkerarm %5 %6",
  socialRobotArmsUpBlock: "doe armen naar boven %1 %2 %3 servo rechterarm %4 %5 servo pin linkerarm %6 %7",
  socialRobotArmsDownBlock: "doe armen naar beneden %1 %2 %3 servo pin rechterarm %4 %5 servo pin linkerarm %6 %7",
  socialRobotEyesLeftBlock: "draai ogen naar links %1 %2 %3 servo pin linkeroog %4 %5 servo pin rechteroog %6 %7",
  socialRobotEyesRightBlock: "draai ogen naar rechts %1 %2 %3 servo pin linkeroog %4 %5 servo pin rechteroog %6 %7",
  inputReadPinBlock: "lees de waarde pin %1 %2",
  socialRobotServoRightHand: "servo pin rechterhand",
  socialRobotServoLeftHand: "servo pin linkerhand",
  sonarSliderLabel: "Afstand sonar",
  pirButtonLabel: "Bewegingssensorknop",
  soundButtonLabel: "Geluidssensorknop",
  touchButtonLabel: "Aanraaksensorknop",
  lightSensorButtonLabel: "Lichtsensor",
  lightSensorOptionsLabel: "Lichtsensor opties",
  servoCostume: "Uiterlijk",
  options: "Opties",
  servoOptions: "Opties van de servomotor",
  sonarOptions: "Opties van de sonarsensor",
  lcdOptions: "Opties van het lcd-scherm",
  pirOptions: "Opties van de bewegingssensor",
  soundOptions: "Opties van de geluidssensor",
  touchOptions: "Opties van de aanraaksensor",
  buttonOptions: "Opties van de knop",
  lightOptions: "Opties van de lichtsensor",
  rgbLedOptions: "Opties van de rgb-led",
  ledmatrixOptions: 'Opties van de ledmatrix',
  ledOptions: "Opties van de led",
  buzzerOptions: "Opties van de zoemer",
  pinOptions: "Pin",
  colorOptions: "Kleur",
  downloadError: "<h3>Sorry, het is niet gelukt om je code te downloaden</h3>",
  saveToProfile: "Opslaan in account",
  runError: "<h3>Sorry, het is niet gelukt om de code te uploaden naar het bord</h3>",
  uploadError: "Volg deze stappen om het Dwenguino-bord te herstarten: \n    1. Maak de USB-kabel los \n    2. Verbind de computer en het Dwenguino-bord met de USB-kabel \n    3. Druk tegelijkertijd de RESET-knop en de ZUID-knop in van het Dwenguino-bord \n    4. Los dan eerst de RESET-knop \n    5. Los daarna de ZUID-knop \n    6. Upload het programma opnieuw via de <span id='db_menu_item_run' class='fas fa-play-circle' alt='Upload code to Dwenguino board'></span>-knop in het hoofdmenu ",
  cleanError: "De code van het vorige programma kon niet worden verwijderd.\nControleer of er een ander programma een .cpp bestand gebruikt en sluit dit programma.",
  compileError: "Het is niet gelukt om de code te compileren.\nControleer of er een fout zit in je programma, is er ergens een blok tekort?",
  compileErrors: {
    title: "Er zit een fout in je programma",
    line: "Regel %1",
    fixFirst: "Begin bij de eerste fout: de andere zijn vaak een gevolg ervan.",
    showOutput: "Toon de uitvoer van de compiler",
    missingSemicolon: "Er ontbreekt een puntkomma (;). Kijk naar het einde van de regel hiervoor.",
    notDeclared: "De computer kent '%1' niet. Controleer de schrijfwijze (hoofdletters tellen mee) en of je het declareert voor je het hier gebruikt.",
    notAType: "'%1' is hier geen bekend type. Controleer de schrijfwijze, en of deze code in een functie staat, zoals setup() of loop().",
    missingCloseBrace: "Er ontbreekt een sluitende accolade }. Elke { heeft een } nodig.",
    extraCloseBrace: "Er staat een } te veel, of er ontbreekt een { ervoor.",
    functionInFunction: "Er begint een functie binnen een andere functie. Waarschijnlijk ontbreekt een } aan het einde van de functie erboven.",
    missingParenthesis: "Er ontbreekt een sluitend haakje ). Elk ( heeft een ) nodig.",
    unclosedText: "Tekst die begint met %1 moet ook eindigen met %1, op dezelfde regel.",
    strayCharacter: "Deze regel bevat een teken dat niet in code mag, vaak een krul-aanhalingsteken of een ander speciaal teken uit gekopieerde tekst. Typ het zelf opnieuw.",
    declaredTwice: "'%1' wordt twee keer gedeclareerd. Geef de tweede een andere naam, of laat het type weg om de eerste te gebruiken.",
    wrongType: "Een waarde van het type '%1' kan niet gebruikt worden waar een '%2' nodig is.",
    tooManyArguments: "De functie '%1' krijgt meer waarden dan ze verwacht.",
    tooFewArguments: "De functie '%1' krijgt minder waarden dan ze verwacht.",
    returnWithoutValue: "Deze functie moet een waarde teruggeven: schrijf een waarde na return.",
    returnValueFromVoid: "Een void-functie kan geen waarde teruggeven. Verwijder de waarde na return, of vervang void door het juiste type.",
    elseWithoutIf: "Deze else heeft geen if er vlak voor. Controleer de accolades { } rond de if.",
    notAssignable: "Alleen een variabele kan een waarde bewaren: links van = moet een variabele staan.",
    breakOutsideLoop: "break en continue kun je alleen in een lus gebruiken.",
    missingValue: "Er ontbreekt een waarde voor '%1'.",
    missingFile: "De bibliotheek '%1' bestaat niet. Controleer de naam na #include.",
    undefinedFunction: "De functie '%1' wordt gebruikt, maar staat nergens. Controleer de schrijfwijze, of voeg de functie toe. Elk programma heeft setup() en loop() nodig.",
  },
  nameFileToSave: "Geef je programma een naam.",
  nameProjectToSave: "Geef je project een naam.",
  dwenguinoStepperMotorBlock: "stepper-motor %1 %2 %3 nummer %4 aantal stappen %5",
  dwenguinoStepperMotorBlockTooltip: "TODO",
  drawingrobotMove: "verplaats de stift onder een van hoek %1 graden met %2 stappen",
  drawingrobotMoveXY: "verplaats de stift %1 naar rechts en %2 naar links",
  drawingrobotLine: "teken een lijn naar x: %1 y: %2",
  drawingrobotCircle: "teken een cirkel met straal: %1",
  drawingrobotRectangle: "teken een rechthoek met breedte: %1 en hoogte: %2",
  drawingrobotLiftStylus: "stift opheffen",
  drawingrobotLowerStylus: "stift neerzetten",
  drawingrobotChangeColor: "kleur %1",
  up: "omhoog",
  down: "omlaag",
  left: "links",
  right: "rechts",
  bounds: "Opgelet\nJe probeert buiten het papier te tekenen",
  drawingrobotgrid: "raster",
  colorpicker: "Kleur",
  drawingrobotSaveImage: "Tekening opslaan",
  drawingrobotDrawing: "Tekening",
  stepperMotorOne: "STAPPENMOTOR1",
  stepperMotorTwo: "STAPPENMOTOR2",
  stepperMotorTooltip: "Kies welke van de twee motoren van de tekenrobot dat je wil aansturen.",
  clear: "Wissen",
  save: "Opslaan",
  cancel: "Annuleren",
  delete: "Verwijder",
  restore: "Herstellen",
  open: "Open",
  confirm_close: "Ben je zeker dat je de pagina wil verlaten?\nJe code in de editor zal verloren gaan.",
  defaultTabTitle: "Nieuw tabblad",
  connect: "Verbinden",
  disConnect: "Verbreken",
  send: "Verzenden",
  serial_monitor: "Seriële monitor",
  serial_not_supported: "Je browser ondersteunt the WebSerial API niet. Gebruik een andere browser om deze functionaliteit te kunnen gebruiken (https://developer.mozilla.org/en-US/docs/Web/API/Serial#browser_compatibility).",
  serial_monitor_data_type_setting: "Data type:",
  serial_monitor_data_display_setting: "Weergave:",
  serial_monitor_baud_rate_setting: "Baud rate:",
  serial_monitor_send_field_placeholder: "Vul hier de data in die je wil sturen naar de µC",
  change_to_textual_programming_info: "Opgepast! Wanneer je naar tekstuele code overstapt dan kan je je programma niet meer simuleren in de browser. Je kan de code dan enkel nog uitvoeren op het Dwenguino bord.",
  allChangesSavedInCloud: "Alle wijzigingen werden opgeslagen in je account.",
  unsavedChangesInCloud: "Er zijn wijzigingen die nog niet opgeslagen zijn in je account.",
  randomNumberBetween: "Willekeurig getal tussen %1 en %2",
  randomNumberBetweenTooltip: "Geeft een willekeurig getal tussen de twee opgegeven grenzen inclusief de ondergrens en exclusief de bovengrens.",
  rotation: "Rotatie",
  scale: "Schaal",
};

MSG.cookieConsent = {
  close: "Sluiten",
  cookieConsent: "We gebruiken cookies die de simulator nodig heeft. Met jouw toestemming gebruiken we ook Google Analytics om te zien hoe de site gebruikt wordt. ",
  cookieInfo: "Meer informatie",
  accept: "Google Analytics toestaan",
  refuse: "Alleen noodzakelijke cookies",
  whatAreCookiesTitle: "Cookies op deze site",
  whatAreCookiesDescription1: "Cookies zijn kleine tekstbestanden die een website op je computer bewaart, bijvoorbeeld om te onthouden dat je bent aangemeld of welke taal je koos.",
  whatAreCookiesDescription2: "We gebruiken cookies alleen waarvoor hieronder staat beschreven. We verkopen geen gegevens en gebruiken geen cookies voor reclame.",
  whichCookiesTitle: "Welke cookies gebruikt deze site?",
  whatAreNecessaryCookiesTitle: "Noodzakelijke cookies",
  whatAreNecessaryCookiesDescription: "Deze cookies zijn nodig om de site te laten werken. Daarvoor is geen toestemming nodig.",
  dwengoCookieTitle: "Aanmelden (Dwengo cookie)",
  dwengoCookieDescription: "Als je je aanmeldt, onthoudt een cookie dat je bent aangemeld, zodat je je programma's kunt bewaren. De cookie is gemaakt door Dwengo vzw, wordt alleen door deze site gebruikt en vervalt na 24 uur. Je taal en de instellingen van de simulator worden in je browser bewaard.",
  analyticsCookieTitle: "Gebruiksstatistieken (Google Analytics, alleen met jouw toestemming)",
  analyticsCookieDescription: "Als je het toestaat, bewaart Google Analytics cookies (_ga) om bezoeken te tellen en ons te tonen welke delen van de site gebruikt worden. Google verwerkt die gegevens. Zonder jouw toestemming wordt Google Analytics niet geladen. Je kunt je keuze hier altijd wijzigen.",
  analyticsGranted: "Je hebt Google Analytics toegestaan.",
  analyticsDenied: "Google Analytics staat uit.",
};

MSG.dropzone = {
  dictSelectFile: "Selecteer een bestand.",
  dictChooseFile: "Kies bestand",
  dictDefaultMessage: "Of zet ze hier neer",
  dictFallbackMessage: "Je browser ondersteunt geen drop down uploads",
  dictFileTooBig: "Je bestand is te groot ({{filesize}}MiB). Maximum bestandsgrootte: {{maxFilesize}}MiB.",
  dictFallbackText: "Please use the fallback form below to upload your files like in the olden days.",
  dictInvalidFileType: "Je kan geen bestanden van dit type uploaden.",
  dictResponseError: "De server reageerde met code {{statusCode}}.",
  dictCancelUpload: "Annuleer upload",
  dictCancelUploadConfirmation: "Ben je zeker dat je deze upload wil annuleren?",
  dictRemoveFile: "Verwijder bestand",
  dictMaxFilesExceeded: "Je kan niet meer bestanden uploaden.",
  dictUploadBlocks: "Upload blocks",
  dictFileNotSupported: "This file is not supported.",
};

MSG.ledmatrix = {
  restPosition: 'Ruststand',
  blink1: 'Knipper 1',
  blink2: 'Knipper 2',
  blink3: 'Knipper 3',
  blink4: 'Knipper 4',
  blink5: 'Knipper 5',
  right1: 'Rechts 1',
  right2: 'Rechts 2',
  left1: 'Links 1',
  left2: 'Links 2',
  up1: 'Boven 1',
  up2: 'Boven 2',
  up3: 'Boven 3',
  down1: 'Beneden 1',
  down2: 'Beneden 2',
  down3: 'Beneden 3',
  angryLeft1: 'Boos links 1',
  angryLeft2: 'Boos links 2',
  angryLeft3: 'Boos links 3',
  angryLeft4: 'Boos links 4',
  angryRight1: 'Boos rechts 1',
  angryRight2: 'Boos rechts 2',
  angryRight3: 'Boos rechts 3',
  angryRight4: 'Boos rechts 4',
  sadLeft1: 'Verdrietig links 1',
  sadLeft2: 'Verdrietig links 2',
  sadLeft3: 'Verdrietig links 3',
  sadRight1: 'Verdrietig rechts 1',
  sadRight2: 'Verdrietig rechts 2',
  sadRight3: 'Verdrietig rechts 3',
  evilLeft1: 'Kwaadaardig links 1',
  evilLeft2: 'Kwaadaardig links 2',
  evilRight1: 'Kwaadaardig rechts 1',
  evilRight2: 'Kwaadaardig rechts 2',
  scanHorizontal1: 'Scan horizontaal 1',
  scanHorizontal2: 'Scan horizontaal 2',
  scanHorizontal3: 'Scan horizontaal 3',
  scanHorizontal4: 'Scan horizontaal 4',
  scanVertical1: 'Scan verticaal 1',
  scanVertical2: 'Scan verticaal 2',
  scanVertical3: 'Scan verticaal 3',
  scanVertical4: 'Scan verticaal 4',
  scanVertical5: 'Scan verticaal 5',
  scanVertical6: 'Scan verticaal 6',
  rip1: 'RIP 1',
  rip2: 'RIP 2',
  peering1: 'Turen 1',
  peering2: 'Turen 2',
  peering3: 'Turen 3',
  peering4: 'Turen 4'
};

MSG.simulator = {
  start: "Start",
  stop: "Stop",
  pause: "Pauze",
  step: "1 Stap",
  speed: "Snelheid",
  speedVerySlow: "40 keer trager",
  speedSlow: "20 keer trager",
  speedMedium: "10 keer trager",
  speedFast: "5 keer trager",
  speedVeryFast: "2 keer trager",
  speedRealTime: "Real-time",
  components: "Selecteer onderdelen",
  servo: "Servo",
  servoDescription: "Een servomotor kan draaien over een bepaalde hoek tussen 0 en 180 graden. Bij gebruik van het servomotor-blok geef je de gewenste hoek mee in je programma. Er zijn in de toolbox ook blokken voorzien om bv. handjes te laten zwaaien; in deze blokken is de hoek reeds ingesteld.",
  motor: "Motor",
  DCMotorDescription: "Een gelijkstroommotor of dc-motor draait helemaal rond. Je kan zo’n motor gebruiken om de robot te laten rijden. De snelheid en de draaizin van de motor geef je mee in je programma als een getal van -255 t.e.m. 255.",
  scope: "Waarden",
  alertDebug: "Stop de simulatie voordat je terug kan programmeren",
  distance: "afstand",
  scenario: "Scenario",
  scenario_spyrograph: "Spirograaf",
  scenario_moving: "Bewegende robot",
  scenario_wall: "Bewegende robot met muur",
  scenario_socialrobot: "Sociale robot",
  scenario_conveyor: "Transportband",
  scenario_gripper: "Grijper",
  scenario_default: "Normale bord",
  code: "Code",
  pir: "Bewegingssensor",
  pirDescription: "Gebruik deze sensor om beweging te detecteren. In de simulator is een knop voorzien om beweging te simuleren door de knop in te drukken. Bij detectie geeft de sensor een 1 terug, anders een 0.",
  sonar: "Sonarsensor",
  sonarDescription: "Gebruik deze sensor om een persoon of object te detecteren en om te bepalen hoe ver van de sensor de persoon of het object zich bevindt. In de simulator is een schuifbalk voorzien om de afstand tussen het object en de sensor te simuleren. De sensor geeft de afstand terug in centimeter.",
  sound: "Geluidssensor",
  soundDescription: "Gebruik deze sensor om geluid te detecteren. In de simulator is een knop voorzien om geluid te simuleren. Bij geluid geeft de sensor 1 terug, bij stilte 0.",
  light: "Lichtsensor",
  continuousservo: "360° servo",
  continuousservoDescription: "Deze servo blijft draaien aan de snelheid die je kiest. -255 is maximale snelheid in de ene richting 255 is de maximale snelheid in de andere richting. Bij 0 staat de servo stil.",
  lightDescription: "Gebruik deze sensor om veel of weinig licht te detecteren. In de simulator is een schuifbalk voorzien om licht en donker te simuleren. Bij veel licht geeft de lichtsensor van de simulator een hoge waarde terug, bij weinig licht een lage.",
  led: "Led",
  ledDescription: "In de simulator beschik je over leds in vier kleuren. Een led wordt aangestuurd door een pin die je zelf aanduidt. Als de pin in toestand HOOG verkeert, dan brandt de led. Bij status LAAG is de led gedoofd.",
  rgbled: "Rgb-led",
  rgbledDescription: "",
  ledmatrix: "ledmatrix",
  ledmatrixDescription: "",
  ledmatrixsegment: "ledmatrix",
  ledmatrixsegmentDescription: "",
  touch: "Aanraaksensor",
  touchDescription: "Gebruik deze sensor om te detecteren of de robot wordt aangeraakt. In de simulator is een knopvvoorzien om aanraking te simuleren door de knop in te drukken. Bij aanraking geeft de sensor een 1 terug, anders een 0.",
  lcd: "Lcd-scherm",
  lcdDescription: "Het lcd-scherm bevat twee lijnen met elk 16 karakters. De gewenste tekst geef je mee in je programma.",
  button: "Knop",
  buttonDescription: "",
  touchsensor: "Tastsensor",
  touchDescription: "Gebruik deze sensor om te detecteren of de robot wordt aangeraakt. In de simulator is een knopvvoorzien om aanraking te simuleren door de knop in te drukken. Bij aanraking geeft de sensor een 1 terug, anders een 0.",
  decoration: "Decoratie",
  buzzer: "Zoemer",
  buzzerDescription: "Met de zoemer kan je geluid laten afspelen met een frequentie die je zelf kiest. De gewenste frequentie (in Hz) geef je mee in je programma. Met een wacht-blok bepaal je hoelang het geluid wordt afgespeeld.",
  button: "Knop",
  on: "op",
  pin: "pin",
  pins: "pinnen",
};

MSG.socialrobot = {
  plain: "Lege servo",
  eye: "Oog",
  mouth: "Mond",
  righthand: "Rechterhand",
  lefthand: "Linkerhand",
};

MSG.tutorialMenu = {
  header: "Tutorials",
  catDwenguino: "Leren programmeren<br>met DwenguinoBlockly",
  catDwenguinoComponents: "Handig overzicht met<br>alle Dwenguino-componenten",
  catDwenguinoConnector: "Pin mapping &<br>expansion connector", catRidingRobot: "Bewegende robot",
  catSocialRobot: "Sociale robot",
  catWeGoStem: "WeGoSTEM",
  chooseCategory: "Kies een categorie",
  chooseTutorial: "Kies een tutorial",
  previous: "Vorige",
  close: "Sluiten",
  checkAnswer: "Kijk na",
  correctAnswer: "Het antwoord was juist.",
  wrongAnswer: "Het antwoord was fout. Probeer opnieuw.",
  dwenguinoComponents: "Dwenguino-componenten",
  sensors: "Sensoren",
  actuators: "Actuatoren",
  movement: "Beweging",
  audio: "Audio",
  display: "Display"
};

MSG.tutorials = {
  introduction: {},
  theremin: {},
  robot: {},
  basic_test: {},
  hello_dwenguino: {},
  blink: {},
  hello_robot: {},
  socialrobot: {},
};


MSG.tutorials.general = {
  sureTitle: "Ben je zeker?",
  sureText: "Wanneer je op 'Volgende' klikt dan worden de blokken op het werkblad vervangen.",
};


MSG.tutorials.introduction = {
  stepTitles: [
    "Welkom bij DwenguinoBlockly",
    "Het Blockly codegebied",
    "De Blockly toolbox",
    "Taal instellen",
    "De moeilijkheidsgraad",
    "Dwengobooks",
    "Je code uploaden naar het Dwenguino-bord",
    "Openen",
    "Opslaan",
    "De simulator"
  ],
  stepContents: [
    "Hoi, ik ben Dwenguino! Ik zal je helpen om de interface te leren kennen!",
    "Dit is het Blockly codegebied. Hier komt het programma dat je gaat schrijven.",
    "Dit is de toolbox. Deze bevat alle blokken die je kan gebruiken om jouw programma te schrijven. Afhankelijk van het niveau dat je gekozen hebt zie je meer of minder blokken. Ga eens op verkenning en bekijk welke blokken er allemaal zijn.",
    "Hier kan je een andere taal selecteren.",
    "Deze schuifbalk kan je gebruiken om de moeilijkheidsgraad in te stellen. Op hogere niveaus heb je meer geavanceerde blokken. Om deze te gebruiken beheers je best eerst de blokken op lagere niveaus. Voorlopig zijn er maar twee niveaus die blokjes bevatten, in de toekomst komen er meer.",
    "Dwengobooks zijn interactieve tutorials die je stap voor stap uitleggen hoe je een programma moet schrijven.",
    "Als je denkt dat je programma af is kan je het uploaden naar het Dwenguino-bord door op deze knop te drukken. (Vergeet niet om eerst het bord aan te sluiten op de computer met de usb-kabel.) <br/><em>Opgelet! Dit werkt enkel in als je dit programma in de Arduino IDE uitvoert en dus niet online in de browser.</em>",
    "Deze knop geeft je de mogelijkheid om een bestand dat je eerder hebt opgeslagen te openen in de editor.",
    "Met deze knop kan je de blokken opslaan naar een lokaal bestand.",
    "Met deze knop kan je de simulator openen. Deze kan je gebruiken om je code eerst te testen voor je hem naar het bord uploadt."
  ],
};


MSG.tutorials.basic_test = {
  step1Title: "Test je basiskennis van Dwenguino",
  step1Content: "Wanneer je nog nooit een programma hebt geschreven voor de Dwenguino kan je deze test gebruiken om te kijken hoe ver je al staat",
  step2Title: "Sequentie",
  step2ContentA: "Bekijk de code die je ziet de blockly workspace. Wat is na het uitvoeren van de code de waarde die in a zit?",
  step2ContentB: "Wat is de waarde die in b zit?",
  stepEndTitle: "Goed zo!",
  stepEndContent: "Je hebt de quiz successvol afgelegd, op naar de volgende!"
};


MSG.tutorials.theremin = {
  step1Title: "Voorwoord",
  step1Content: "Vandaag de dag zijn elektronische apparaten niet meer weg te denken. Veel van deze apparaten worden aangestuurd door microcontrollers. In dit boekje verkennen we stap voor stap de prachtige wereld van de microcontrollers. Op het einde van dit boekje kan je zelf jouw eigen digitale piano programmeren. Hiermee heb je jouw eerste ingebed systeem ontwikkeld: een digitaal systeem dat in staat is te interageren met zijn omgeving.\
We doen dit met behulp van de Dwenguino, een eenvoudig, multi-functioneel microcontrollerplatform. De Dwenguino is voorzien van tal van handigheidjes zodat jouw eerste stappen vlot verlopen. Dankzij de compatibiliteit met Arduino IDE gebeurt dit met behulp van goed doordachte tools die zowel grafisch als tekstueel programmeren mogelijk maken.\
Experimenteren met microcontrollers kan zowel thuis als in de klas. Dit boekje is in de eerste plaats bedoeld voor leerkrachten die in het kader van hun lessen omgaan met informatica, elektronica of techniek. Maar jongeren kunnen dit boekje ook zelfstandig ontdekken. Dat maakt hun leer-ervaring nog intenser.\
Veel succes!",
  step2Title: "Overal microcontrollers",
  step2Content: "De voorbije decennia nam het aantal digitale apparaten in huis, tuin en werkomgeving exponentieel toe. Het begon met de introductie van eenvoudige zaken zoals wekkerradio's en elektrische tandenborstels maar ondertussen is zo goed als elk apparaat intelligent. Misschien heb je thuis wel een grasmaai- of stofzuigrobot, of zelfs een zelfrijdende auto, deze zijn de dag van vandaag zeker geen science fiction meer!\
Sterker nog, al deze apparaten worden steeds meer verbonden met het internet en vormen zo samen het Internet of Things (IoT). Studies schatten dat tegen 2020 meer dan 50 miljard apparaten verbonden zullen zijn met het internet. We spreken dan niet alleen over smartphones en tablets maar ook over bijvoorbeeld slimme rookmelders, intelligente koelkasten en robots.\
De basis van al deze apparaten zijn digitale rekensystemen die instaan voor de nodige intelligentie. Een voorbeeld hiervan is de microcontroller, deze omvat al het nodige om sensorgegevens te verwerken, berekeningen uit te voeren en acties te ondernemen.",
  step3Title: "Het bord",
};


MSG.tutorials.hello_dwenguino = {
  step1Title: "Hallo Dwenguino!",
  step1Content: "In deze tutorial schrijf je je eerste Dwenguino-programma. Dit programma schrijft de tekst 'Hallo Dwenguino' naar het lcd-scherm van het bord.",
  step2Title: "De simulator",
  step2Content: "Klik op de simulator-knop om deze te openen.",
  step3Title: "Blokjes slepen uit de toolbox",
  step3Content: "Neem nu onderstaande blok uit de toolbox en plaats deze onder de tekst <em><b>zet klaar bij start</b></em>. </br><img src='img/helloDwenguino/dwenguinoLCD.png' alt='Image of the dwenguino LCD block' style='max-width:100%'/>",
  step4Title: "Je code uitvoeren",
  step4Content: "Om je code uit te voeren in de simulator druk je op de <em><b>Start</b></em>-knop.</br>Wat zie je ?</br>Met de <em><b>Stop</b></em>-knop kan je de uitvoering in de simulator stoppen.</br>Merk op dat je de code niet kan aanpassen terwijl deze wordt uitgevoerd.",
  step5Title: "Het 'zet klaar, herhaal'-blok",
  step5Content: "De code die onder het tekstje <em><b>zet klaar bij start</b></em> staat zal één keer uitgevoerd worden bij het begin van het programma. De code onder het tekstje <em><b>herhaal</b></em> blijft wordt oneindig keer herhaald.</br>Is er een verschil wanneer je het <em><b>lcd</b></em>-blok in het gedeelte <em><b>zet klaar bij start</b></em> of het gedeelte <em><b>herhaal</b></em> zet?",
  step6Title: "Nu zelf!",
  step6Content: "Probeer het nu zelf! Verander de tekst die op het scherm komt eens in je eigen naam. </br> Probeer ook eens om de tekst op de tweede lijn van het scherm te laten verschijnen.",
};


MSG.tutorials.blink = {
  step1Title: "Knipperlicht",
  step1Content: "In deze tutorial schrijven we een programma dat LD13 afwisselend aan- en uitzet. We zorgen ervoor dat de led twee keer per seconde aan- en uitgaat.",
  step2Title: "De simulator",
  step2Content: "Klik op de simulator-knop om deze te openen.",
  step3Title: "Blokjes slepen uit de toolbox",
  step3Content: "Gebruik de volgende blokken om je programma te schrijven: </br><img src='img/blink/requiredBlocks.png' alt='Image of the blocks required for the blink exercise' style='max-width:100%'/></br><b>Tip:</b> de tijd in het <em><b>wacht</b></em>blokje staat in milliseconden.</br> 1 seconde = 1000 milliseconden.",
  step4Title: "Je code uitvoeren",
  step4Content: "Om je code uit te voeren in de simulator druk je op de <em><b>Start</b></em>-knop.</br>Wat zie je ?</br>Met de <em><b>Stop</b></em>-knop kan je de uitvoering in de simulator stoppen.</br>Merk op dat je de code niet kan aanpassen terwijl deze wordt uitgevoerd.",
  step5Title: "Werkt je code correct?",
  step5Content: "Als je code nog niet correct werkt, kan je de fout proberen achterhalen door blokje voor blokje door je code te stappen. Dit doe je door in de simulator op de knop <em><b>1 stap</b></em> te drukken.</br>Als je code nu al correct werkt, dikke duim!",
  step6Title: "Nu zelf!",
  step6Content: "Probeer het nu zelf!</br><ul><li>Verander de knippersnelheid zodat de led 1 keer per seconde aan- en uitgaat.</li><li>Kies eens een andere led om aan en uit te zetten.</li><li>Probeer eens meerdere leds aan en uit te zetten.</li></ul>",
};


MSG.tutorials.hello_robot = {
  step1Title: "Bewegende robot",
  step1Content: "In deze tutorial programmeer je een tweewielige rijdende robot. Je zal de opdracht krijgen om de robot verschillende patronen te laten rijden.",
  step2Title: "De simulator",
  step2Content: "Klik op de simulator-knop om deze te openen.",
  step3Title: "Scenario kiezen",
  step3Content: "Om onze rijdende robot te kunnen programmeren moet je in de simulator kiezen voor het scenario <em><b>Bewegende robot</b></em>.",
  step4Title: "Vooruit rijden",
  step4Content: "Als eerste opdracht moet je de robot gewoon rechtdoor laten rijden. Elk wiel van de robot is verbonden met een dc-motor. Om deze motoren te programmeren gebruik je het volgende blok:</br><img src='img/helloRobot/DCMotor.png' alt='Motor block' style='max-width:100%'/></br>Door het <em><b>nummer</b></em> te veranderen kan je motor 1 of 2 laten draaien.</br>De <em><b>snelheid</b></em> wordt bepaald door een getal tussen -255 en 255. (-255 = maximale snelheid achteruit, 0 = niet draaien, 255 = maximale snelheid vooruit.)",
  step5Title: "Een bocht",
  step5Content: "Denk na hoe je je robot een rechte hoek kan laten maken. </br><b>Tip:</b> laat de wielen in tegengestelde richting draaien om de robot een bocht te laten nemen.",
  step6Title: "Een vierkant",
  step6Content: "Nu je erin geslaagd bent om de robot een bocht van 90° te laten nemen, kan je eens proberen om hem in een vierkant te laten rijden.",
};


//TODO: translate
MSG.tutorials.nameOnLcd = {
  step1Title: "Name on lcd-screen",
  step1Content: "Open the simulator view and test the code. What do you see?",
  step2Title: "Name on lcd-screen",
  step2Content: "Change the program so your name appears on the first line of the lcd-screen.",
};


//TODO: translate
MSG.tutorials.blinkLED = {
  step1Title: "Blink LED",
  step1Content: "Open the simulator view and test the code. What do you see?",
  step2Title: "Blink LED",
  step2Content: "Change the program so the LED turns on for one second and then turns off the LED for one second. This sequence is repeated indefinitely.",
  step3Title: "Extra",
  step3Content: "Make another LED turn on and off.",
};


//TODO: translate
MSG.tutorials.ledOnButtonPress = {
  step1Title: "LED on button press",
  step1Content: "Open the simulator view and test the code. What do you see?",
  step2Title: "LED on button press",
  step2Content: "Change the program so the LED turns on when you press the north button.",
  step3Title: "Extra",
  step3Content: "Make sure the LED turns off when you release the north button.",
};


//TODO: translate
MSG.tutorials.bitPatternOnLeds = {
  step1Title: "Pattern on LEDs",
  step1Content: "Open the simulator view and test the code. What do you see?",
  step2Title: "Pattern on LEDs",
  step2Content: "The code you have is very long. Can you get the same result using less blocks? Try to get the same result by using less blocks!",
  step3Title: "Pattern on LEDs",
  step3Content: "When you succeeded in reducing the number of blocks, call one of the tutors to get feedback on your solution.",
};


//TODO: translate
MSG.tutorials.allButtons = {
  step1Title: "All buttons",
  step1Content: "Open the simulator view and test the code. What do you see?",
  step2Title: "All buttons",
  step2Content: "This code should turn on a led when one of the buttons is pressed. Look at the program. Do all buttons work? Try to correct the code for the buttons that do not work.",
  step3Title: "Extra",
  step3Content: "Change the code so the LED turns off when the button is released.",
};


//TODO: trnalsate
MSG.tutorials.driveForward = {

  stepTitles: [
    "Vooruit rijden",
    "Vooruit rijden",
    "Vooruit rijden",
  ],
  stepContents: [
    "Open de simulator",
    "Selecteer het scenario 'rijdende robot' en test de code in de simulator. Wat zie je?",
    "Gaat de auto vooruit?",
  ],
};


//TODO: translate
MSG.tutorials.rideInSquare = {
  stepTitles: [
    "In vierkant rijden",
    "In vierkant rijden",
    "In vierkant rijden",
    "Extra",
  ],
  stepContents: [
    "Open de simulator",
    "Selecteer het scenario 'rijdende robot' en test de code in de simulator. Wat zie je?",
    "Rijdt de auto in een vierkant? Probeer de fout te vinden en deze te verbeteren. Gebruik hiervoor de debugger.",
    "De code is heel lang. Kan je de code korter maken?",
  ],
};


//TODO: translate
MSG.tutorials.rideToWall = {
  stepTitles: [
    "Naar de muur rijden",
    "Naar de muur rijden",
    "Naar de muur rijden",
    "Naar de muur rijden",
  ],
  stepContents: [
    "Open de simulator",
    "Selecteer het scenario 'rijdende robot' en test de code in de simulator. Wat zie je?",
    "Verander het scenario type naar 'rijdende robt met muur'?",
    "Rijdt de robot tot aan de muur? Probeer de fout te vinden en deze te verbeteren. Gebruik hiervoor de debugger.",
  ],
};


//TODO: translate
MSG.tutorials.avoidWall = {
  stepTitles: [
    "Muur ontwijken",
    "Muur ontwijken",
    "Muur ontwijken",
    "Muur ontwijken",
  ],
  stepContents: [
    "Open de simulator.",
    "Selecteer de scenario tab.",
    "Verander het scenario type naar 'rijdende robt met muur'?",
    "Ontwijkt de robot tot aan de muur? Probeer de fout te vinden en deze te verbeteren. Gebruik hiervoor de debugger.",
  ],
};


MSG.tutorials.nameOnLcdBasic = {
  step1Title: "Naam op LCD-scherm",
  step1Content: "In deze tutorial plaats je je naam op het LCD-scherm. Je ziet een voorbeeld van hoe dat moet.</br> Bekijk de code en probeer te begrijpen wat het doet.",
  step2Title: "Testen op het bord",
  step2Content: "Test de code door het Dwenguino bord aan de computer te schakelen met de usb-kabel en op de play knop te drukken.",
  step3Title: "Je eigen naam",
  step3Content: "Momenteel zie je de naam 'Tom' op het scherm verschijnen. Pas de code aan zodat je jouw naam ziet.",
  step4Title: "Twee rijen",
  step4Content: "Het LCD-scherm heeft twee rijen. Verander de rij waarop je naam staat van 0 naar 1.",
  step5Title: "Test",
  step5Content: "Test je code.",
  step6Title: "Proficiat",
  step6Content: "Goed zo! Je weet nu hoe je tekst op het LCD-scherm kan plaatsen.",
};


MSG.tutorials.nameOnLcdWeGoSTEM = {
  stepTitles: [
    "Open Simulatorvenster",
    "Naam op LCD-scherm",
    "Testen in de simulator",
    "Stop simulatie",
    "Je eigen naam",
    "Twee rijen",
    "Test",
    "Proficiat",
  ],
  stepContents: [
    "Open het simulatorvenster door op de simulator knop te drukken.",
    "In deze oefening plaats je je naam op het LCD-scherm. Je ziet een voorbeeld van hoe dat moet.</br> Bekijk de codeblokken en probeer te begrijpen wat het doet.",
    "Test je code door in de simulator op <e>Start</e> te drukken.</br>Wat zie je?",
    "Stop je test door op <e>Stop</e> te drukken",
    "Momenteel zie je de naam 'Tom' op het scherm verschijnen. Pas de code aan zodat je jouw naam ziet.",
    "Het LCD-scherm heeft twee rijen. Verander de rij waarop je naam staat van 0 naar 1.",
    "Test je code.",
    "Goed zo! Je weet nu hoe je tekst op het LCD-scherm kan plaatsen.",
  ],
};


MSG.tutorials.introduceYourself = {
  stepTitles: [
    "Open Simulatorvenster",
    "Jezelf voorstellen",
    "Testen in de simulator",
    "Stop simulatie",
    "Pas de code aan",
    "Gelukt?",
  ],
  stepContents: [
    "Open het simulatorvenster door op de simulator knop te drukken.",
    "In deze oefening stel je jezelf voor via het lcd-scherm. </br> Bekijk de code en probeer te achterhalen wat die doet.",
    "Test de code door in de simulator op <e>Start</e> te drukken.</br>Wat zie je?",
    "Stop je test door op <i>Stop</i> te drukken. </br>Wat doet het programma? Noteer dit!",
    "Er zijn een aantal verschillen tussen de tekst die dit programma toont en wat je wil dat het programma toont.</br>Pas het programma aan zodat de juiste tekst getoond wordt.",
    "Is het gelukt om de code te verbeteren?",
  ],
};


MSG.tutorials.showNameAndDisappear = {
  stepTitles: [
    "Open Simulatorvenster",
    "Naam tonen",
    "Testen in de simulator",
    "Stop simulatie",
    "Pas de code aan",
    "Gelukt?",
  ],
  stepContents: [
    "Open het simulatorvenster door op de simulator knop te drukken.",
    "In deze oefening toon je je naam voor 2 seconden op het lcd-scherm en laat je hem dan opnieuw verdwijnen.",
    "Test de code door in de simulator op <e>Start</e> te drukken.</br>Wat zie je?",
    "Stop je test door op <i>Stop</i> te drukken. </br>Wat doet het programma? Noteer dit!",
    "Wat zijn de verschillen tussen dit programma en het programma dat je wil? </br> Verbeter je code!",
    "Is het gelukt om de code te verbeteren?",
  ],
};


MSG.tutorials.poem1 = {
  stepTitles: [
    "Open Simulatorvenster",
    "Gedicht",
    "Testen in de simulator",
    "Stop simulatie",
    "Pas de code aan",
    "Gelukt?",
  ],
  stepContents: [
    "Open het simulatorvenster door op de simulator knop te drukken.",
    "Dit programma zou het gedicht dat je op het bord ziet moeten tonen op het lcd-scherm.",
    "Test de code door in de simulator op <e>Start</e> te drukken.</br>Wat zie je?",
    "Stop je test door op <i>Stop</i> te drukken. </br>Wat doet het programma? Noteer dit!",
    "Wat zijn de verschillen tussen dit programma en het programma dat je wil?</br>Dit programma bevat twee fouten.</br>Je kan de code zoveel als je wil uitproberen om de fouten te vinden.</br><b>Probeer de fouten in het programma te verbeteren.</b>",
    "Is het gelukt om de code te verbeteren?",
  ],
};


MSG.tutorials.poem2 = {
  stepTitles: [
    "Open Simulatorvenster",
    "Gedicht",
    "Testen in de simulator",
    "Stop simulatie",
    "Pas de code aan",
    "Gelukt?",
  ],
  stepContents: [
    "Open het simulatorvenster door op de simulator knop te drukken.",
    "Dit programma toont het gedicht dat je op het bord kan zien op het lcd-scherm.",
    "Test de code door in de simulator op <e>Start</e> te drukken.",
    "Stop je test door op <i>Stop</i> te drukken. </br>Wat doet het programma? Noteer dit!",
    "Het programma werkt correct maar is heel groot. Probeer de code korter te krijgen door gebruik te maken van een <b>rekenen met</b>-blok.",
    "Is het gelukt om de code te verbeteren?",
  ],
};


MSG.tutorials.lampOnOffWeGoSTEM = {
  stepTitles: [
    "Open Simulatorvenster",
    "Gedicht",
    "Testen in de simulator",
    "Stop simulatie",
    "Pas de code aan",
    "Gelukt?",
  ],
  stepContents: [
    "Open het simulatorvenster door op de simulator knop te drukken.",
    "Dit programma zou lampje nummer 3 elke seconde 1 keer moeten laten knipperen.",
    "Test de code door in de simulator op <e>Start</e> te drukken.",
    "Stop je test door op <i>Stop</i> te drukken. </br>Wat doet het programma? Noteer dit!",
    "Werkt het programma zoals het zou moeten?.</br>Pas het programma aan zodat het wel correct werkt.",
    "Is het gelukt om de code te verbeteren?",
  ],
};

/**
 * Social robot tutorials
 */

MSG.tutorials.socialrobot['introduction'] = {};
MSG.tutorials.socialrobot['introduction'].label = '1. Werken met de simulator';
MSG.tutorials.socialrobot['introduction'].stepTitles = [
  "Ontwerp een robot",
  "Naar de simulator",
  "Kies je scenario",
  "Bouwblokken toevoegen",
  "Jouw robot samenstellen",
  "Bouwblokken verwijderen",
  "Je robot aansturen",
  "Je robot aansturen",
  "Einde"
];
MSG.tutorials.socialrobot['introduction'].stepContents = [
  `Tijdens deze tutorial ga je aan de slag om zelf een sociale robot te ontwerpen. Je ontdekt wat je met de <b>simulator</b> kan doen. <br><img class='tutorial' src='${settings.basepath}DwenguinoIDE/img/tutorials/socialrobot/socialrobot.png'><br><!--Daarna kan je de volgende tutorials doorlopen om stap voor stap jouw persoonlijke robot te leren bouwen.-->`,
  "Het bouwen van de robot gebeurt in de simulator. Je opent en verbergt hem door op deze knop te klikken.",
  "Je kan in de simulator niet alleen sociale robots bouwen, maar ook rijdende robots simuleren. Er zijn dus verschillende scenario's. <b>Klik nu het scenario van de sociale robot aan.</b> Je krijgt dan andere bouwblokken te zien.",
  "Hier zie je alle bouwblokken uit de simulator die je kan gebruiken om je robot te ontwerpen. <br><br> Klik eens op een <b>+ knop</b> om een bouwblok aan je robot <b>toe te voegen</b>. Zie je het onderaan in de simulatie verschijnen?",
  `Nadat je een bouwblok hebt toegevoegd, kan je ze hier verslepen naar een andere plaats. Zo kan je zelf bepalen hoe jouw robot eruitziet. <br><br>Beweeg met de muis over het nieuwe bouwblok en versleep op de robot met het <img class='tutorial' src='${settings.basepath}DwenguinoIDE/img/tutorials/socialrobot/drag.jpg' width='20px'>.`,
  "Als je een blok te veel toegevoegd hebt, kan je het laatst aangemaakte blok weer <b>verwijderen</b> met de <b>- knop</b>. <br><br>Haal alle blokken van je robot weer weg. Is het gelukt?",
  "Je weet nu hoe je een robot kan bouwen, maar je robot kan nog niet bewegen. Daarom moeten we de robot nog aansturen met een zelfgeschreven programma. Dit kan met de <b>programmeerblokken</b> uit de <b>toolbox</b>. ",
  "Wanneer je blokken uit de toolbox sleept, komen ze in het <b>codegebied</b> terecht. Hier komt het programma dat je gaat schrijven.",
  "Je bent nu klaar om met de volgende tutorials te beginnen, waarin je de robotblokken leert gebruiken."
];

MSG.tutorials.socialrobot['socialrobots'] = {};
MSG.tutorials.socialrobot['socialrobots'].label = '2. Sociale robots';
MSG.tutorials.socialrobot['socialrobots'].stepTitles = [
  "Sociale robots",
  "Sociale robots",
  "Sociale robots",
  "Sociale robots"
];
MSG.tutorials.socialrobot['socialrobots'].stepContents = [
  "Sociale robots zijn robots die, net zoals mensen onder elkaar, met ons kunnen communiceren. "
  + "Ze worden ontworpen om mensen te begrijpen en ons welzijn te vergroten. ",
  "Wat sociale robots precies doen en in welke omgeving, varieert van robot tot robot. "
  + "Sommige robots worden ontworpen om bij je thuis te zijn. Andere zullen enkel op het werk of "
  + "in de publieke ruimte functioneren. <br><br>Je ben misschien al een sociale robot tegengekomen "
  + "op de luchthaven? Die helpt je met je vliegtuigtickets of het vinden van de juiste gate. "
  + "Ook in woonzorgcentra vind je tegenwoordig knuffelrobots die de bewoners gezelschap houden.",
  "Om te kunnen interageren met de buitenwereld, gebruiken robots <b>sensoren</b> en <b>actuoren</b>."
  + "<br><br><b>Sensoren</b> zijn zintuiglijke ingangen waarmee een robot zijn omgeving kan 'meten'. "
  + "Die meetgegevens kunnen nadien verwerkt worden tot informatie. Er bestaan allerlei sensoren, "
  + "bijvoorbeeld temperatuur-, licht-, infrarood-, druk- of bewegingssensoren."
  + `<br><br><div class='row'><div class='col-md-4'><img class='tutorial' src='${settings.basepath}DwenguinoIDE/img/sonar.png' width='120px'></div>`
  + `<div class='col-md-4'><img class='tutorial' src='${settings.basepath}DwenguinoIDE/img/socialrobot/pir.png' width='70px'></div></div>`
  + "<div class='row'><div class='col-md-4 tutorial'><i>Ultrasoonsensor</i></div><div class='col-md-4 tutorial'><i>Passief infrarood sensor</i></div></div><br><br>"
  + "<b>Actuoren</b> vormen de uitgangen waarmee een robot kan 'handelen'. "
  + "Denk bijvoorbeeld aan een servomotor die de arm van een robot aanstuurt, zodat de robot naar je zwaait wanneer hij je ziet.<br><br>"
  + `<div class='row'><div class='col-md-4'><img class='tutorial' src='${settings.basepath}DwenguinoIDE/img/servo_new_centered.png'  width='100px'></div>`
  + `<div class='col-md-4'><img class='tutorial' src='${settings.basepath}DwenguinoIDE/img/dc.png'  width='100px'></div></div>`
  + "<div class='row'><div class='col-md-4 tutorial'><i>Servomotor</i></div><div class='col-md-4 tutorial'><i>DC motor</i></div></div>",
  "Een robot hoort zelf <b>beslissingen</b> te nemen. Dit kan hij doen op basis van de gegevens "
  + "die de sensoren meten. Beslissingen worden doorgaans genomen in een <b>processor</b> (bij een computer)"
  + " of een <b>microcontroller</b> (bij de simulator)."
  + "<br><br>De microcontroller van onze simulator ziet er zo uit:"
  + `<div class='row'><img class='tutorial center-block' src='${settings.basepath}DwenguinoIDE/img/tutorials/dwenguino.png'></div>`
];

MSG.tutorials.socialrobot['hello'] = {};
MSG.tutorials.socialrobot['hello'].label = '3. Zeg \'ns hallo';
MSG.tutorials.socialrobot['hello'].stepTitles = [
  "Introductie",
  "Naar de simulator",
  "Sociale robot",
  "Kies het juiste bouwblok",
  "Voeg het LCD-scherm toe aan je robot",
  "Voeg het LCD-scherm toe aan je code",
  "Speel de simulatie af",
  "Zet je simulatie stop",
  "Vraag"
];
MSG.tutorials.socialrobot['hello'].stepContents = [
  "In deze tutorial leer je hoe je de robot iets kan laten zeggen. We gebruiken daarvoor het LCD-scherm.",
  "Open de simulator.  ",
  "Kies voor de sociale robot.  ",
  "<b>Scroll</b> door het menu met bouwblokken tot je het <b>LCD-scherm</b> tegenkomt.   ",
  "Klik op de <b>+ knop</b> om het LCD-scherm aan je robot toe te voegen. "
  + "Sleep nadien het scherm naar de plek op de robot waar je het wil hebben.  ",
  "Tijd om iets op het scherm te laten verschijnen. Klik het <b>Dwenguino</b> menu open "
  + "en sleep het <b>LCD-scherm</b> uit de toolbox. Klik het scherm vast in het 'zet klaar' blok. "
  + " Vul een boodschap in die op het scherm moet komen.<br>"
  + `<div class='row'><img class='tutorial center-block' src='${settings.basepath}DwenguinoIDE/img/tutorials/socialrobot/lcd1.png'>`
  + "<p class='tutorial center-block'><i>Het programma zal de tekst \'Hallo!\' tonen op het LCD-scherm.</i></p></div>",
  "Druk nu op de <b>afspeelknop</b> om je programma uit te voeren. "
  + "<br><br>Zie je de tekst op het LCD-scherm van je robot verschijnen?",
  "Druk nu op de <b>stopknop</b> om je simulatie te laten stoppen.",
  "Placeholder"
];
MSG.tutorials.socialrobot['hello'].questions = [
  "Kies het juiste resultaat voor het onderstaande programma."
];
MSG.tutorials.socialrobot['hello'].answers = [
  "Antwoord A",
  "Antwoord B"
];

MSG.logging = {
  setup: "Instellingen",
  login: "Aanmelden",
  logout: "Log uit",
  firstname: "Voornaam",
  newuser: "Nieuwe gebruiker",
  username: "Gebruikersnaam",
  chooseUsername: "Kies een gebruikersnaam",
  email: "E-mailadres",
  enterEmail: "Voer een e-mailadres in",
  forgotPassword: "Ik ben mijn wachtwoord vergeten",
  secretCode: "Geheime code",
  enterSecretCode: "Voer je geheime code in die per email ontving",
  userDoesNotExist: "This user does not exist. Try a different email address.",
  resetPassword: "Stel je wachtwoord opnieuw in",
  back: "Terug",
  enterFirstname: "Voer je voornaam in",
  password: "Password",
  repeatedPassword: "Herhaal wachtwoord",
  enterPassword: "Voeg een wachtwoord in",
  enterRepeatedPassword: "Herhaal je wachtwoord",
  choosePassword: "Kies 4 afbeeldingen als je paswoord. Je moet deze onthouden in de juiste volgorde.",
  currentlySelected: "Op dit moment geselecteerd: ",
  role: "Rol",
  student: "Leerling",
  teacher: "Leerkracht",
  verification: "Verifieer je e-mailadres",
  verificationSentTo: "Een e-mail met een activatielink werd verzonden naar je e-mailadres. Klik op de link in je email om je account te activeren en log nadien in.",
  birth: "Geboortedatum",
  school: "School",
  selectSchool: "Zoek op naam van de school...",
  agegroup: "Leeftijd:",
  primary1: "Lagere school 1",
  primary2: "Lagere school 2",
  primary3: "Lagere school 3",
  primary4: "Lagere school 4",
  primary5: "Lagere school 5",
  primary6: "Lagere school 6",
  secondary1: "Middelbare school 1",
  secondary2: "Middelbare school 2",
  secondary3: "Middelbare school 3",
  secondary4: "Middelbare school 4",
  secondary5: "Middelbare school 5",
  secondary6: "Middelbare school 6",
  gender: "Geslacht: ",
  gender1: "V",
  gender2: "M",
  gender3: "X",
  gender4: "Ik wil dit liever niet zeggen",
  activity: "Activiteit: ",
  name: "Naam ",
  date: "Datum ",
  ok: "Bevestig",
  continue: "Verder",
  reset: "Reset",
  settings: "Instellingen",
  person: "Persoon",
  dog: "Hond",
  car: "Auto",
  camera: "Camera",
  heart: "Hart",
  plane: "Vliegtuig",
  house: "Huis",
  umbrella: "Paraplu",
  star: "Ster",
  money: "Geld",
  gift: "Cadeau",
  keys: "Sleutels",
  music: "Muziek",
  snowflake: "Sneeuw",
  fire: "Vuur",
  envelope: "Envelop",
  conditions: "Voorwaarden",
  conditions1: "Om de app te gebruiken, moet je akkoord gaan met de <b>gebruiksvoorwaarden</b> en het <b>privacybeleid</b>.",
  generalConditions: "de gebruiksvoorwaarden",
  privacyStatement: "het privacybeleid",
  conditions2: "Daar staat onder andere in dat je moet inloggen om te beschikken over functionaliteit zoals het bewaren van je programma's of het bijhouden van je voortgang, dat je data anoniem wordt gelogd en verwerkt, en dat je ons mag mailen met vragen over privacy.",
  conditions3: "Ben je <b>13 jaar of ouder?</b> Dan mag je hieronder <b>zelf bevestigen</b> dat je de info hebt gelezen en akkoord gaat.",
  conditions4: "Ben je <b>12 jaar of jonger?</b> Dan moet een van je ouders of voogden toestemming geven.",
  acceptConditions: "Ik ga akkoord met de gebruiksvoorwaarden en het privacybeleid van de Dwengo-simulator",
  acceptResearch: "Ik geef toestemming aan Dwengo vzw om de gegevens die de simulator verzamelt, voor <b>wetenschappelijk onderzoek</b> te gebruiken, geanonimiseerd en volgens het privacybeleid.",
  anonymized: "* <b>\'Geanonimiseerd\'</b> wil zeggen dat er geen link is tussen je persoonsgegevens en je data. Niemand weet dus wat je deed in de simulator.",
  userNotActive: "Je hebt je account nog niet geactiveerd. Stuur de activatielink opnieuw.",
  userAlreadyExists: "Deze gebruiker bestaat al. Gebruik een ander e-mailadres.",
  hello: "Hallo ",
  myPrograms: "Mijn programma's",
  saveCurrentProgram: "Bewaar je huidige programma",
  programName: "Naam programma",
  deleteAccount: "Verwijder mijn account",
  emailOrPasswordIncorrect: "Je email of password was incorrect. Probeer opnieuw."
};

MSG.validator = {
  errSchool: "Selecteer een school.",
  errId: "Je hebt niet genoeg iconen geselcteerd.",
  errAgeGroup: "Selecteer je leeftijdscategorie.",
  errGender: "Selecteer je geslacht.",
  errFirstname: "Je voornaam is niet ingevuld.",
  errLastname: "Je achternaam is niet ingevuld.",
  errPassword: "Je paswoord voldoet niet aan de voorwaarden.",
  errPasswordNotIdentical: "Je paswoorden zijn niet identiek.",
  errPasswordRequirements: "Je wachtwoord moet uit minimum 8 karakters bestaan. Het moet een hoofdletter, kleine letters, een cijfer en een symbool ($@$!%*#?&) bevatten. Het wachtwoord mag ook niet je e-mailadres bevatten. Kies een veiliger wachtwoord.",
  errEmail: "Je email is niet geldig",
  errActivityId: "De naam van de activiteit mag niet leeg zijn.",
  errAcceptConditions: "Je hebt de gebruiksvoorwaarden en het privacybeleid nog niet geaccepteerd.",
  errAcceptResearch: "Je hebt nog geen toestemming gegeven om de gegevens voor wetenschappelijk onderzoek te laten gebruiken.",
  errRequiredFields: "Je hebt niet alle velden ingevuld.",
  errRoleInvalid: "De opgegeven rol is niet geldig."
};

MSG.pinNames = {
  digitalPin: "digitale pin",
  analogPin: "analoge pin",
  redPin: "rode pin",
  greenPin: "groene pin",
  bluePin: "blauwe pin",
  triggerPin: "trigger pin",
  echoPin: "echo pin",
};

MSG.conveyor = {
  chooseImage: "Kies afbeelding",
  importImage: "Importeer afbeelding",
  clear: "Wis",
  ready: "Klaar",
  cancel: "Annuleer",
  preview: "Voorbeeld",
  saveImage: "Sla afbeelding op",
  imageDownloadName: "MijnDwenguinoBand",
  ledStripBlock: "RGB-led strip",
  red: "rood",
  green: "groen",
  blue: "blauw",
  rgbLedOff: "uit",
  pin: "pin",
  dataPin: "data-pin",
  clockPin: "klok-pin",
  colorBlock: "kleur led",
  rgbSensorBlock: "RGB kleurensensor",
  rgbSensorPin: "uitvoer pin",
  buttonBlock: "knop",
  conveyorBlock: "transportband",
  conveyorSpeed: "snelheid",
  color: "kleur",
  pinDistribution: "Pinverdeling",
  sensors: "RGB kleurensensors",
  buttons: "Knoppen",
  black: "Zwart",
  white: "Wit",
  gray: "Grijs",
  red: "Rood",
  orange: "Oranje",
  yellow: "Geel",
  greenyellow: "Lichtgroen",
  green: "Groen",
  cyan: "Cyaan",
  blue: "Blauw",
  purple: "Paars",
  pink: "Roze",
  magenta: "Magenta",
  noColor: "Geen kleur",
  isSimilar: "lijkt op",
  withDifference: "met een speling van %3"
};
