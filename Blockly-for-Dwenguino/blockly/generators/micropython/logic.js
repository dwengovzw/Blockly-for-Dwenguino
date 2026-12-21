/* global Blockly */
// MicroPython for the logic blocks (see ../micropython.js).
'use strict';

(function () {
  const G = Blockly.MicroPython;

  G.forBlock['controls_if'] = function (block, generator) {
    let n = 0;
    let code = '';
    do {
      const condition = generator.valueToCode(block, 'IF' + n, generator.ORDER_NONE) || 'False';
      code += (n === 0 ? 'if ' : 'elif ') + condition + ':\n' + generator.branch(block, 'DO' + n);
      n++;
    } while (block.getInput('IF' + n));
    if (block.getInput('ELSE')) {
      code += 'else:\n' + generator.branch(block, 'ELSE');
    }
    return code;
  };

  const BUTTONS = { SW_N: 'north', SW_E: 'east', SW_S: 'south', SW_W: 'west', SW_C: 'center' };

  /**
   * "button north = pressed" reads a button and compares it with 0, as the C++ does. In Python
   * that is a question to the button: `button.north.is_pressed()`. Gives null when the two
   * blocks are not a button and "pressed".
   */
  function buttonQuestion(generator, block) {
    const sides = [block.getInputTargetBlock('A'), block.getInputTargetBlock('B')];
    const pressed = sides.find((side) => side && side.type === 'dwenguino_pressed');
    const read = sides.find((side) => side && side !== pressed);
    const operator = block.getFieldValue('OP');
    if (!pressed || !read || (operator !== 'EQ' && operator !== 'NEQ')) {
      return null;
    }
    let question;
    if (read.type === 'dwenguino_digital_read_switch' && BUTTONS[read.getFieldValue('SWITCH')]) {
      question = 'button.' + BUTTONS[read.getFieldValue('SWITCH')] + '.is_pressed()';
    } else if (read.type === 'input_button') {
      const pin = generator.valueToCode(read, 'pin', generator.ORDER_NONE);
      if (!pin) {
        return null;
      }
      question = generator.part('button', 'Button', [pin]) + '.is_pressed()';
    } else {
      return null;
    }
    const yes = (pressed.getFieldValue('BOOL') === 'PRESSED') === (operator === 'EQ');
    return yes ? [question, generator.ORDER_FUNCTION_CALL] : ['not ' + question, generator.ORDER_LOGICAL_NOT];
  }

  G.forBlock['logic_compare'] = function (block, generator) {
    const question = buttonQuestion(generator, block);
    if (question) {
      return question;
    }
    const OPERATORS = { EQ: '==', NEQ: '!=', LT: '<', LTE: '<=', GT: '>', GTE: '>=' };
    const operator = OPERATORS[block.getFieldValue('OP')] || '==';
    const a = generator.valueToCode(block, 'A', generator.ORDER_RELATIONAL) || '0';
    const b = generator.valueToCode(block, 'B', generator.ORDER_RELATIONAL) || '0';
    return [a + ' ' + operator + ' ' + b, generator.ORDER_RELATIONAL];
  };

  G.forBlock['logic_operation'] = function (block, generator) {
    const and = block.getFieldValue('OP') === 'AND';
    const order = and ? generator.ORDER_LOGICAL_AND : generator.ORDER_LOGICAL_OR;
    const a = generator.valueToCode(block, 'A', order) || 'False';
    const b = generator.valueToCode(block, 'B', order) || 'False';
    return [a + (and ? ' and ' : ' or ') + b, order];
  };

  G.forBlock['logic_negate'] = function (block, generator) {
    const value = generator.valueToCode(block, 'BOOL', generator.ORDER_LOGICAL_NOT) || 'True';
    return ['not ' + value, generator.ORDER_LOGICAL_NOT];
  };

  G.forBlock['logic_boolean'] = function (block, generator) {
    return [block.getFieldValue('BOOL') === 'TRUE' ? 'True' : 'False', generator.ORDER_ATOMIC];
  };

  G.forBlock['logic_null'] = function (block, generator) {
    return ['None', generator.ORDER_ATOMIC];
  };
})();
