/* global Blockly */
/**
 * Blocks to MicroPython for the Dwenguino V3 (REFACTORING_PLAN.md A18.5): the program a pupil
 * reads in the code view and that goes to the board as main.py. It uses the `dwenguino` package
 * of the board's firmware (repository dwengo_esp32_micropython): an object per part
 * (`leds[0].on()`, `button.north.is_pressed()`), and a function for a pin by its name
 * (`digital_write(D5, HIGH)`) where a block takes any pin.
 *
 * Blockly.Python (python.js) is not this: it writes the text for the activity logs.
 *
 * A program is:
 *     from dwenguino import *      and the other imports it needs
 *     sonar = Sonar(D11, D12)      the parts connected to pins (see part())
 *     def wave(): ...              the functions
 *     ...                          "setup", then "while True:" with "loop"
 *
 * The blocks are in micropython/*.js. A block without a generator there cannot be sent to a
 * board with MicroPython: unsupportedBlocks() names them.
 */
'use strict';

Blockly.MicroPython = new Blockly.CodeGenerator('MicroPython');

(function () {
  const G = Blockly.MicroPython;

  // Operator precedence, as Blockly's own Python generator has it.
  G.ORDER_ATOMIC = 0;
  G.ORDER_COLLECTION = 1;
  G.ORDER_MEMBER = 2.1;
  G.ORDER_FUNCTION_CALL = 2.2;
  G.ORDER_EXPONENTIATION = 3;
  G.ORDER_UNARY_SIGN = 4;
  G.ORDER_BITWISE_NOT = 4;
  G.ORDER_MULTIPLICATIVE = 5;
  G.ORDER_ADDITIVE = 6;
  G.ORDER_BITWISE_SHIFT = 7;
  G.ORDER_BITWISE_AND = 8;
  G.ORDER_BITWISE_XOR = 9;
  G.ORDER_BITWISE_OR = 10;
  G.ORDER_RELATIONAL = 11;
  G.ORDER_LOGICAL_NOT = 12;
  G.ORDER_LOGICAL_AND = 13;
  G.ORDER_LOGICAL_OR = 14;
  G.ORDER_CONDITIONAL = 15;
  G.ORDER_LAMBDA = 16;
  G.ORDER_NONE = 99;

  G.INDENT = '    ';
  G.PASS = '    pass\n';

  G.addReservedWords(
    // Python's keywords and the built-in names a program may meet
    'False,None,True,and,as,assert,async,await,break,class,continue,def,del,elif,else,except,finally,for,from,' +
    'global,if,import,in,is,lambda,nonlocal,not,or,pass,raise,return,try,while,with,yield,' +
    'abs,all,any,bin,bool,bytearray,bytes,chr,dict,dir,divmod,enumerate,float,hex,id,input,int,len,list,map,max,' +
    'min,object,oct,open,ord,pow,print,range,repr,round,set,sorted,str,sum,tuple,type,zip,' +
    // the modules a program imports, and the names of the dwenguino package
    'time,random,math,machine,dwenguino,lcd,leds,led13,button,buzzer,motor1,motor2,servo1,servo2,' +
    'Button,Buttons,Buzzer,ContinuousServo,Led,Leds,Motor,Servo,LedMatrix,LightSensor,PirSensor,RgbLed,Sonar,' +
    'SoundSensor,TouchSensor,HIGH,LOW,analog_read,analog_write,digital_read,digital_write,no_tone,tone,' +
    // the helper a block may add, and the names part() gives
    'map_value,sonar,sound_sensor,pir_sensor,touch_sensor,light_sensor,rgb_led,led_matrix,servo,continuous_servo'
  );

  /** An input the block does not have gives no code (old programs), as in the other generators. */
  G.valueToCode = function (block, name, outerOrder) {
    if (!block.getInput(name)) {
      return '';
    }
    return Blockly.CodeGenerator.prototype.valueToCode.call(this, block, name, outerOrder);
  };

  G.statementToCode = function (block, name) {
    if (!block.getInput(name)) {
      return '';
    }
    return Blockly.CodeGenerator.prototype.statementToCode.call(this, block, name);
  };

  /** The code of a statement input, or `pass` when it is empty: Python needs a line there. */
  G.branch = function (block, name) {
    return this.statementToCode(block, name) || this.PASS;
  };

  G.init = function (workspace) {
    Blockly.CodeGenerator.prototype.init.call(this, workspace);
    this.imports_ = Object.create(null);
    this.parts_ = Object.create(null); // key -> { name, line }
    this.partNames_ = Object.create(null); // kind -> how many
    this.definitions_ = Object.create(null); // functions and helpers
    if (!this.nameDB_) {
      this.nameDB_ = new Blockly.Names(this.RESERVED_WORDS_);
    } else {
      this.nameDB_.reset();
    }
    this.nameDB_.setVariableMap(workspace.getVariableMap());
    this.isInitialized = true;
  };

  /** `import <module>` at the top of the program. */
  G.addImport = function (module) {
    this.imports_[module] = 'import ' + module;
  };

  /** True for a pin's name or a number: what may stand in a line at the top of the program. */
  G.isConstant = function (code) {
    return /^[A-Z][A-Z0-9_]*$/.test(code) || /^\d+$/.test(code);
  };

  /**
   * The object of a part that is connected to pins, e.g. part('sonar', 'Sonar', ['D11', 'D12']).
   * With pins by name it is made once, at the top of the program, and this gives its name
   * ("sonar", and "sonar2" for a second one on other pins). With a pin from a variable or a
   * calculation it cannot be made before the program runs: this then gives the call that makes it.
   */
  G.part = function (kind, className, args, ownName) {
    const call = className + '(' + args.join(', ') + ')';
    if (!args.every((arg) => this.isConstant(arg))) {
      return call;
    }
    const key = kind + ' ' + args.join(' ');
    if (!this.parts_[key]) {
      const count = (this.partNames_[kind] = (this.partNames_[kind] || 0) + 1);
      const name = ownName || (count === 1 ? kind : kind + count);
      this.parts_[key] = { name, line: name + ' = ' + call };
    }
    return this.parts_[key].name;
  };

  G.finish = function (code) {
    const imports = ['from dwenguino import *'].concat(Object.keys(this.imports_).sort().map((key) => this.imports_[key]));
    const parts = Object.keys(this.parts_).map((key) => this.parts_[key].line);
    const definitions = Object.keys(this.definitions_).map((key) => this.definitions_[key].replace(/\n+$/, ''));
    const sections = [imports.join('\n')];
    if (parts.length) {
      sections.push(parts.join('\n'));
    }
    definitions.forEach((definition) => sections.push('\n' + definition + '\n'));
    code = code.replace(/^\n+/, '').replace(/\s+$/, '');
    if (code) {
      sections.push(code);
    }
    this.isInitialized = false;
    this.nameDB_.reset();
    return sections.join('\n\n').replace(/\n{4,}/g, '\n\n\n') + '\n';
  };

  /** A value block on its own is a line of its own. */
  G.scrubNakedValue = function (line) {
    return line + '\n';
  };

  /** A text as a Python string. */
  G.quote_ = function (text) {
    return '"' + String(text).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/"/g, '\\"') + '"';
  };

  /** The block's comment above its code, and the blocks that follow it. */
  G.scrub_ = function (block, code, thisOnly) {
    let comment = '';
    if (!block.outputConnection || !block.outputConnection.targetConnection) {
      const text = block.getCommentText();
      if (text) {
        comment = this.prefixLines(text + '\n', '# ');
      }
    }
    const next = block.nextConnection && block.nextConnection.targetBlock();
    return comment + code + (thisOnly ? '' : this.blockToCode(next));
  };

  /** A variable's name in the program. */
  G.variableName = function (block, field) {
    return this.nameDB_.getName(block.getFieldValue(field || 'VAR'), Blockly.Names.NameType.VARIABLE);
  };

  /**
   * The program is what is in "setup" and "loop", and the functions. Blocks that lie loose in
   * the workspace are left out: in Python they would run before the program.
   */
  G.workspaceToCode = function (workspace) {
    workspace = workspace || Blockly.getMainWorkspace();
    this.init(workspace);
    const code = [];
    for (const block of workspace.getTopBlocks(true)) {
      if (block.type !== 'setup_loop_structure' && !/^procedures_def/.test(block.type)) {
        continue;
      }
      let line = this.blockToCode(block);
      if (Array.isArray(line)) {
        line = line[0];
      }
      if (line) {
        code.push(line);
      }
    }
    return this.finish(code.join('\n'));
  };

  /**
   * The types of the blocks in the program that have no MicroPython (each once): such a program
   * cannot be sent to the board. The blocks workspaceToCode leaves out do not count.
   */
  G.unsupportedBlocks = function (workspace) {
    workspace = workspace || Blockly.getMainWorkspace();
    const types = [];
    for (const top of workspace.getTopBlocks(true)) {
      if (top.type !== 'setup_loop_structure' && !/^procedures_def/.test(top.type)) {
        continue;
      }
      for (const block of top.getDescendants(true)) {
        if (block.isEnabled() && !block.isInsertionMarker() && typeof this.forBlock[block.type] !== 'function' && !types.includes(block.type)) {
          types.push(block.type);
        }
      }
    }
    return types;
  };
})();
