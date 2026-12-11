/**
 * @fileoverview Generating Arduino C++ code for array blocks.
 */
'use strict';




Blockly.Arduino.forBlock['array_create'] = function(block) {
  var arrayName = Blockly.Arduino.nameDB_.getName(
      block.getFieldValue('VAR'), Blockly.Names.NameType.VARIABLE);
  var arrayType = block.getFieldValue('TYPE');
  var size = Blockly.Arduino.valueToCode(block, 'SIZE',
      Blockly.Arduino.ORDER_ATOMIC) || '5';
  Blockly.Arduino.definitions_['array_' + arrayName] =
      arrayType + ' ' + arrayName + '[' + size + '];\n';
  return '';
};

Blockly.Arduino.forBlock['array_get_index'] = function(block) {
  var arrayName = Blockly.Arduino.nameDB_.getName(
      block.getFieldValue('VAR'), Blockly.Names.NameType.VARIABLE);
  var index = Blockly.Arduino.valueToCode(block, 'INDEX',
      Blockly.Arduino.ORDER_ATOMIC) || '0';
  var code = arrayName + '[' + index + ']';
  return [code, Blockly.Arduino.ORDER_ATOMIC];
};

Blockly.Arduino.forBlock['array_set_index'] = function(block) {
  var arrayName = Blockly.Arduino.nameDB_.getName(
      block.getFieldValue('VAR'), Blockly.Names.NameType.VARIABLE);
  var index = Blockly.Arduino.valueToCode(block, 'INDEX',
      Blockly.Arduino.ORDER_ATOMIC) || '0';
  var value = Blockly.Arduino.valueToCode(block, 'VALUE',
      Blockly.Arduino.ORDER_ASSIGNMENT) || '0';
  return arrayName + '[' + index + '] = ' + value + ';\n';
};

Blockly.Arduino.forBlock['array_length'] = function(block) {
  var arrayName = Blockly.Arduino.nameDB_.getName(
      block.getFieldValue('VAR'), Blockly.Names.NameType.VARIABLE);
  var code = '(sizeof(' + arrayName + ') / sizeof(' + arrayName + '[0]))';
  return [code, Blockly.Arduino.ORDER_ATOMIC];
};
