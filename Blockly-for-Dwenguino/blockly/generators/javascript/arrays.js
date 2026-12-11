/**
 * @fileoverview Generating JavaScript code for array blocks.
 */
'use strict';




Blockly.JavaScript.forBlock['array_create'] = function(block) {
  var arrayName = Blockly.JavaScript.nameDB_.getName(
      block.getFieldValue('VAR'), Blockly.Names.NameType.VARIABLE);
  var arrayType = block.getFieldValue('TYPE');
  var size = Blockly.JavaScript.valueToCode(block, 'SIZE',
      Blockly.JavaScript.ORDER_ATOMIC) || '5';
  var defaultValue = (arrayType === 'String') ? '""' : '0';
  return arrayName + ' = new Array(' + size + ').fill(' + defaultValue + ');\n';
};

Blockly.JavaScript.forBlock['array_get_index'] = function(block) {
  var arrayName = Blockly.JavaScript.nameDB_.getName(
      block.getFieldValue('VAR'), Blockly.Names.NameType.VARIABLE);
  var index = Blockly.JavaScript.valueToCode(block, 'INDEX',
      Blockly.JavaScript.ORDER_ATOMIC) || '0';
  var code = arrayName + '[' + index + ']';
  return [code, Blockly.JavaScript.ORDER_MEMBER];
};

Blockly.JavaScript.forBlock['array_set_index'] = function(block) {
  var arrayName = Blockly.JavaScript.nameDB_.getName(
      block.getFieldValue('VAR'), Blockly.Names.NameType.VARIABLE);
  var index = Blockly.JavaScript.valueToCode(block, 'INDEX',
      Blockly.JavaScript.ORDER_ATOMIC) || '0';
  var value = Blockly.JavaScript.valueToCode(block, 'VALUE',
      Blockly.JavaScript.ORDER_ASSIGNMENT) || '0';
  return arrayName + '[' + index + '] = ' + value + ';\n';
};

Blockly.JavaScript.forBlock['array_length'] = function(block) {
  var arrayName = Blockly.JavaScript.nameDB_.getName(
      block.getFieldValue('VAR'), Blockly.Names.NameType.VARIABLE);
  var code = arrayName + '.length';
  return [code, Blockly.JavaScript.ORDER_MEMBER];
};
