/* global Blockly */
// MicroPython for the text and comment blocks (see ../micropython.js).
'use strict';

(function () {
  const G = Blockly.MicroPython;

  G.forBlock['text'] = function (block, generator) {
    return [generator.quote_(block.getFieldValue('TEXT')), generator.ORDER_ATOMIC];
  };

  G.forBlock['char'] = function (block, generator) {
    return [generator.quote_(block.getFieldValue('CHAR')), generator.ORDER_ATOMIC];
  };

  /** Texts and numbers after each other: a number becomes text first. */
  G.forBlock['text_join'] = function (block, generator) {
    const parts = [];
    for (let i = 0; block.getInput('ADD' + i); i++) {
      const child = block.getInputTargetBlock('ADD' + i);
      if (!child) {
        continue;
      }
      const code = generator.valueToCode(block, 'ADD' + i, generator.ORDER_NONE);
      parts.push(child.type === 'text' || child.type === 'text_join' ? code : `str(${code})`);
    }
    if (parts.length === 0) {
      return ['""', generator.ORDER_ATOMIC];
    }
    return parts.length === 1 ? [parts[0], generator.ORDER_FUNCTION_CALL] : [parts.join(' + '), generator.ORDER_ADDITIVE];
  };

  G.forBlock['line_comment'] = function (block, generator) {
    return generator.prefixLines(String(block.getFieldValue('TEXT') || '') + '\n', '# ');
  };
})();
