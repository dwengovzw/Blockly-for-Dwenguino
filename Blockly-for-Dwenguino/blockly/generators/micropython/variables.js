/* global Blockly */
// MicroPython for the variable and function blocks (see ../micropython.js).
'use strict';

(function () {
  const G = Blockly.MicroPython;

  const get = function (block, generator) {
    return [generator.variableName(block), generator.ORDER_ATOMIC];
  };
  ['variables_get', 'variables_get_int', 'variables_get_string', 'variables_get_dynamic'].forEach((type) => { G.forBlock[type] = get; });

  /** Python has no types to declare: a variable is made by giving it a value. */
  const set = function (block, generator) {
    const text = block.type === 'variables_declare_set_string';
    const value = generator.valueToCode(block, 'VALUE', generator.ORDER_NONE) || (text ? '""' : '0');
    return generator.variableName(block) + ' = ' + value + '\n';
  };
  const SETTERS = ['variables_set', 'variables_set_int', 'variables_set_dynamic', 'variables_declare_set', 'variables_declare_set_int',
    'variables_declare_set_string', 'variables_declare_set_with_type'];
  SETTERS.forEach((type) => { G.forBlock[type] = set; });

  const declare = function (block, generator) {
    return generator.variableName(block) + ' = ' + (/string/i.test(block.getFieldValue('TYPE') || '') ? '""' : '0') + '\n';
  };
  G.forBlock['variables_declare'] = declare;
  G.forBlock['variables_declare_global'] = declare;

  /** The blocks that give a variable a value: a function that holds one must say `global`. */
  const ASSIGNING = SETTERS.concat(['variables_declare', 'variables_declare_global', 'math_change']);

  /** The names of a function's parameters. */
  function parameters(block, generator) {
    const names = typeof block.getVars === 'function' ? block.getVars() : block.arguments_ || [];
    return names.map((name) => generator.nameDB_.getName(name, Blockly.Names.NameType.VARIABLE));
  }

  const define = function (block, generator) {
    const name = generator.nameDB_.getName(block.getFieldValue('NAME'), Blockly.Names.NameType.PROCEDURE);
    const args = parameters(block, generator);
    // The variables the function changes are the program's own, not new ones inside the function.
    const changed = [];
    for (const inner of block.getDescendants(true)) {
      if (ASSIGNING.includes(inner.type) && inner.getField('VAR')) {
        const variable = generator.variableName(inner);
        if (!args.includes(variable) && !changed.includes(variable)) {
          changed.push(variable);
        }
      }
    }
    let body = changed.length ? generator.INDENT + 'global ' + changed.join(', ') + '\n' : '';
    body += generator.statementToCode(block, 'STACK');
    const result = generator.valueToCode(block, 'RETURN', generator.ORDER_NONE);
    if (result) {
      body += generator.INDENT + 'return ' + result + '\n';
    }
    let code = `def ${name}(${args.join(', ')}):\n` + (body || generator.PASS);
    code = generator.scrub_(block, code, true);
    generator.definitions_['function ' + name] = code;
    return null;
  };
  ['procedures_defreturn', 'procedures_defnoreturn', 'procedures_defreturn_typed_params', 'procedures_defnoreturn_typed_params']
    .forEach((type) => { G.forBlock[type] = define; });

  function call(block, generator) {
    const name = generator.nameDB_.getName(block.getFieldValue('NAME'), Blockly.Names.NameType.PROCEDURE);
    const args = [];
    for (let i = 0; block.getInput('ARG' + i); i++) {
      args.push(generator.valueToCode(block, 'ARG' + i, generator.ORDER_NONE) || 'None');
    }
    return `${name}(${args.join(', ')})`;
  }

  G.forBlock['procedures_callreturn'] = function (block, generator) {
    return [call(block, generator), generator.ORDER_FUNCTION_CALL];
  };

  G.forBlock['procedures_callnoreturn'] = function (block, generator) {
    return call(block, generator) + '\n';
  };

  G.forBlock['procedures_ifreturn'] = function (block, generator) {
    const condition = generator.valueToCode(block, 'CONDITION', generator.ORDER_NONE) || 'False';
    const value = block.hasReturnValue_ ? generator.valueToCode(block, 'VALUE', generator.ORDER_NONE) || 'None' : '';
    return `if ${condition}:\n${generator.INDENT}return${value ? ' ' + value : ''}\n`;
  };
})();
