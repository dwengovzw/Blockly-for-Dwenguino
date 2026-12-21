/* global Blockly */
// MicroPython for the loop blocks (see ../micropython.js).
'use strict';

(function () {
  const G = Blockly.MicroPython;

  /** A whole number written as one, e.g. "10" or "-3"; null for anything else. */
  function wholeNumber(code) {
    return /^-?\d+$/.test(code) ? Number(code) : null;
  }

  G.forBlock['controls_for'] = function (block, generator) {
    const variable = generator.variableName(block);
    const from = generator.valueToCode(block, 'FROM', generator.ORDER_NONE) || '0';
    const to = generator.valueToCode(block, 'TO', generator.ORDER_NONE) || '0';
    const by = generator.valueToCode(block, 'BY', generator.ORDER_NONE) || '1';
    const [a, b, step] = [wholeNumber(from), wholeNumber(to), wholeNumber(by)];
    let range;
    if (a !== null && b !== null && step !== null && step !== 0) {
      // Numbers: the loop counts to the end and includes it, down when the end is lower (as the C++ does).
      const up = b >= a;
      const size = Math.abs(step);
      const end = up ? b + 1 : b - 1;
      range = up && size === 1 ? (a === 0 ? `range(${end})` : `range(${a}, ${end})`) : `range(${a}, ${end}, ${up ? size : -size})`;
    } else {
      // Not all numbers: counts up, and includes the end.
      const end = wholeNumber(to) !== null ? String(wholeNumber(to) + 1) : generator.valueToCode(block, 'TO', generator.ORDER_ADDITIVE) + ' + 1';
      range = by === '1' ? `range(${from}, ${end})` : `range(${from}, ${end}, ${by})`;
    }
    return `for ${variable} in ${range}:\n` + generator.branch(block, 'DO');
  };

  G.forBlock['controls_whileUntil'] = function (block, generator) {
    const until = block.getFieldValue('MODE') === 'UNTIL';
    let condition = generator.valueToCode(block, 'BOOL', until ? generator.ORDER_LOGICAL_NOT : generator.ORDER_NONE) || 'False';
    if (until) {
      condition = 'not ' + condition;
    }
    return 'while ' + condition + ':\n' + generator.branch(block, 'DO');
  };

  G.forBlock['dwenguino_controls_while'] = function (block, generator) {
    const condition = generator.valueToCode(block, 'CONDITION', generator.ORDER_NONE) || 'False';
    return 'while ' + condition + ':\n' + generator.branch(block, 'LOOPED_CODE');
  };

  G.forBlock['controls_repeat_ext'] = function (block, generator) {
    const times = block.getField('TIMES') ? String(Number(block.getFieldValue('TIMES'))) : generator.valueToCode(block, 'TIMES', generator.ORDER_NONE) || '0';
    const counter = generator.nameDB_.getDistinctName('count', Blockly.Names.NameType.VARIABLE);
    return `for ${counter} in range(${times}):\n` + generator.branch(block, 'DO');
  };
  G.forBlock['controls_repeat'] = G.forBlock['controls_repeat_ext'];

  G.forBlock['controls_flow_statements'] = function (block) {
    return block.getFieldValue('FLOW') === 'CONTINUE' ? 'continue\n' : 'break\n';
  };
})();
