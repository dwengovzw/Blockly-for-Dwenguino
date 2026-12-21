/* global Blockly */
// MicroPython for the parts of the social robot kit (see ../micropython.js). A sensor gives what
// its pin reads (1 or 0), as the C++ does.
'use strict';

(function () {
  const G = Blockly.MicroPython;

  // ---- sensors ----

  const sensor = function (kind, className, input) {
    return function (block, generator) {
      const pin = generator.valueToCode(block, input, generator.ORDER_NONE);
      if (!pin) {
        return ['0', generator.ORDER_ATOMIC];
      }
      return [generator.part(kind, className, [pin]) + '.read()', generator.ORDER_FUNCTION_CALL];
    };
  };
  G.forBlock['input_sound_sensor'] = sensor('sound_sensor', 'SoundSensor', 'pin');
  G.forBlock['input_pir_sensor'] = sensor('pir_sensor', 'PirSensor', 'trig');
  G.forBlock['input_touch_sensor'] = sensor('touch_sensor', 'TouchSensor', 'pin');
  G.forBlock['input_light_sensor'] = sensor('light_sensor', 'LightSensor', 'pin');

  /** A button on a pin gives what the pin reads: 0 while it is pressed (see logic_compare). */
  G.forBlock['input_button'] = function (block, generator) {
    const pin = generator.valueToCode(block, 'pin', generator.ORDER_NONE) || 'D0';
    return [`digital_read(${pin}, True)`, generator.ORDER_FUNCTION_CALL];
  };

  // ---- RGB LED ----

  function rgbLed(block, generator) {
    const pins = ['pin_red', 'pin_green', 'pin_blue'].map((name, i) => generator.valueToCode(block, name, generator.ORDER_NONE) || ['RGB_1_R', 'RGB_1_G', 'RGB_1_B'][i]);
    return generator.part('rgb_led', 'RgbLed', pins);
  }

  /** A colour is its red, green and blue, each 0 to 255: the three values of `color()`. */
  G.forBlock['output_rgb_color'] = function (block, generator) {
    const parts = ['RED', 'GREEN', 'BLUE'].map((name) => String(Number(block.getFieldValue(name)) || 0));
    return [parts.join(', '), generator.ORDER_NONE];
  };

  G.forBlock['output_rgb_color_with_numbers'] = function (block, generator) {
    const parts = ['RED', 'GREEN', 'BLUE'].map((name) => generator.valueToCode(block, name, generator.ORDER_NONE) || '0');
    return [parts.join(', '), generator.ORDER_NONE];
  };

  G.forBlock['output_rgbled'] = function (block, generator) {
    const color = block.getInputTargetBlock('color') ? generator.valueToCode(block, 'color', generator.ORDER_NONE) : '';
    return `${rgbLed(block, generator)}.color(${color || '0, 0, 0'})\n`;
  };

  G.forBlock['output_rgbled_off'] = function (block, generator) {
    return rgbLed(block, generator) + '.off()\n';
  };

  // ---- LED matrix ----

  function matrix(generator) {
    return generator.part('led_matrix', 'LedMatrix', []);
  }

  /** Eight rows of a picture, the left LED first, as a list of numbers written in ones and zeros. */
  function rows(lit) {
    const numbers = [];
    for (let row = 0; row < 8; row++) {
      let bits = '';
      for (let column = 0; column < 8; column++) {
        bits += lit(column, row) ? '1' : '0';
      }
      numbers.push('0b' + bits);
    }
    return '[' + numbers.join(', ') + ']';
  }

  G.forBlock['output_show_ledmatrix_image'] = function (block, generator) {
    const picture = rows((column, row) => block.getFieldValue('LED' + column + row) === 'TRUE');
    return `${matrix(generator)}.show(${block.getFieldValue('NUMBERDISPLAY')}, ${picture})\n`;
  };

  // The eyes of the kit, each as eight columns (the same numbers as the C++ generator has).
  const EYES = {
    0: [0, 126, 129, 177, 177, 129, 126, 0], 1: [0, 124, 130, 178, 178, 130, 124, 0], 2: [0, 120, 132, 180, 180, 132, 120, 0],
    3: [0, 48, 72, 120, 120, 72, 48, 0], 4: [0, 32, 80, 112, 112, 80, 32, 0], 5: [0, 32, 96, 96, 96, 96, 32, 0],
    6: [0, 126, 129, 129, 177, 177, 126, 0], 7: [0, 0, 126, 129, 129, 177, 177, 126], 8: [0, 126, 177, 177, 129, 129, 126, 0],
    9: [126, 177, 177, 129, 129, 126, 0, 0], 11: [0, 126, 129, 153, 153, 129, 126, 0], 12: [0, 126, 129, 141, 141, 129, 126, 0],
    13: [0, 126, 129, 135, 135, 129, 126, 0], 14: [0, 126, 129, 225, 225, 129, 126, 0], 15: [0, 126, 129, 193, 193, 129, 126, 0],
    16: [0, 124, 130, 194, 194, 130, 124, 0], 17: [0, 124, 130, 177, 177, 129, 126, 0], 18: [0, 120, 132, 178, 177, 129, 126, 0],
    19: [0, 112, 136, 164, 178, 129, 126, 0], 20: [0, 96, 144, 168, 180, 130, 127, 0], 22: [0, 126, 129, 177, 177, 130, 124, 0],
    23: [0, 126, 129, 177, 178, 132, 120, 0], 24: [0, 126, 129, 178, 164, 136, 112, 0], 25: [0, 127, 130, 180, 168, 144, 96, 0],
    27: [0, 62, 65, 153, 153, 130, 124, 0], 28: [0, 30, 33, 89, 154, 132, 120, 0], 29: [0, 14, 17, 41, 90, 132, 120, 0],
    32: [0, 124, 130, 153, 153, 65, 62, 0], 33: [0, 120, 132, 154, 89, 33, 30, 0], 34: [0, 120, 132, 90, 41, 17, 14, 0],
    37: [0, 124, 194, 177, 177, 193, 126, 0], 38: [0, 56, 68, 178, 177, 66, 60, 0], 39: [0, 126, 193, 177, 177, 194, 124, 0],
    40: [0, 60, 66, 177, 178, 68, 56, 0], 41: [0, 126, 129, 129, 129, 189, 126, 0], 42: [0, 126, 129, 129, 189, 129, 126, 0],
    43: [0, 126, 129, 189, 129, 129, 126, 0], 44: [0, 126, 189, 129, 129, 129, 126, 0], 46: [0, 126, 129, 131, 131, 129, 126, 0],
    47: [0, 126, 129, 133, 133, 129, 126, 0], 48: [0, 126, 129, 137, 137, 129, 126, 0], 49: [0, 126, 129, 145, 145, 129, 126, 0],
    50: [0, 126, 129, 161, 161, 129, 126, 0], 51: [0, 126, 129, 193, 193, 129, 126, 0], 52: [0, 126, 137, 157, 137, 129, 126, 0],
    53: [0, 126, 129, 145, 185, 145, 126, 0], 54: [0, 60, 66, 114, 114, 66, 60, 0], 55: [0, 56, 68, 116, 116, 68, 56, 0],
    56: [0, 48, 72, 120, 120, 72, 48, 0], 57: [0, 32, 80, 112, 112, 80, 32, 0],
  };

  G.forBlock['output_show_ledmatrix_eye_pattern'] = function (block, generator) {
    const eye = EYES[parseInt(block.getFieldValue('EYEPATTERN'), 10)] || EYES[0];
    // Row i of the picture is bit i (the highest first) of each column, the last column on the left.
    const picture = rows((column, row) => ((eye[7 - column] >> (7 - row)) & 1) === 1);
    return `${matrix(generator)}.show(${block.getFieldValue('NUMBERDISPLAY')}, ${picture})\n`;
  };

  G.forBlock['output_clear_ledmatrix_segment'] = function (block, generator) {
    return `${matrix(generator)}.clear(${block.getFieldValue('NUMBERDISPLAY')})\n`;
  };

  G.forBlock['output_clear_ledmatrix'] = function (block, generator) {
    return matrix(generator) + '.clear()\n';
  };

  // ---- arms and eyes: two servos that move together ----

  /** Both servos to their angles; with a second pair of angles, there after a second and a second's wait. */
  const pair = function (rightInput, leftInput, angles, then) {
    return function (block, generator) {
      const right = generator.servo(generator.valueToCode(block, rightInput, generator.ORDER_NONE) || 'SERVO_1');
      const left = generator.servo(generator.valueToCode(block, leftInput, generator.ORDER_NONE) || 'SERVO_2');
      let code = `${right}.angle(${angles[0]})\n${left}.angle(${angles[1]})\n`;
      if (then) {
        code += generator.wait('1000') + `${right}.angle(${then[0]})\n${left}.angle(${then[1]})\n` + generator.wait('1000');
      }
      return code;
    };
  };
  G.forBlock['output_arms_down'] = pair('servo_right_hand1', 'servo_left_hand1', [0, 0]);
  G.forBlock['output_arms_up'] = pair('servo_right_hand2', 'servo_left_hand2', [180, 180]);
  G.forBlock['output_wave_arms'] = pair('servo_right_hand', 'servo_left_hand', [0, 180], [180, 0]);
  G.forBlock['output_eyes_left'] = pair('servo_right_eye', 'servo_left_eye', [0, 0]);
  G.forBlock['output_eyes_right'] = pair('servo_right_eye1', 'servo_left_eye1', [120, 120]);
})();
