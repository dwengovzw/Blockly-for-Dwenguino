/* global Blockly, DwenguinoPins */
// MicroPython for the blocks of the board itself (see ../micropython.js): where a block names a
// part of the board, the program names that part's object; where it takes any pin, the function
// for a pin by its name.
'use strict';

(function () {
  const G = Blockly.MicroPython;

  G.forBlock['initdwenguino'] = function () {
    return '';
  };

  /** "setup" runs once, then "loop" again and again. An empty loop gives no `while True:`. */
  G.forBlock['setup_loop_structure'] = function (block, generator) {
    const setup = generator.blockToCode(block.getInputTargetBlock('SETUP'));
    const loop = generator.statementToCode(block, 'LOOP');
    const code = (typeof setup === 'string' ? setup : '') + (loop ? (setup ? '\n' : '') + 'while True:\n' + loop : '');
    return code || '';
  };

  /** A wait in milliseconds. Python waits in seconds; a calculated time stays in milliseconds. */
  G.wait = function (milliseconds) {
    this.addImport('time');
    return /^\d+$/.test(milliseconds) ? `time.sleep(${Number(milliseconds) / 1000})\n` : `time.sleep_ms(${milliseconds})\n`;
  };

  G.forBlock['dwenguino_delay'] = function (block, generator) {
    return generator.wait(generator.valueToCode(block, 'DELAY_TIME', generator.ORDER_NONE) || '1000');
  };

  // ---- values ----

  G.forBlock['dwenguino_pins'] = function (block, generator) {
    return [DwenguinoPins.cppName(block.getFieldValue('PIN')), generator.ORDER_ATOMIC];
  };

  G.forBlock['dwenguino_highlow'] = function (block, generator) {
    return [block.getFieldValue('BOOL') === 'HIGH' ? 'HIGH' : 'LOW', generator.ORDER_ATOMIC];
  };

  G.forBlock['dwenguino_on_off'] = function (block, generator) {
    return [block.getFieldValue('LED_ON_OFF') === 'ON' ? 'HIGH' : 'LOW', generator.ORDER_ATOMIC];
  };

  /** A pressed button reads 0 (see logic_compare for a button compared with it). */
  G.forBlock['dwenguino_pressed'] = function (block, generator) {
    return [block.getFieldValue('BOOL') === 'PRESSED' ? 'LOW' : 'HIGH', generator.ORDER_ATOMIC];
  };

  G.forBlock['dwenguino_led_pins'] = function (block, generator) {
    return ['LED' + block.getFieldValue('LED_NUMBER'), generator.ORDER_ATOMIC];
  };

  G.forBlock['dwenguino_servo_dropdown'] = function (block, generator) {
    return [block.getFieldValue('SERVO_DROPDOWN') === 'SERVO1' ? 'SERVO_1' : 'SERVO_2', generator.ORDER_ATOMIC];
  };
  G.forBlock['output_servo_dropdown'] = G.forBlock['dwenguino_servo_dropdown'];

  // ---- LEDs ----

  /** The object of one of the board's LEDs for its pin name ("LED3", "LED13"), or null. */
  function ledObject(pin) {
    const match = /^LED(\d+)$/.exec(pin);
    if (!match) {
      return null;
    }
    const number = Number(match[1]);
    return number === 13 ? 'led13' : number <= 7 ? `leds[${number}]` : null;
  }

  const setPin = function (pinInput, stateInput) {
    return function (block, generator) {
      const pin = generator.valueToCode(block, pinInput, generator.ORDER_NONE) || 'LED13';
      const state = generator.valueToCode(block, stateInput, generator.ORDER_NONE) || 'LOW';
      const led = ledObject(pin);
      if (!led) {
        return `digital_write(${pin}, ${state})\n`;
      }
      return state === 'HIGH' ? led + '.on()\n' : state === 'LOW' ? led + '.off()\n' : `${led}.set(${state})\n`;
    };
  };
  G.forBlock['dwenguino_set_led'] = setPin('LED', 'LED_STATE');
  G.forBlock['output_set_pin'] = setPin('PIN', 'PIN_STATE');
  G.forBlock['dwenguino_digital_write'] = setPin('PIN', 'NUM');

  const showLeds = function (input) {
    return function (block, generator) {
      return 'leds.show(' + (generator.valueToCode(block, input, generator.ORDER_NONE) || '0') + ')\n';
    };
  };
  G.forBlock['dwenguino_leds_reg'] = showLeds('MASK');
  G.forBlock['set_leds'] = showLeds('register value');

  // ---- pins ----

  G.forBlock['dwenguino_digital_read'] = function (block, generator) {
    return ['digital_read(' + (generator.valueToCode(block, 'PIN', generator.ORDER_NONE) || 'D0') + ')', generator.ORDER_FUNCTION_CALL];
  };

  /** Reads a pin that a button or switch pulls low: without one it reads 1. */
  G.forBlock['input_read_pin'] = function (block, generator) {
    return ['digital_read(' + (generator.valueToCode(block, 'PIN', generator.ORDER_NONE) || 'D0') + ', True)', generator.ORDER_FUNCTION_CALL];
  };

  G.forBlock['dwenguino_analog_write'] = function (block, generator) {
    const pin = generator.valueToCode(block, 'PIN', generator.ORDER_NONE) || 'D0';
    return `analog_write(${pin}, ${generator.valueToCode(block, 'VAL', generator.ORDER_NONE) || '0'})\n`;
  };

  G.forBlock['dwenguino_analog_read'] = function (block, generator) {
    return ['analog_read(' + (generator.valueToCode(block, 'PIN', generator.ORDER_NONE) || 'A0') + ')', generator.ORDER_FUNCTION_CALL];
  };

  // ---- buttons ----

  const BUTTONS = { SW_N: 'north', SW_E: 'east', SW_S: 'south', SW_W: 'west', SW_C: 'center' };

  /** A button on its own gives what its pin reads: 0 while it is pressed. */
  G.forBlock['dwenguino_digital_read_switch'] = function (block, generator) {
    return [`digital_read(${block.getFieldValue('SWITCH')})`, generator.ORDER_FUNCTION_CALL];
  };

  G.forBlock['dwenguino_wait_for_switch'] = function (block) {
    return `button.${BUTTONS[block.getFieldValue('SWITCH')] || 'center'}.wait()\n`;
  };

  // ---- sound ----

  G.forBlock['dwenguino_tone_on_pin'] = function (block, generator) {
    const pin = generator.valueToCode(block, 'PIN', generator.ORDER_NONE) || 'BUZZER';
    const frequency = generator.valueToCode(block, 'NUM', generator.ORDER_NONE) || '440';
    return pin === 'BUZZER' ? `buzzer.tone(${frequency})\n` : `tone(${pin}, ${frequency})\n`;
  };

  G.forBlock['dwenguino_no_tone_on_pin'] = function (block, generator) {
    const pin = generator.valueToCode(block, 'PIN', generator.ORDER_NONE) || 'BUZZER';
    return pin === 'BUZZER' ? 'buzzer.off()\n' : `no_tone(${pin})\n`;
  };

  // ---- display ----

  G.forBlock['dwenguino_lcd'] = function (block, generator) {
    const text = generator.valueToCode(block, 'text', generator.ORDER_NONE) || '""';
    const row = generator.valueToCode(block, 'line_number', generator.ORDER_NONE) || '0';
    const column = generator.valueToCode(block, 'character_number', generator.ORDER_NONE) || '0';
    return `lcd.print(${text}, ${row}, ${column})\n`;
  };

  G.forBlock['clear_lcd'] = function () {
    return 'lcd.clear()\n';
  };

  // ---- motors and servos ----

  G.forBlock['dc_motor'] = function (block, generator) {
    const channel = generator.valueToCode(block, 'channel', generator.ORDER_NONE) || '1';
    const speed = generator.valueToCode(block, 'speed', generator.ORDER_NONE) || '0';
    const motor = channel === '1' || channel === '2' ? 'motor' + channel : `(motor1 if ${channel} == 1 else motor2)`;
    return `${motor}.speed(${speed})\n`;
  };

  /** The servo on a pin: the board's own two by their names, another one made at the top of the program. */
  G.servo = function (pin) {
    if (pin === 'SERVO_1' || pin === 'SERVO_2') {
      return 'servo' + pin.slice(-1);
    }
    const name = /^SERVO_\d+$/.test(pin) ? 'servo' + pin.slice(6) : 'servo_' + pin.toLowerCase();
    return this.part('servo', 'Servo', [pin], name);
  };

  const servo = function (block, generator) {
    const pin = generator.valueToCode(block, 'pin', generator.ORDER_NONE) || 'SERVO_1';
    return `${generator.servo(pin)}.angle(${generator.valueToCode(block, 'angle', generator.ORDER_NONE) || '0'})\n`;
  };
  G.forBlock['dwenguino_servo'] = servo;
  G.forBlock['output_servo'] = servo;
  G.forBlock['output_servo_with_dropdown'] = servo;

  G.forBlock['dwenguino_continuous_servo'] = function (block, generator) {
    const pin = generator.valueToCode(block, 'pin', generator.ORDER_NONE) || 'SERVO_1';
    const speed = generator.valueToCode(block, 'speed', generator.ORDER_NONE) || '0';
    return `${generator.part('continuous_servo', 'ContinuousServo', [pin])}.speed(${speed})\n`;
  };

  // ---- distance ----

  G.forBlock['sonar_sensor'] = function (block, generator) {
    const trigger = generator.valueToCode(block, 'trig', generator.ORDER_NONE) || 'SONAR_1_TRIG';
    const echo = generator.valueToCode(block, 'echo', generator.ORDER_NONE) || 'SONAR_1_ECHO';
    return [generator.part('sonar', 'Sonar', [trigger, echo]) + '.distance()', generator.ORDER_FUNCTION_CALL];
  };
})();
