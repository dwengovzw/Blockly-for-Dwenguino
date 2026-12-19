/**
 * @fileoverview The blocks of the Grip->IT gripper (REFACTORING_PLAN.md A17.5): what the arm asks
 * over Bluetooth, and the pressure and distance sensor of the fingertip's sensor module. The
 * fingers themselves move with the servo blocks.
 */
'use strict';

goog.provide('Blockly.Blocks.gripper');

goog.require('Blockly.Blocks');

Blockly.Blocks.gripper.HUE = 150;

/** The name a gripper has for the arm when the program gives none. */
Blockly.Blocks.gripper.DEFAULT_NAME = 'gripper';

/**
 * A name that can stand in the program as it is: letters, digits, - and _, at most 20 (it is sent
 * in the Bluetooth advertisement, and written into the C++ as a text).
 */
Blockly.Blocks.gripper.safeName = function (name) {
  var safe = String(name == null ? '' : name).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 20);
  return safe || Blockly.Blocks.gripper.DEFAULT_NAME;
};

Blockly.Blocks['gripper_connect'] = {
  init: function () {
    this.jsonInit({
      "id": "gripper_connect",
      "message0": DwengoUI.t('gripper.block_connect') + " %1",
      "args0": [
        { "type": "field_input", "name": "NAME", "text": Blockly.Blocks.gripper.DEFAULT_NAME }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": Blockly.Blocks.gripper.HUE,
      "tooltip": DwengoUI.t('gripper.block_connect_tooltip')
    });
    this.getField('NAME').setValidator(Blockly.Blocks.gripper.safeName);
  }
};

Blockly.Blocks['gripper_close_asked'] = {
  init: function () {
    this.jsonInit({
      "id": "gripper_close_asked",
      "message0": DwengoUI.t('gripper.block_close_asked'),
      "output": "Boolean",
      "colour": Blockly.Blocks.gripper.HUE,
      "tooltip": DwengoUI.t('gripper.block_close_asked_tooltip')
    });
  }
};

Blockly.Blocks['gripper_pressure'] = {
  init: function () {
    this.jsonInit({
      "id": "gripper_pressure",
      "message0": DwengoUI.t('gripper.block_pressure'),
      "output": "Number",
      "colour": Blockly.Blocks.gripper.HUE,
      "tooltip": DwengoUI.t('gripper.block_pressure_tooltip')
    });
  }
};

Blockly.Blocks['gripper_distance'] = {
  init: function () {
    this.jsonInit({
      "id": "gripper_distance",
      "message0": DwengoUI.t('gripper.block_distance'),
      "output": "Number",
      "colour": Blockly.Blocks.gripper.HUE,
      "tooltip": DwengoUI.t('gripper.block_distance_tooltip')
    });
  }
};
