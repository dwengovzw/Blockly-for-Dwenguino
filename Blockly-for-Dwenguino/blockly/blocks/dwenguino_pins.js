/**
 * Pin names for the boards the IDE compiles for, and the block support that
 * goes with them.
 *
 * Programs refer to pins by name (D0 to D23, A0 to A7, SW_N, LED3, ...), never
 * by number, because the same number means a different pin on each board. Every
 * board's C++ core defines these names, so one program compiles for all boards.
 *
 * This file:
 *  - takes the pins of each board, and what each pin can do (PWM, analog input,
 *    servo, tone), from the one pin table (shared/types/board_pins.ts);
 *  - provides FieldPinDropdown, the dropdown of the "pin" block, which lists the
 *    pins of the selected board;
 *  - makes pin inputs accept only pin blocks (check 'Pin');
 *  - converts old programs while they load: numbers (and text blocks holding a
 *    pin number or name) in pin inputs become pin blocks, and blocks that
 *    cannot be a pin are taken out of the input;
 *  - puts a warning on a pin block when the selected board lacks that pin, or
 *    the pin cannot do what its block needs.
 *
 * Load it after the block definitions and before the generators.
 */
/* global Blockly, DwengoUI, DwenguinoBoardPins */
var DwenguinoPins = (function () {
  "use strict";

  // ---------------------------------------------------------------------------
  // Pin tables
  // ---------------------------------------------------------------------------

  // The table itself is shared/types/board_pins.ts: the pins of each board, what
  // each can do, which names are one pin, and the board's built-in parts. The
  // Blockly bundle sets it as a global before this script runs.
  var BOARDS = DwenguinoBoardPins.BOARD_PINS;
  var DEFAULT_BOARD = "dwenguino";
  var ALL_PINS = DwenguinoBoardPins.ALL_PINS;
  var legacyNumberToPin = DwenguinoBoardPins.legacyNumberToPin;

  // Names the C++ code uses for a pin when it differs from the pin's name.
  var CPP_NAMES = {
    MATRIX_1_D: "PIN_SPI_MOSI",
    MATRIX_1_CS: "PIN_SPI_SS",
    MATRIX_1_CLK: "PIN_SPI_SCK"
  };

  /**
   * Returns the pin name for a value saved in a pin dropdown, converting old
   * numbers. Returns null for values that are no pin.
   */
  function normalisePinValue(value) {
    if (value === null || value === undefined) {
      return null;
    }
    var text = String(value);
    if (ALL_PINS[text]) {
      return text;
    }
    return legacyNumberToPin(text);
  }

  // ---------------------------------------------------------------------------
  // Selected board
  // ---------------------------------------------------------------------------

  var currentKey = DEFAULT_BOARD;
  var workspaces = [];

  function getBoard(key) {
    return BOARDS[key || currentKey] || BOARDS[DEFAULT_BOARD];
  }

  function cppName(pin) {
    return CPP_NAMES[pin] || pin;
  }

  /**
   * The pin a name stands for on a board: the name itself, or the pin it is
   * another name of (SW_N gives D16 on the Dwenguino). Two names with the same
   * answer are one pin. Returns null when the board has no pin of that name.
   */
  function physicalPin(name, boardKey) {
    return DwenguinoBoardPins.physicalPin(name, getBoard(boardKey));
  }

  // ---------------------------------------------------------------------------
  // Which inputs take a pin, and what the pin must be able to do
  // ---------------------------------------------------------------------------

  var PIN_INPUTS = {
    dwenguino_tone_on_pin: { PIN: "tone" },
    dwenguino_no_tone_on_pin: { PIN: "tone" },
    sonar_sensor: { trig: "digital", echo: "digital" },
    dwenguino_digital_read: { PIN: "digital" },
    dwenguino_digital_write: { PIN: "digital" },
    dwenguino_servo: { pin: "servo" },
    dwenguino_continuous_servo: { pin: "servo" },
    dwenguino_set_led: { LED: "digital" },
    dwenguino_analog_write: { PIN: "pwm" },
    dwenguino_analog_read: { PIN: "analog" },
    input_sound_sensor: { pin: "digital" },
    input_pir_sensor: { trig: "digital" },
    input_touch_sensor: { pin: "digital" },
    input_button: { pin: "digital" },
    input_read_pin: { PIN: "digital" },
    input_light_sensor: { pin: "digital" },
    output_rgbled: { pin_red: "pwm", pin_green: "pwm", pin_blue: "pwm" },
    output_rgbled_off: { pin_red: "digital", pin_green: "digital", pin_blue: "digital" },
    output_servo_with_dropdown: { pin: "servo" },
    output_servo: { pin: "servo" },
    output_arms_down: { servo_right_hand1: "servo", servo_left_hand1: "servo" },
    output_arms_up: { servo_right_hand2: "servo", servo_left_hand2: "servo" },
    output_wave_arms: { servo_right_hand: "servo", servo_left_hand: "servo" },
    output_eyes_left: { servo_right_eye: "servo", servo_left_eye: "servo" },
    output_eyes_right: { servo_right_eye1: "servo", servo_left_eye1: "servo" },
    output_set_pin: { PIN: "digital" },
    conveyor_button: { pin: "digital" },
    conveyor_color_sensor: { pin: "digital" },
    conveyor_ledstrip: { clockPin: "digital", dataPin: "digital" }
  };

  // Blocks that stand for a pin, and how to read the pin name from each.
  var PIN_BLOCKS = {
    dwenguino_pins: function (block) {
      return block.getFieldValue("PIN");
    },
    dwenguino_led_pins: function (block) {
      var led = block.getFieldValue("LED_NUMBER");
      return led === null ? null : "LED" + led;
    },
    dwenguino_servo_dropdown: function (block) {
      return block.getFieldValue("SERVO_DROPDOWN") === "SERVO2" ? "SERVO_2" : "SERVO_1";
    }
  };

  /** The pin name a block stands for, or null if it is no pin block. */
  function getPinOfBlock(block) {
    var read = PIN_BLOCKS[block.type];
    return read ? read(block) : null;
  }

  // ---------------------------------------------------------------------------
  // The pin dropdown
  // ---------------------------------------------------------------------------

  /**
   * Dropdown with the pins of the selected board. It also accepts the pins of
   * the other boards, so a program made for another board keeps its pins; such
   * a pin gets a warning instead.
   */
  class FieldPinDropdown extends Blockly.FieldDropdown {
    constructor(opt_validator) {
      super(FieldPinDropdown.generateOptions, opt_validator);
    }

    static fromJson(options) {
      return new FieldPinDropdown();
    }

    doClassValidation_(opt_newValue) {
      var pin = normalisePinValue(opt_newValue);
      if (pin === null && this.sourceBlock_) {
        console.warn("Unknown pin '" + opt_newValue + "' on block " + this.sourceBlock_.type + "; keeping " + this.getValue() + ".");
      }
      return pin;
    }

    doValueUpdate_(newValue) {
      this.value_ = newValue; // generateOptions reads the new value
      this.getOptions(false); // rebuild the options, so a pin of another board is listed
      super.doValueUpdate_(newValue);
    }

    /** Rebuilds the options after the board changed. */
    refreshOptions() {
      this.doValueUpdate_(this.getValue());
      if (this.forceRerender) {
        this.forceRerender();
      }
    }
  }

  FieldPinDropdown.generateOptions = function () {
    var board = getBoard();
    var options = board.order.map(function (name) {
      return [name, name];
    });
    var value = this && this.value_;
    if (value && !board.pins[value]) {
      options.push([value, value]);
    }
    return options;
  };

  Blockly.fieldRegistry.register("field_pin_dropdown", FieldPinDropdown);

  // ---------------------------------------------------------------------------
  // Connection checks
  // ---------------------------------------------------------------------------

  var PIN_CHECK = "Pin";
  // Pin blocks also fit Number inputs, as they did before.
  var PIN_OUTPUT_CHECK = ["Pin", "Number"];

  function wrapInit(type, after) {
    var definition = Blockly.Blocks[type];
    if (!definition || !definition.init || definition.init.dwenguinoPinsWrapped) {
      return;
    }
    var init = definition.init;
    definition.init = function () {
      init.apply(this, arguments);
      after.call(this);
    };
    definition.init.dwenguinoPinsWrapped = true;
  }

  function installChecks() {
    Object.keys(PIN_INPUTS).forEach(function (type) {
      wrapInit(type, function () {
        var inputs = PIN_INPUTS[type];
        for (var name in inputs) {
          var input = this.getInput(name);
          if (input) {
            input.setCheck(PIN_CHECK);
          }
        }
      });
    });
    Object.keys(PIN_BLOCKS).forEach(function (type) {
      wrapInit(type, function () {
        this.setOutput(true, PIN_OUTPUT_CHECK);
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Converting old programs while they load
  // ---------------------------------------------------------------------------

  var outputCheckCache = {};

  /** The output check of a block type, read from a throwaway block. */
  function outputCheckOf(type) {
    if (Object.prototype.hasOwnProperty.call(outputCheckCache, type)) {
      return outputCheckCache[type];
    }
    var check;
    var workspace = new Blockly.Workspace();
    try {
      var block = workspace.newBlock(type);
      check = block.outputConnection ? block.outputConnection.getCheck() : undefined;
    } catch (e) {
      check = null; // Unknown type: leave it to Blockly.
    } finally {
      workspace.dispose();
    }
    outputCheckCache[type] = check;
    return check;
  }

  function fitsPinInput(type) {
    if (PIN_BLOCKS[type]) {
      return true;
    }
    var check = outputCheckOf(type);
    return check === null || (Array.isArray(check) && check.indexOf(PIN_CHECK) !== -1);
  }

  function childElements(element, tagNames) {
    var result = [];
    for (var node = element.firstChild; node; node = node.nextSibling) {
      if (node.nodeType === 1 && tagNames.indexOf(node.nodeName.toLowerCase()) !== -1) {
        result.push(node);
      }
    }
    return result;
  }

  function fieldText(blockElement, name) {
    var fields = childElements(blockElement, ["field"]);
    for (var i = 0; i < fields.length; i++) {
      if (fields[i].getAttribute("name") === name) {
        return fields[i].textContent;
      }
    }
    return null;
  }

  function makePinElement(document, tagName, pin, id) {
    var element = document.createElement(tagName);
    element.setAttribute("type", "dwenguino_pins");
    if (id) {
      element.setAttribute("id", id);
    }
    var field = document.createElement("field");
    field.setAttribute("name", "PIN");
    field.textContent = pin;
    element.appendChild(field);
    return element;
  }

  // Blocks old programs used as a pin, and how to read the pin from their XML.
  var LEGACY_PIN_BLOCKS = {
    math_number: function (element) {
      return legacyNumberToPin(fieldText(element, "NUM"));
    },
    // Free text that went into the code as is: a pin number or a pin name.
    char_type: function (element) {
      var text = fieldText(element, "BITMASK");
      return text === null ? null : normalisePinValue(text.trim());
    }
  };

  /**
   * Converts the pin inputs in a block's XML (the block and every block in it):
   * a number becomes a pin block, a block that cannot be a pin is removed.
   * Removed blocks (not shadows) are returned so the caller can put them on
   * the workspace.
   */
  function migrateBlockXml(xmlBlock) {
    var removed = [];
    var blocks = [xmlBlock].concat(Array.prototype.slice.call(xmlBlock.getElementsByTagName("*")));
    blocks.forEach(function (element) {
      var tag = element.nodeName.toLowerCase();
      if (tag !== "block" && tag !== "shadow") {
        return;
      }
      var inputs = PIN_INPUTS[element.getAttribute("type")];
      if (!inputs) {
        return;
      }
      childElements(element, ["value"]).forEach(function (value) {
        if (!inputs[value.getAttribute("name")]) {
          return;
        }
        childElements(value, ["block", "shadow"]).forEach(function (child) {
          var type = child.getAttribute("type");
          var childTag = child.nodeName.toLowerCase();
          var convert = LEGACY_PIN_BLOCKS[type];
          if (convert) {
            var pin = convert(child);
            if (pin) {
              value.replaceChild(makePinElement(child.ownerDocument, childTag, pin, child.getAttribute("id")), child);
              return;
            }
          } else if (fitsPinInput(type)) {
            return;
          }
          value.removeChild(child);
          if (childTag === "block") {
            removed.push(child);
          }
        });
      });
    });
    return removed;
  }

  var originalDomToBlock = null;
  var originalDomToWorkspace = null;

  /** Puts the blocks taken out of a block's pin inputs to the right of that block. */
  function placeRemoved(removed, block, workspace) {
    if (!removed.length || workspace.isFlyout) {
      return;
    }
    var xy = block.getRelativeToSurfaceXY();
    var width = block.getHeightWidth ? block.getHeightWidth().width : 0;
    removed.forEach(function (element, i) {
      var loose = originalDomToBlock(element, workspace);
      loose.moveBy(xy.x + width + 40, xy.y + i * 40);
    });
  }

  /**
   * Converts the pin inputs of old programs while they load. Blockly's domToWorkspace does not
   * call Blockly.Xml.domToBlock, so both are wrapped.
   */
  function installXmlMigration() {
    if (originalDomToBlock) {
      return;
    }
    originalDomToBlock = Blockly.Xml.domToBlock;
    originalDomToWorkspace = Blockly.Xml.domToWorkspace;
    Blockly.Xml.domToBlock = function (xmlBlock, workspace) {
      var removed = migrateBlockXml(xmlBlock);
      var block = originalDomToBlock(xmlBlock, workspace);
      placeRemoved(removed, block, workspace);
      return block;
    };
    Blockly.Xml.domToWorkspace = function (xml, workspace) {
      var converted = [];
      childElements(xml, ["block"]).forEach(function (element) {
        var removed = migrateBlockXml(element);
        if (removed.length) {
          // The id finds the block again once it is loaded and moved to its x/y.
          if (!element.getAttribute("id")) {
            element.setAttribute("id", Blockly.utils.idGenerator.genUid());
          }
          converted.push({ id: element.getAttribute("id"), removed: removed });
        }
      });
      var ids = originalDomToWorkspace(xml, workspace);
      converted.forEach(function (item) {
        placeRemoved(item.removed, workspace.getBlockById(item.id), workspace);
      });
      return ids;
    };
  }

  // ---------------------------------------------------------------------------
  // Warnings
  // ---------------------------------------------------------------------------

  var WARNING_KEYS = {
    missing: "pinNotOnBoardWarning",
    pwm: "pinNoPwmWarning",
    analog: "pinNoAnalogWarning",
    servo: "pinNoServoWarning",
    tone: "pinNoToneWarning"
  };

  function message(key, pin, board) {
    var text = DwengoUI.t(key);
    return text.replace("%1", pin).replace("%2", board.label);
  }

  /** The warning for a pin block on the selected board, or null. */
  function warningFor(block) {
    var pin = getPinOfBlock(block);
    if (pin === null) {
      return null;
    }
    var board = getBoard();
    var caps = board.pins[pin];
    if (!caps) {
      return message(WARNING_KEYS.missing, pin, board);
    }
    var parent = block.getParent();
    if (!parent || !PIN_INPUTS[parent.type]) {
      return null;
    }
    var input = parent.getInputWithBlock(block);
    var need = input && PIN_INPUTS[parent.type][input.name];
    if (need && !caps[need]) {
      return message(WARNING_KEYS[need], pin, board);
    }
    return null;
  }

  function updateWarnings(workspace) {
    workspace.getAllBlocks(false).forEach(function (block) {
      if (!PIN_BLOCKS[block.type]) {
        return;
      }
      var text = warningFor(block);
      if (block.dwenguinoPinWarning_ !== text) {
        block.dwenguinoPinWarning_ = text;
        block.setWarningText(text, "dwenguino-pin");
      }
    });
  }

  function refreshWorkspace(workspace) {
    workspace.getAllBlocks(false).forEach(function (block) {
      block.inputList.forEach(function (input) {
        input.fieldRow.forEach(function (field) {
          if (field instanceof FieldPinDropdown) {
            field.refreshOptions();
          }
        });
      });
    });
    updateWarnings(workspace);
  }

  /** Keeps the warnings of a workspace up to date. */
  function attach(workspace) {
    if (workspaces.indexOf(workspace) !== -1) {
      return;
    }
    workspaces.push(workspace);
    var pending = false;
    workspace.addChangeListener(function (event) {
      if (event.type === Blockly.Events.UI || pending) {
        return;
      }
      pending = true;
      setTimeout(function () {
        pending = false;
        updateWarnings(workspace);
      }, 0);
    });
    refreshWorkspace(workspace);
  }

  /** Selects the board whose pins the dropdowns show and the warnings use. */
  function setBoard(key) {
    currentKey = BOARDS[key] ? key : DEFAULT_BOARD;
    workspaces.forEach(refreshWorkspace);
  }

  installChecks();
  installXmlMigration();

  return {
    BOARDS: BOARDS,
    PIN_INPUTS: PIN_INPUTS,
    FieldPinDropdown: FieldPinDropdown,
    getBoard: getBoard,
    getBoardKey: function () { return currentKey; },
    setBoard: setBoard,
    attach: attach,
    updateWarnings: updateWarnings,
    warningFor: warningFor,
    getPinOfBlock: getPinOfBlock,
    cppName: cppName,
    physicalPin: physicalPin,
    legacyNumberToPin: legacyNumberToPin,
    normalisePinValue: normalisePinValue,
    migrateBlockXml: migrateBlockXml
  };
})();
