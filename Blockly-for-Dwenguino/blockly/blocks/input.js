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
 * @fileoverview Dwenguino input blocks for Blockly.
 * @author zimcke.vandestaey@ugent.be
 */
 'use strict';

 goog.provide('Blockly.Blocks.input');
 goog.require('Blockly.Blocks'); 
 Blockly.Blocks.input.HUE = 315;

  // Sonar sensor

  let sonar_select_options = [
        [DwengoUI.t('inputSonarDropdownBlock') + " 1", "SONAR1"],
        [DwengoUI.t('inputSonarDropdownBlock') + " 2", "SONAR2"]
  ];

  var input_sonar_sensor_select_json = {
    "id": "input_sonar_sensor_select",
    "message0": DwengoUI.t('inputSonarSensorSelectBlock'),
    "args0": [
      {
        "type": "input_dummy"
      },
      {
        "type": "field_image",
        "src": settings.basepath + "DwenguinoIDE/img/sonar.png",
        "width": 150,
        "height": 87,
        "alt": "*"
      },
      {
        "type": "input_dummy"
      },
      {
        "type": "field_dropdown",
        "name": "number",
        "options": sonar_select_options
      }
    ],
    "output": "Number",
    "colour": Blockly.Blocks.input.HUE,
    "tooltip": DwengoUI.t('sonarTooltip')
  };
  Blockly.Blocks['input_sonar_sensor_select'] = {
    init: function() {
      this.jsonInit(input_sonar_sensor_select_json);
    }
  };
  // Sound sensor
  let sound_select_options = [
    [DwengoUI.t('inputSoundDropdownBlock') + " 1", "SOUND1"]
  ];

  var input_sound_sensor_select_json = {
  "id": "input_sound_sensor_select",
  "message0": DwengoUI.t('inputSoundSensorSelectBlock'),
  "args0": [
    {
      "type": "input_dummy"
    },
    {
      "type": "field_image",
      "src": settings.basepath + "DwenguinoIDE/img/socialrobot/sound_sensor.png",
      "width": 80,
      "height": 34,
      "alt": "*"
    },
    {
      "type": "input_dummy"
    },
    {
      "type": "field_dropdown",
      "name": "number",
      "options": sound_select_options
    }
  ],
  "output": "Number",
  "colour": Blockly.Blocks.input.HUE,
  "tooltip": DwengoUI.t('inputSoundSensorBlockTooltip')
  };

  Blockly.Blocks['input_sound_sensor_select'] = {
    init: function() {
      this.jsonInit(input_sound_sensor_select_json);
    }
  };


 var input_sound_sensor_json = {
    "id": "input_sound_sensor",
    "message0": DwengoUI.t('inputSoundSensorBlock'),
    "args0": [
      {
        "type": "input_dummy"
      },
      {
        "type": "field_image",
        "src": settings.basepath + "DwenguinoIDE/img/socialrobot/sound_sensor.png",
        "width": 80,
        "height": 34,
        "alt": "*"
      },
      {
        "type": "input_dummy"
      },
      {
        "type": "input_value",
        "name": "pin",
        "check": "Number"
      }
    ],
    "output": "Number",
    "colour": Blockly.Blocks.input.HUE,
    "tooltip": DwengoUI.t('inputSoundSensorBlockTooltip')
  };
  Blockly.Blocks['input_sound_sensor'] = {
    init: function() {
      this.jsonInit(input_sound_sensor_json);
    }
  };

 var input_pir_sensor_json = {
   "id": "input_pir_sensor",
   "message0": DwengoUI.t('inputPirBlock'),
   "args0": [
     {
       "type": "input_dummy"
     },
     {
       "type": "field_image",
       "src": settings.basepath + "DwenguinoIDE/img/pir.png",
       "width": 150,
       "height": 87,
       "alt": "*"
     },
     {
       "type": "input_dummy"
     },
     {
       "type": "input_value",
       "name": "trig",
       "check": "Number"
     }
   ],
   "output": "Number",
   "colour": Blockly.Blocks.input.HUE,
   "tooltip": DwengoUI.t('inputPirBlockTooltip')
 };
 Blockly.Blocks['input_pir_sensor'] = {
   init: function() {
     this.jsonInit(input_pir_sensor_json);
   }
 };
 var input_touch_sensor_json = {
   "id": "input_touch_sensor",
   "message0": DwengoUI.t('inputTouchSensorBlock'),
   "args0": [
     {
       "type": "input_dummy"
     },
     {
       "type": "field_image",
       "src": settings.basepath + "DwenguinoIDE/img/socialrobot/touch_sensor.png",
       "width": 50,
       "height": 50,
       "alt": "*"
     },
     {
       "type": "input_dummy"
     },
     {
       "type": "input_value",
       "name": "pin",
       "check": "Number"
     }
   ],
   "output": "Number",
   "colour": Blockly.Blocks.input.HUE,
   "tooltip": DwengoUI.t('inputTouchSensorBlockTooltip')
 };
 Blockly.Blocks['input_touch_sensor'] = {
   init: function() {
     this.jsonInit(input_touch_sensor_json);
   }
 };
 var input_button_json = {
   "id": "input_button",
   "message0": DwengoUI.t('inputButtonBlock'),
   "args0": [
     {
       "type": "input_dummy"
     },
     {
       "type": "field_image",
       "src": settings.basepath + "DwenguinoIDE/img/board/button.png",
       "width": 50,
       "height": 50,
       "alt": "*"
     },
     {
       "type": "input_dummy"
     },
     {
       "type": "input_value",
       "name": "pin",
       "check": "Number"
     }
   ],
   "output": "Number",
   "colour": Blockly.Blocks.input.HUE,
   "tooltip": DwengoUI.t('inputButtonBlockTooltip')
 };
 Blockly.Blocks['input_button'] = {
   init: function() {
     this.jsonInit(input_button_json);
   }
 };
   var input_read_pin_json = {
     "id": "input_read_pin",
     "message0": DwengoUI.t('inputReadPinBlock'),
     "args0": [
         {
         "type": "input_dummy"
         },
         {
             "type": "input_value",
             "name": "PIN",
             "check": "Number"
         }
     ],
     "output": "Number",
     "colour": Blockly.Blocks.input.HUE,
     "tooltip": "Read pin"
 };
 Blockly.Blocks['input_read_pin'] = {
     init: function(){
         this.jsonInit(input_read_pin_json);
     }
 };


 var input_light_sensor_json = {
  "id": "input_light_sensor",
  "message0": DwengoUI.t('inputLightSensorBlock'),
  "args0": [
    {
      "type": "input_dummy"
    },
    {
      "type": "field_image",
      "src": settings.basepath + "DwenguinoIDE/img/socialrobot/light_sensor.png",
      "width": 50,
      "height": 50,
      "alt": "*"
    },
    {
      "type": "input_dummy"
    },
    {
      "type": "input_value",
      "name": "pin",
      "check": "Number"
    }
  ],
  "output": "Number",
  "colour": Blockly.Blocks.input.HUE,
  "tooltip": DwengoUI.t('inputLightSensorBlockTooltip')
};

Blockly.Blocks['input_light_sensor'] = {
  init: function() {
    this.jsonInit(input_light_sensor_json);
  }
};
