/**
 * @license
 * Visual Blocks Language
 *
 * Copyright 2012 Google Inc.
 * https://developers.google.com/blockly/
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

/**
 * @fileoverview Generating JavaScript for variable blocks.
 * @author fraser@google.com (Neil Fraser)
 */
'use strict';




Blockly.JavaScript.forBlock['variables_get'] = function(block) {
  // Variable getter.
  var code = Blockly.JavaScript.nameDB_.getName(block.getFieldValue('VAR'),
      Blockly.Names.NameType.VARIABLE);
  return [code, Blockly.JavaScript.ORDER_ATOMIC];
};

Blockly.JavaScript.forBlock['variables_get_int'] = function(block) {
  // Variable getter.
  var code = Blockly.JavaScript.nameDB_.getName(block.getFieldValue('VAR'),
      Blockly.Names.NameType.VARIABLE);
  return [code, Blockly.JavaScript.ORDER_ATOMIC];
};


Blockly.JavaScript.forBlock['variables_get_string'] = function(block) {
  // Variable getter.
  var code = Blockly.JavaScript.nameDB_.getName(block.getFieldValue('VAR'),
      Blockly.Names.NameType.VARIABLE);
  return [code, Blockly.JavaScript.ORDER_ATOMIC];
};

Blockly.JavaScript.forBlock['variables_set_int'] = function(block) {
  // Variable setter.
  var argument0 = Blockly.JavaScript.valueToCode(block, 'VALUE',
      Blockly.JavaScript.ORDER_ASSIGNMENT) || '0';
  var varName = Blockly.JavaScript.nameDB_.getName(
      block.getFieldValue('VAR'), Blockly.Names.NameType.VARIABLE);
  return varName + ' = ' + argument0 + ';\n';
};

Blockly.JavaScript.forBlock['variables_declare_set_int'] = function() {
  // Variable setter.
  var varValue = Blockly.JavaScript.valueToCode(this, 'VALUE',
      Blockly.JavaScript.ORDER_ASSIGNMENT) || '0';
  var varName = Blockly.JavaScript.nameDB_.getName(this.getFieldValue('VAR'),
      Blockly.Names.NameType.VARIABLE);
  //Blockly.JavaScript.definitions_[varName] = 'var ' + varName + ';\n';

  return varName + ' = ' + varValue + ';\n';
};

Blockly.JavaScript.forBlock['variables_declare_set_string'] = function() {
  // Variable setter.
  var varValue = Blockly.JavaScript.valueToCode(this, 'VALUE',
      Blockly.JavaScript.ORDER_ASSIGNMENT) || '0';
  var varName = Blockly.JavaScript.nameDB_.getName(this.getFieldValue('VAR'),
      Blockly.Names.NameType.VARIABLE);
  //Blockly.JavaScript.definitions_[varName] = 'var ' + varName + ';\n';

  return varName + ' = ' + varValue + ';\n';
};