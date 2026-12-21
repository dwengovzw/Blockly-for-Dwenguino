/* global Blockly */
// MicroPython for the number blocks (see ../micropython.js).
'use strict';

(function () {
  const G = Blockly.MicroPython;

  G.forBlock['math_number'] = function (block, generator) {
    const number = Number(block.getFieldValue('NUM'));
    return [String(number), number < 0 ? generator.ORDER_UNARY_SIGN : generator.ORDER_ATOMIC];
  };

  G.forBlock['math_arithmetic'] = function (block, generator) {
    // "/" is "//": the numbers of a block program are whole numbers, as on the boards with C++,
    // and a part such as a wait or a LED pattern does not take 2.5.
    const OPERATORS = {
      ADD: [' + ', generator.ORDER_ADDITIVE],
      MINUS: [' - ', generator.ORDER_ADDITIVE],
      MULTIPLY: [' * ', generator.ORDER_MULTIPLICATIVE],
      DIVIDE: [' // ', generator.ORDER_MULTIPLICATIVE],
      SHIFT_LEFT: [' << ', generator.ORDER_BITWISE_SHIFT],
      SHIFT_RIGHT: [' >> ', generator.ORDER_BITWISE_SHIFT],
      POWER: [' ** ', generator.ORDER_EXPONENTIATION],
    };
    const [operator, order] = OPERATORS[block.getFieldValue('OP')] || OPERATORS.ADD;
    const a = generator.valueToCode(block, 'A', order) || '0';
    const b = generator.valueToCode(block, 'B', order) || '0';
    return [a + operator + b, order];
  };

  G.forBlock['math_modulo'] = function (block, generator) {
    const a = generator.valueToCode(block, 'DIVIDEND', generator.ORDER_MULTIPLICATIVE) || '0';
    const b = generator.valueToCode(block, 'DIVISOR', generator.ORDER_MULTIPLICATIVE) || '1';
    return [a + ' % ' + b, generator.ORDER_MULTIPLICATIVE];
  };

  G.forBlock['math_random_int'] = function (block, generator) {
    generator.addImport('random');
    const from = generator.valueToCode(block, 'FROM', generator.ORDER_NONE) || '0';
    const to = generator.valueToCode(block, 'TO', generator.ORDER_NONE) || '0';
    return [`random.randint(${from}, ${to})`, generator.ORDER_FUNCTION_CALL];
  };

  G.forBlock['random_seed'] = function (block, generator) {
    generator.addImport('random');
    return 'random.seed(' + (generator.valueToCode(block, 'SEED', generator.ORDER_NONE) || '0') + ')\n';
  };

  /**
   * The number field of most blocks: a number as it is typed, also in ones and zeros ("0b01010101",
   * for the LEDs) or as hexadecimal. Anything else is 0.
   */
  G.forBlock['char_type'] = function (block, generator) {
    const text = String(block.getFieldValue('BITMASK') || '').trim();
    if (/^0b[01]+$/i.test(text) || /^0x[0-9a-f]+$/i.test(text)) {
      return [text.slice(0, 2).toLowerCase() + text.slice(2), generator.ORDER_ATOMIC];
    }
    const number = /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : 0; // "010" is 10, not a Python error
    return [String(number), number < 0 ? generator.ORDER_UNARY_SIGN : generator.ORDER_ATOMIC];
  };

  G.forBlock['math_change'] = function (block, generator) {
    const delta = generator.valueToCode(block, 'DELTA', generator.ORDER_ADDITIVE) || '0';
    return generator.variableName(block) + ' += ' + delta + '\n';
  };

  G.forBlock['math_round'] = function (block, generator) {
    const value = generator.valueToCode(block, 'NUM', generator.ORDER_NONE) || '0';
    const kind = block.getFieldValue('OP');
    if (kind === 'ROUND') {
      return [`round(${value})`, generator.ORDER_FUNCTION_CALL];
    }
    generator.addImport('math');
    return [`math.${kind === 'ROUNDUP' ? 'ceil' : 'floor'}(${value})`, generator.ORDER_FUNCTION_CALL];
  };

  G.forBlock['math_constrain'] = function (block, generator) {
    const value = generator.valueToCode(block, 'VALUE', generator.ORDER_NONE) || '0';
    const low = generator.valueToCode(block, 'LOW', generator.ORDER_NONE) || '0';
    const high = generator.valueToCode(block, 'HIGH', generator.ORDER_NONE) || '0';
    return [`min(max(${value}, ${low}), ${high})`, generator.ORDER_FUNCTION_CALL];
  };

  /** A value from one range of numbers to another, as Arduino's map(). */
  G.forBlock['math_map'] = function (block, generator) {
    generator.definitions_['map_value'] =
      'def map_value(value, from_low, from_high, to_low, to_high):\n' +
      '    return (value - from_low) * (to_high - to_low) // (from_high - from_low) + to_low\n';
    const args = ['VALUE', 'FROM_LOW', 'FROM_HIGH', 'TO_LOW', 'TO_HIGH'].map((name) => generator.valueToCode(block, name, generator.ORDER_NONE) || '0');
    return [`map_value(${args.join(', ')})`, generator.ORDER_FUNCTION_CALL];
  };
})();
