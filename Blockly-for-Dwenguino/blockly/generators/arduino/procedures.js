/**
 * Visual Blocks Language
 *
 * Copyright 2012 Google Inc.
 * http://blockly.googlecode.com/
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
 * @fileoverview Generating Arduino for variable blocks.
 * @author gasolin@gmail.com  (Fred Lin)
 */
'use strict';




Blockly.Arduino.forBlock['procedures_defreturn'] = function() {
  // Define a procedure with a return value.
  var funcName = Blockly.Arduino.nameDB_.getName(this.getFieldValue('NAME'),
      Blockly.Names.NameType.PROCEDURE);
      console.log("function def");
      console.log(this);
      for (var i = 0 ; i < this.inputList.length ; i++){
          if (this.inputList[i].name == "RETURN"){
              console.log("yay");
          }
      }
  var branch = Blockly.Arduino.statementToCode(this, 'STACK');
  if (Blockly.Arduino.INFINITE_LOOP_TRAP) {
    branch = Blockly.Arduino.INFINITE_LOOP_TRAP.replace(/%1/g,
        '\'' + this.id + '\'') + branch;
  }
  var returnValue = Blockly.Arduino.valueToCode(this, 'RETURN',
      Blockly.Arduino.ORDER_NONE) || '';
  if (returnValue) {
    returnValue = '  return ' + returnValue + ';\n';
  }
  // HACK: also match string return type based on the premise that all strings have the "String" prefix
  var returnType
  var res = returnValue.match(/String*/);
  if (res){
    	returnType = "String";
    }else{
    	returnType = returnValue ? 'int' : 'void';
    }
  var args = [];
  for (var x = 0; x < this.arguments_.length; x++) {
    args[x] = 'int ' + Blockly.Arduino.nameDB_.getName(this.arguments_[x],
        Blockly.Names.NameType.VARIABLE);
  }
  var code = returnType + ' ' + funcName + '(' + args.join(', ') + ') {\n' +
      branch + returnValue + '}\n';
  code = Blockly.Arduino.scrub_(this, code);
  Blockly.Arduino.definitions_[funcName] = code;
  return null;
};

Blockly.Arduino.forBlock['procedures_defreturn_typed_params'] = function() {
  // Define a procedure with a return value.
  var funcName = Blockly.Arduino.nameDB_.getName(this.getFieldValue('NAME'),
      Blockly.Names.NameType.PROCEDURE);
  console.log("function def");
  console.log(this);
  for (var i = 0 ; i < this.inputList.length ; i++){
    console.log('Input list');
    console.log(this.inputList[i].name);
      if (this.inputList[i].name == "RETURN"){
          console.log("yay");
      }
  }
  var branch = Blockly.Arduino.statementToCode(this, 'STACK');
  if (Blockly.Arduino.INFINITE_LOOP_TRAP) {
    branch = Blockly.Arduino.INFINITE_LOOP_TRAP.replace(/%1/g,
        '\'' + this.id + '\'') + branch;
  }
  var returnValue = Blockly.Arduino.valueToCode(this, 'RETURN',
      Blockly.Arduino.ORDER_NONE) || '';
  if (returnValue) {
    returnValue = '  return ' + returnValue + ';\n';
  }
  // HACK: also match string return type based on the premise that all strings have the "String" prefix
  var returnType
  var res = returnValue.match(/String*/);
  if (res){
    	returnType = "String";
    }else{
    	returnType = returnValue ? 'int' : 'void';
    }
  var args = [];
  for (var x = 0; x < this.arguments_.length; x++) {
    args[x] = 'int ' + Blockly.Arduino.nameDB_.getName(this.arguments_[x],
        Blockly.Names.NameType.VARIABLE);
  }
  var code = returnType + ' ' + funcName + '(' + args.join(', ') + ') {\n' +
      branch + returnValue + '}\n';
  code = Blockly.Arduino.scrub_(this, code);
  Blockly.Arduino.definitions_[funcName] = code;
  return null;
};

// Defining a procedure without a return value uses the same generator as
// a procedure with a return value.
Blockly.Arduino.forBlock['procedures_defnoreturn'] = Blockly.Arduino.forBlock['procedures_defreturn'];

Blockly.Arduino.forBlock['procedures_callreturn'] = function() {
  // Call a procedure with a return value.
  var funcName = Blockly.Arduino.nameDB_.getName(this.getFieldValue('NAME'),
      Blockly.Names.NameType.PROCEDURE);
  var args = [];
  for (var x = 0; x < this.arguments_.length; x++) {
    args[x] = Blockly.Arduino.valueToCode(this, 'ARG' + x,
        Blockly.Arduino.ORDER_NONE) || 'null';
  }
  var code = funcName + '(' + args.join(', ') + ')';
  return [code, Blockly.Arduino.ORDER_UNARY_POSTFIX];
};

Blockly.Arduino.forBlock['procedures_callnoreturn'] = function() {
  // Call a procedure with no return value.
  var funcName = Blockly.Arduino.nameDB_.getName(this.getFieldValue('NAME'),
      Blockly.Names.NameType.PROCEDURE);
  var args = [];
  for (var x = 0; x < this.arguments_.length; x++) {
    args[x] = Blockly.Arduino.valueToCode(this, 'ARG' + x,
        Blockly.Arduino.ORDER_NONE) || 'null';
  }
  var code = funcName + '(' + args.join(', ') + ');\n';
  return code;
};

Blockly.Arduino.forBlock['procedures_ifreturn'] = function() {
  // Conditionally return value from a procedure.
  var condition = Blockly.Arduino.valueToCode(this, 'CONDITION',
      Blockly.Arduino.ORDER_NONE) || 'false';
  var code = 'if (' + condition + ') {\n';
  if (this.hasReturnValue_) {
    var value = Blockly.Arduino.valueToCode(this, 'VALUE',
        Blockly.Arduino.ORDER_NONE) || 'null';
    code += '  return ' + value + ';\n';
  } else {
    code += '  return;\n';
  }
  code += '}\n';
  return code;
};
