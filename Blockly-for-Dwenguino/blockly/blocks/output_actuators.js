/**
 * @license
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
 * @fileoverview Dwenguino output blocks for Blockly.
 * @author zimcke.vandestaey@ugent.be
 */
 'use strict';

 goog.provide('Blockly.Blocks.output');
 goog.require('Blockly.Blocks');
 Blockly.Blocks.output.HUE = 315;
 var ledmatrixDropdown = [
   ["1", "0"],
   ["2", "1"],
   ["3", "2"],
   ["4", "3"]
 ];
 let eyePatternDropdown = [
   [DwengoUI.t('ledmatrix.restPosition'),'0'],
   [DwengoUI.t('ledmatrix.blink1'),'1'],
   [DwengoUI.t('ledmatrix.blink2'),'2'],
   [DwengoUI.t('ledmatrix.blink3'),'3'],
   [DwengoUI.t('ledmatrix.blink4'),'4'],
   [DwengoUI.t('ledmatrix.blink5'),'5'],
   [DwengoUI.t('ledmatrix.right1'),'6'],
   [DwengoUI.t('ledmatrix.right2'),'7'],
   [DwengoUI.t('ledmatrix.left1'),'8'],
   [DwengoUI.t('ledmatrix.left2'),'9'],
   [DwengoUI.t('ledmatrix.up1'),'11'],
   [DwengoUI.t('ledmatrix.up2'),'12'],
   [DwengoUI.t('ledmatrix.up3'),'13'],
   [DwengoUI.t('ledmatrix.down1'),'14'],
   [DwengoUI.t('ledmatrix.down2'),'15'],
   [DwengoUI.t('ledmatrix.down3'),'16'],
   [DwengoUI.t('ledmatrix.angryLeft1'),'17'],
   [DwengoUI.t('ledmatrix.angryLeft2'),'18'],
   [DwengoUI.t('ledmatrix.angryLeft3'),'19'],
   [DwengoUI.t('ledmatrix.angryLeft4'),'20'],
   [DwengoUI.t('ledmatrix.angryRight1'),'22'],
   [DwengoUI.t('ledmatrix.angryRight2'),'23'],
   [DwengoUI.t('ledmatrix.angryRight3'),'24'],
   [DwengoUI.t('ledmatrix.angryRight4'),'25'],
   [DwengoUI.t('ledmatrix.sadLeft1'),'27'],
   [DwengoUI.t('ledmatrix.sadLeft2'),'28'],
   [DwengoUI.t('ledmatrix.sadLeft3'),'29'],
   [DwengoUI.t('ledmatrix.sadRight1'),'32'],
   [DwengoUI.t('ledmatrix.sadRight2'),'33'],
   [DwengoUI.t('ledmatrix.sadRight3'),'34'],
   [DwengoUI.t('ledmatrix.evilLeft1'),'37'],
   [DwengoUI.t('ledmatrix.evilLeft2'),'38'],
   [DwengoUI.t('ledmatrix.evilRight1'),'39'],
   [DwengoUI.t('ledmatrix.evilRight2'),'40'],
   [DwengoUI.t('ledmatrix.scanHorizontal1'),'41'],
   [DwengoUI.t('ledmatrix.scanHorizontal2'),'42'],
   [DwengoUI.t('ledmatrix.scanHorizontal3'),'43'],
   [DwengoUI.t('ledmatrix.scanHorizontal4'),'44'],
   [DwengoUI.t('ledmatrix.scanVertical1'),'46'],
   [DwengoUI.t('ledmatrix.scanVertical2'),'47'],
   [DwengoUI.t('ledmatrix.scanVertical3'),'48'],
   [DwengoUI.t('ledmatrix.scanVertical4'),'49'],
   [DwengoUI.t('ledmatrix.scanVertical5'),'50'],
   [DwengoUI.t('ledmatrix.scanVertical6'),'51'],
   [DwengoUI.t('ledmatrix.rip1'),'52'],
   [DwengoUI.t('ledmatrix.rip2'),'53'],
   [DwengoUI.t('ledmatrix.peering1'),'54'],
   [DwengoUI.t('ledmatrix.peering2'),'55'],
   [DwengoUI.t('ledmatrix.peering3'),'56'],
   [DwengoUI.t('ledmatrix.peering4'),'57']
 ];

