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
  // A function of the program itself: the simulator's interpreter knows ES5 only, which has no
  // Array.prototype.fill.
  var functionName = Blockly.JavaScript.provideFunction_(
      'arrayFilledWith',
      ['function ' + Blockly.JavaScript.FUNCTION_NAME_PLACEHOLDER_ + '(size, value) {',
       '  var array = [];',
       '  for (var index = 0; index < size; index++) {',
       '    array[index] = value;',
       '  }',
       '  return array;',
       '}']);
  return arrayName + ' = ' + functionName + '(' + size + ', ' + defaultValue + ');\n';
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
