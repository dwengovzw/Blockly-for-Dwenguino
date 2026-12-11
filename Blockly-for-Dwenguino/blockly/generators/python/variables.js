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
 * @fileoverview Generating Python for variable blocks.
 * @author q.neutron@gmail.com (Quynh Neutron)
 */
 'use strict';

 
 
 
 Blockly.Python.forBlock['variables_get'] = function(block) {
   // Variable getter.
   var code = Blockly.Python.nameDB_.getName(block.getFieldValue('VAR'),
       Blockly.Names.NameType.VARIABLE);
   return [code, Blockly.Python.ORDER_ATOMIC];
 };
 
 Blockly.Python.forBlock['variables_set'] = function(block) {
   // Variable setter.
   var argument0 = Blockly.Python.valueToCode(block, 'VALUE',
       Blockly.Python.ORDER_NONE) || '0';
   var varName = Blockly.Python.nameDB_.getName(block.getFieldValue('VAR'),
       Blockly.Names.NameType.VARIABLE);
   return varName + ' = ' + argument0 + '\n';
 };
 
 
 Blockly.Python.forBlock['variables_declare_set'] = function() {
   // Variable setter.
   var varValue = Blockly.Python.valueToCode(this, 'VALUE',
       Blockly.Python.ORDER_ASSIGNMENT) || '0';
   var varName = Blockly.Python.nameDB_.getName(this.getFieldValue('VAR'),
       Blockly.Names.NameType.VARIABLE);
   //Blockly.JavaScript.definitions_[varName] = 'var ' + varName + ';\n';
 
   return varName + ' = ' + varValue + '\n';
 };