Blockly.Blocks['output_show_ledmatrix_image'] = {
  init: function () {
      this.setColour(Blockly.Blocks.output.HUE);
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.appendDummyInput()
            .appendField(DwengoUI.t('socialRobotLedmatrixImageBlock'))
            .appendField(new Blockly.FieldDropdown(ledmatrixDropdown), "NUMBERDISPLAY");
      this.appendDummyInput().appendField("    0     1     2     3     4     5     6     7");
      this.appendDummyInput().appendField("0").appendField(new Blockly.FieldCheckbox("FALSE"), "LED00").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED10").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED20").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED30").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED40").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED50").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED60").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED70");
      this.appendDummyInput().appendField("1").appendField(new Blockly.FieldCheckbox("FALSE"), "LED01").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED11").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED21").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED31").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED41").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED51").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED61").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED71");
      this.appendDummyInput().appendField("2").appendField(new Blockly.FieldCheckbox("FALSE"), "LED02").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED12").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED22").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED32").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED42").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED52").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED62").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED72");
      this.appendDummyInput().appendField("3").appendField(new Blockly.FieldCheckbox("FALSE"), "LED03").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED13").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED23").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED33").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED43").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED53").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED63").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED73");
      this.appendDummyInput().appendField("4").appendField(new Blockly.FieldCheckbox("FALSE"), "LED04").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED14").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED24").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED34").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED44").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED54").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED64").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED74");
      this.appendDummyInput().appendField("5").appendField(new Blockly.FieldCheckbox("FALSE"), "LED05").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED15").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED25").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED35").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED45").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED55").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED65").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED75");
      this.appendDummyInput().appendField("6").appendField(new Blockly.FieldCheckbox("FALSE"), "LED06").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED16").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED26").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED36").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED46").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED56").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED66").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED76");
      this.appendDummyInput().appendField("7").appendField(new Blockly.FieldCheckbox("FALSE"), "LED07").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED17").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED27").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED37").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED47").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED57").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED67").appendField(" ").appendField(new Blockly.FieldCheckbox("FALSE"), "LED77");
      this.setTooltip(DwengoUI.t('socialRobotLedmatrixImageBlockTooltip'));
  }
};

Blockly.Blocks['output_show_ledmatrix_eye_pattern'] = {
  init: function() {
    this.setColour(Blockly.Blocks.output.HUE);
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.appendDummyInput()
        .appendField(DwengoUI.t('socialRobotLedmatrixEyePatternBlock'))
        .appendField(new Blockly.FieldDropdown(eyePatternDropdown), "EYEPATTERN");
    this.appendDummyInput()
          .appendField(DwengoUI.t('socialRobotLedmatrixEyePatternSegmentBlock'))
          .appendField(new Blockly.FieldDropdown(ledmatrixDropdown), "NUMBERDISPLAY");
    this.setTooltip(DwengoUI.t('socialRobotLedmatrixEyePatternBlockTooltip'));
  }
};

Blockly.Blocks['output_clear_ledmatrix_segment'] = {
  init: function() {
    this.setColour(Blockly.Blocks.output.HUE);
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.appendDummyInput()
          .appendField(DwengoUI.t('socialRobotLedmatrixClearSegmentBlock'))
          .appendField(new Blockly.FieldDropdown(ledmatrixDropdown), "NUMBERDISPLAY");
    this.setTooltip(DwengoUI.t('socialRobotLedmatrixClearSegmentBlockTooltip'));
  }
};

Blockly.Blocks['output_clear_ledmatrix'] = {
  init: function() {
    this.setColour(Blockly.Blocks.output.HUE);
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.appendDummyInput()
          .appendField(DwengoUI.t('socialRobotLedmatrixClearDisplayBlock'))
    this.setTooltip(DwengoUI.t('socialRobotLedmatrixClearDisplayBlockTooltip'));
  }
};

// Blockly.Blocks['socialrobot_play_animation'] = {
//   init: function() {
//     this.setColour(Blockly.Blocks.socialrobot.HUE);
//     this.setPreviousStatement(true);
//     this.setNextStatement(true);
//     this.appendDummyInput()
//           .appendField(DwenguinoBlocklyLanguageSettings.translate(['socialRobotLedmatrixDisplayAnimationBlock)
//           .appendField(new Blockly.FieldDropdown(animationDropdown), "ANIMATION");
//     this.appendDummyInput()
//           .appendField(DwenguinoBlocklyLanguageSettings.translate(['socialRobotLedmatrixLeftSegmentBlock)
//           .appendField(new Blockly.FieldDropdown(ledmatrixDropdown), "NUMBERDISPLAY");
//     this.appendDummyInput().appendField(DwenguinoBlocklyLanguageSettings.translate(['socialRobotLedmatrixRightSegmentBlock)
//           .appendField(new Blockly.FieldDropdown(ledmatrixDropdown), "NUMBERDISPLAY");

//     this.setTooltip(DwenguinoBlocklyLanguageSettings.translate(['socialRobotLedmatrixClearDisplayBlockTooltip);
//   }
// };

let rgbled_select_options = [
  [ DwengoUI.t('outputRgbLedDropdownBlock') + " 1", "RGBLED1"],
];

var output_rgbled_select_json = {
  "id": "output_rgbled_select",
  "message0": DwengoUI.t('outputRgbLedSelectBlock'),
  "args0": [
    {
      "type": "input_dummy"
    },
    {
      "type": "field_image",
       "src": settings.basepath + "DwenguinoIDE/img/socialrobot/rgb_led.svg",
       "width": 30,
       "height": 30,
       "alt":  "rgbled"
    },
    {
      "type": "input_dummy"
    },
    {
      "type": "field_dropdown",
      "name": "number",
      "options": rgbled_select_options
    },
    {
      "type": "input_value",
      "name": "color",
      "check": "Color"
    }
  ],
  "previousStatement": null,
  "nextStatement": null,
  "colour": Blockly.Blocks.output.HUE,
  "tooltip": DwengoUI.t('outputRgbLedSelectBlockTooltip')
  };

  Blockly.Blocks['output_rgbled_select'] = {
    init: function() {
      this.jsonInit(output_rgbled_select_json);
    }
  };

 var output_rgbled_json = {
   "id": "output_rgbled",
   "message0": DwengoUI.t('socialRobotRgbLedBlock') + " %1 %2 " + DwengoUI.t('socialRobotPinRed') +  " %3 " + DwengoUI.t('socialRobotPinGreen') + " %4 " + DwengoUI.t('socialRobotPinBlue') + " %5 ",
   "args0": [
     {
       "type": "field_image",
       "src": settings.basepath + "DwenguinoIDE/img/socialrobot/rgb_led.svg",
       "width": 30,
       "height": 30,
       "alt":  "rgbled"
     },
     {
       "type": "input_dummy"
     },
     {
       "type": "input_value",
       "name": "pin_red",
       "check": "Number"
     },
     {
       "type": "input_value",
       "name": "pin_green",
       "check": "Number"
     },
     {
       "type": "input_value",
       "name": "pin_blue",
       "check": "Number"
     }
   ],
   "message1": DwengoUI.t('socialRobotRgbColorBlock'),
   "args1":[
     {
       "type": "input_value",
       "name": "color",
       "check": "Color"
     },
   ],
   "previousStatement": null,
   "nextStatement": null,
   "colour": Blockly.Blocks.output.HUE,
   "tooltip": ""
 };
 Blockly.Blocks['output_rgbled'] = {
   init: function() {
     this.jsonInit(output_rgbled_json);
   }
 };

 var output_rgbled_select_off_json = {
  "id": "output_rgbled_select_off",
  "message0": DwengoUI.t('outputRgbLedSelectOffBlock'),
  "args0": [
    {
      "type": "input_dummy"
    },
    {
      "type": "field_image",
       "src": settings.basepath + "DwenguinoIDE/img/socialrobot/rgb_led.svg",
       "width": 30,
       "height": 30,
       "alt":  "rgbled"
    },
    {
      "type": "input_dummy"
    },
    {
      "type": "field_dropdown",
      "name": "number",
      "options": rgbled_select_options
    }
  ],
  "previousStatement": null,
  "nextStatement": null,
  "colour": Blockly.Blocks.output.HUE,
  "tooltip": DwengoUI.t('outputRgbLedSelectOffBlockTooltip')
  };

  Blockly.Blocks['output_rgbled_select_off'] = {
    init: function() {
      this.jsonInit(output_rgbled_select_off_json);
    }
  };
 var output_rgbled_off_json = {
   "id": "output_rgbled_off",
   "message0": DwengoUI.t('socialRobotRgbLedOffBlock') + " " + DwengoUI.t('socialRobotPinRed') +  " %1 " + DwengoUI.t('socialRobotPinGreen') + " %2 " + DwengoUI.t('socialRobotPinBlue') + " %3 ",
   "args0": [
     {
       "type": "input_value",
       "name": "pin_red",
       "check": "Number"
     },
     {
       "type": "input_value",
       "name": "pin_green",
       "check": "Number"
     },
     {
       "type": "input_value",
       "name": "pin_blue",
       "check": "Number"
     }
   ],
   "inputsInline": true,
   "previousStatement": null,
   "nextStatement": null,
   "colour": Blockly.Blocks.output.HUE,
   "tooltip": ""
 };
 Blockly.Blocks['output_rgbled_off'] = {
   init: function() {
     this.jsonInit(output_rgbled_off_json);
   }
 };
 var output_rgb_color_json = {
   "id": "output_rgb_color",
   "message0": DwengoUI.t('socialRobotRgbColor'),
   "type": "output_rgb_color",
   "args0": [
     {
       "type": "field_number",
       "name": "RED",
       "value": 133,
       "min": 0,
       "max": 255,
       "precision": 0
     },
     {
       "type": "field_number",
       "name": "GREEN",
       "value": 196,
       "min": 0,
       "max": 255,
       "precision": 0
     },
     {
       "type": "field_number",
       "name": "BLUE",
       "value": 65,
       "min": 0,
       "max": 255,
       "precision": 0
     }
   ],
   "output": "Color",
   "colour": Blockly.Blocks.output.HUE,
   "tooltip": ""
 };
 Blockly.Blocks['output_rgb_color'] = {
   init: function() {
     this.jsonInit(output_rgb_color_json);
   }
 };
 var output_rgb_color_with_numbers_json = {
   "id": "output_rgb_color",
   "message0": DwengoUI.t('socialRobotRgbColor'),
   "type": "output_rgb_color",
   "args0": [
     {
       "type": "input_value",
       "name": "RED",
       "value": 100,
       "min": 0,
       "max": 255,
       "precision": 0
     },
     {
       "type": "input_value",
       "name": "GREEN",
       "value": 100,
       "min": 0,
       "max": 255,
       "precision": 0
     },
     {
       "type": "input_value",
       "name": "BLUE",
       "value": 100,
       "min": 0,
       "max": 255,
       "precision": 0
     }
   ],
   "inputsInline": true,
   "output": "Color",
   "colour": Blockly.Blocks.output.HUE,
   "tooltip": ""
 };
 Blockly.Blocks['output_rgb_color_with_numbers'] = {
   init: function() {
     this.jsonInit(output_rgb_color_with_numbers_json);
   }
 };

 var output_servo_with_dropdown_json = {
  "id": "output_servo_with_dropdown",
  "message0": DwengoUI.t('dwenguinoServoBlock'),
  "args0": [
    {
      "type": "input_dummy"
    },
    {
      "type": "field_image",
      "src": settings.basepath + "DwenguinoIDE/img/servo_new_centered.png",
      "width": 100,
      "height": 100,
      "alt": "*"
    },
    {
      "type": "input_dummy"
    },
    {
      "type": "input_value",
      "name": "pin",
      "check": "Number"
    },
    {
      "type": "input_value",
      "name": "angle",
      "check": "Number"
    }
  ],
  "previousStatement": null,
  "nextStatement": null,
  "colour": Blockly.Blocks.output.HUE,
  "tooltip": DwengoUI.t('dwenguinoServoBlockTooltip')
};


Blockly.Blocks['output_servo_with_dropdown'] = {
  init: function() {
    this.jsonInit(output_servo_with_dropdown_json);
  }
};

var output_servo_dropdown = {
  "id": "output_servo_dropdown",
  "message0": DwengoUI.t('dwenguinoServoDropdownBlock'),
  "args0": [
    {
      "type": "field_dropdown",
      "name": "SERVO_DROPDOWN",
      "check": "Number",
      "options": [["1", 'SERVO1'], ["2", 'SERVO2'], ["3", 'SERVO3'], ["4", 'SERVO4'], ["5", 'SERVO5'], ["6", 'SERVO6']]
    }
  ],
  "output": "Number",
  "colour": Blockly.Blocks.output.HUE,
  "tooltip": DwengoUI.t('dwenguinoServoDropdownTooltip')
};

Blockly.Blocks['output_servo_dropdown'] = {
  init: function(){
      this.jsonInit(output_servo_dropdown);
  }
};
 var output_servo_json = {
   "id": "output_servo",
   "message0": DwengoUI.t('socialrobotServoBlock'),
   "args0": [
     { "type": "input_dummy"
     },
     {
       "type": "field_image",
       "src": settings.basepath + "DwenguinoIDE/img/socialrobot/servo_new_centered.png",
       "width": 100,
       "height": 100,
       "alt": "*"
     },
     { "type": "input_dummy"
     },
     {
       "type": "input_value",
       "name": "pin",
       "check": "Number"
     },
     {
       "type": "input_value",
       "name": "angle",
       "check": "Number"
     }
   ],
   "previousStatement": null,
   "nextStatement": null,
   "colour": Blockly.Blocks.output.HUE,
   "tooltip": "Put arms down"
 };
 Blockly.Blocks['output_servo'] = {
   init: function() {
     this.jsonInit(output_servo_json);
   }
 };
 var output_arms_down_json = {
   "id": "output_arms_down",
   "message0": DwengoUI.t('socialRobotArmsDownBlock'),
   "args0": [
   {
       "type": "input_dummy"
       },
       {
         "type": "field_image",
         "src": settings.basepath + "DwenguinoIDE/img/socialrobot/arms_down.png",
         "width": 177,
         "height": 147,
         "alt": "*"
       },
       {
       "type": "input_dummy"
       },
       {
       "type": "field_label_serializable",
       "name": "NAME",
       "text": ""
       },
       {
       "type": "input_value",
       "name": "servo_right_hand1",
       "check": "Number",
       "align": "RIGHT"
       },
       {
       "type": "field_label_serializable",
       "name": "NAME",
       "text": ""
       },
       {
       "type": "input_value",
       "name": "servo_left_hand1",
       "check": "Number",
       "align": "RIGHT"
       }
   ],
   "previousStatement": null,
   "nextStatement": null,
   "colour": Blockly.Blocks.output.HUE,
   "tooltip": "Put arms down"
 };
 Blockly.Blocks['output_arms_down'] = {
   init: function() {
     this.jsonInit(output_arms_down_json);
   }
 };
 var output_arms_up_json = {
   "id": "output_arms_up",
   "message0": DwengoUI.t('socialRobotArmsUpBlock'),
   "args0": [
   {
       "type": "input_dummy"
       },
       {
         "type": "field_image",
         "src": settings.basepath + "DwenguinoIDE/img/socialrobot/arms_up.png",
         "width": 177,
         "height": 147,
         "alt": "*"
       },
       {
       "type": "input_dummy"
       },
       {
       "type": "field_label_serializable",
       "name": "NAME",
       "text": ""
       },
       {
       "type": "input_value",
       "name": "servo_right_hand2",
       "check": "Number",
       "align": "RIGHT"
       },
       {
       "type": "field_label_serializable",
       "name": "NAME",
       "text": ""
       },
       {
       "type": "input_value",
       "name": "servo_left_hand2",
       "check": "Number",
       "align": "RIGHT"
       }
   ],
   "previousStatement": null,
   "nextStatement": null,
   "colour": Blockly.Blocks.output.HUE,
   "tooltip": "Put arms up"
 };
 Blockly.Blocks['output_arms_up'] = {
   init: function() {
     this.jsonInit(output_arms_up_json);
   }
 };
 var output_wave_arms_json = {
     "id": "output_wave_arms",
     "message0": DwengoUI.t('socialrobotWaveArmesBlock'),
     "args0": [
     {
         "type": "input_dummy"
         },
         {
         "type": "input_dummy"
         },
         {
         "type": "field_label_serializable",
         "name": "NAME",
         "text": ""
         },
         {
         "type": "input_value",
         "name": "servo_right_hand",
         "check": "Number",
         "align": "RIGHT"
         },
         {
         "type": "field_label_serializable",
         "name": "NAME",
         "text": ""
         },
         {
         "type": "input_value",
         "name": "servo_left_hand",
         "check": "Number",
         "align": "RIGHT"
         }
     ],
     "previousStatement": null,
     "nextStatement": null,
     "colour": Blockly.Blocks.output.HUE,
     "tooltip": "Wave arms"
   };
   Blockly.Blocks['output_wave_arms'] = {
     init: function() {
       this.jsonInit(output_wave_arms_json);
     }
   };
   var output_eyes_left_json = {
     "id": "output_eyes_left",
     "message0": DwengoUI.t('socialRobotEyesLeftBlock'),
     "args0": [
     {
         "type": "input_dummy"
         },
         {
           "type": "field_image",
           "src": settings.basepath + "DwenguinoIDE/img/socialrobot/turn_eyes_left.png",
           "width": 150,
           "height": 65,
           "alt": "*"
         },
         {
         "type": "input_dummy"
         },
         {
         "type": "field_label_serializable",
         "name": "NAME",
         "text": ""
         },
         {
         "type": "input_value",
         "name": "servo_right_eye",
         "check": "Number",
         "align": "RIGHT"
         },
         {
         "type": "field_label_serializable",
         "name": "NAME",
         "text": ""
         },
         {
         "type": "input_value",
         "name": "servo_left_eye",
         "check": "Number",
         "align": "RIGHT"
         }
     ],
     "previousStatement": null,
     "nextStatement": null,
     "colour": Blockly.Blocks.output.HUE,
     "tooltip": "Turn eyes left"
   };
   Blockly.Blocks['output_eyes_left'] = {
     init: function() {
       this.jsonInit(output_eyes_left_json);
     }
   };
   var output_eyes_right_json = {
     "id": "output_eyes_right",
     "message0": DwengoUI.t('socialRobotEyesRightBlock'),
     "args0": [
     {
         "type": "input_dummy"
         },
         {
           "type": "field_image",
           "src": settings.basepath + "DwenguinoIDE/img/socialrobot/turn_eyes_right.png",
           "width": 150,
           "height": 65,
           "alt": "*"
         },
         {
         "type": "input_dummy"
         },
         {
         "type": "field_label_serializable",
         "name": "NAME",
         "text": ""
         },
         {
         "type": "input_value",
         "name": "servo_right_eye1",
         "check": "Number",
         "align": "RIGHT"
         },
         {
         "type": "field_label_serializable",
         "name": "NAME",
         "text": ""
         },
         {
         "type": "input_value",
         "name": "servo_left_eye1",
         "check": "Number",
         "align": "RIGHT"
         }
     ],
     "previousStatement": null,
     "nextStatement": null,
     "colour": Blockly.Blocks.output.HUE,
     "tooltip": "Turn eyes right"
   };
   Blockly.Blocks['output_eyes_right'] = {
     init: function() {
       this.jsonInit(output_eyes_right_json);
     }
   };


   var output_set_pin = {
     "id": "output_set_pin",
     "message0": DwengoUI.t('socialrobotSetPinState'),
     "args0": [
       {
         "type": "input_value",
         "name": "PIN",
         "check": "Number"
       },
       {
         "type": "input_value",
         "name": "PIN_STATE",
         "check": "Number"
       }
     ],
     "inputsInline": true,
     "previousStatement": null,
     "nextStatement": null,
     "colour": Blockly.Blocks.output.HUE,
     "tooltip": "Set pin"
 };
 Blockly.Blocks['output_set_pin'] = {
     init: function(){
         this.jsonInit(output_set_pin);
     }
 }; 