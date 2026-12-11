/**
 * @fileoverview Generating Dwenguino blocks.
 * @author tom.neutens@UGent.be     (Tom Neutens)
 */
 'use strict';

 

 Blockly.Arduino.inputPinMappings = {
    "SONAR1": 
        {
           "trig": "A1",
           "echo": "A0"
        },
    "SONAR2": {
            "trig": "A3",
            "echo": "A2"
        },
    "SOUND1": {
            "analog": "A5",
            "digital": "D15"
        }
};
 
 // This is now integrated in the setup loop structure so children don't have to know about the initialisation step and can just start coding
 Blockly.Arduino.forBlock['initdwenguino'] = function (block) {
    return code;
 };

 Blockly.Arduino.forBlock['input_sonar_sensor_select'] = function () {
    var number = this.getFieldValue('number');
    var value_trig = Blockly.Arduino.inputPinMappings[number]["trig"];
    var value_echo = Blockly.Arduino.inputPinMappings[number]["echo"]; 

    //define sonar settings
    Blockly.Arduino.definitions_['define_newping_h'] = "#include <NewPing.h>\n";
    Blockly.Arduino.definitions_['define_sonar_trig_' + value_trig] = "#define TRIGGER_PIN_" + value_trig + " " + value_trig + "\n";
    Blockly.Arduino.definitions_['define_sonar_echo_ ' + value_echo] = "#define ECHO_PIN_" + value_echo + " " + value_echo + "\n";
    Blockly.Arduino.definitions_['define_sonar_max_distance'] = "#define MAX_DISTANCE 200 \n";
    //define sonar sensor
    Blockly.Arduino.definitions_['define_sonar_sensor_' + value_trig + value_echo] = "NewPing sonar"
            + value_trig + value_echo + "(TRIGGER_PIN_" + value_trig + ", ECHO_PIN_" + value_echo + ", MAX_DISTANCE);\n";
    //  Assemble Arduino into code variable.
    var code = "sonar" + value_trig + value_echo + '.ping_cm()';

    return [code, Blockly.Arduino.ORDER_NONE];
};


Blockly.Arduino.forBlock['input_sound_sensor_select'] = function (block) {
    var number = this.getFieldValue('number');
    var pin = Blockly.Arduino.inputPinMappings[number]["digital"];
   Blockly.Arduino.definitions_['define_sound_sensor_' + pin] = "#define SOUND_SENSOR_PIN_" + pin + " " + pin + "\n";
 
   Blockly.Arduino.setups_['define_dwenguino_sound_sensor_' + pin] = "pinMode(SOUND_SENSOR_PIN_" + pin + ", INPUT);";
   var code = "digitalRead(SOUND_SENSOR_PIN_" + pin + ")";
 
   return [code, Blockly.Arduino.ORDER_NONE];
};

 Blockly.Arduino.forBlock['input_sound_sensor'] = function (block) {
   var pin = Blockly.Arduino.valueToCode(block, 'pin', Blockly.Arduino.ORDER_NONE);
   Blockly.Arduino.definitions_['define_sound_sensor_' + pin] = "#define SOUND_SENSOR_PIN_" + pin + " " + pin + "\n";
 
   Blockly.Arduino.setups_['define_dwenguino_sound_sensor_' + pin] = "pinMode(SOUND_SENSOR_PIN_" + pin + ", INPUT);";
   var code = "digitalRead(SOUND_SENSOR_PIN_" + pin + ")";
 
   return [code, Blockly.Arduino.ORDER_NONE];
 };
 
 Blockly.Arduino.forBlock['input_pir_sensor'] = function (block) {
   var value_trig = Blockly.Arduino.valueToCode(block, 'trig', Blockly.Arduino.ORDER_NONE);
   //define pir settings
   Blockly.Arduino.definitions_['define_pir_trig_' + value_trig] = "#define TRIGGER_PIN_" + value_trig + " " + value_trig + "\n";
 
   //define pir sensor
   Blockly.Arduino.setups_['define_dwenguino_pir_' + value_trig] = "pinMode(TRIGGER_PIN_" + value_trig + ", INPUT);";
   var code = "digitalRead(TRIGGER_PIN_" + value_trig + ")";
 
   return [code, Blockly.Arduino.ORDER_NONE];
 };
 
 
 
 Blockly.Arduino.forBlock['input_touch_sensor'] = function (block) {
   var pin = Blockly.Arduino.valueToCode(block, 'pin', Blockly.Arduino.ORDER_NONE);
   Blockly.Arduino.definitions_['define_touch_sensor_' + pin] = "#define TOUCH_SENSOR_PIN_" + pin + " " + pin + "\n";
 
   Blockly.Arduino.setups_['define_dwenguino_touch_sensor_' + pin] = "pinMode(TOUCH_SENSOR_PIN_" + pin + ", INPUT);";
   var code = "digitalRead(TOUCH_SENSOR_PIN_" + pin + ")";
 
   return [code, Blockly.Arduino.ORDER_NONE];
 };
 
 Blockly.Arduino.forBlock['input_button'] = function (block) {
   var pin = Blockly.Arduino.valueToCode(block, 'pin', Blockly.Arduino.ORDER_NONE);
   Blockly.Arduino.definitions_['define_button_' + pin] = "#define BUTTON_PIN_" + pin + " " + pin + "\n";
 
   Blockly.Arduino.setups_['define_dwenguino_button_' + pin] = "pinMode(BUTTON_PIN_" + pin + ", INPUT_PULLUP);";
   var code = "digitalRead(BUTTON_PIN_" + pin + ")";
 
   return [code, Blockly.Arduino.ORDER_NONE];
 };
 
 Blockly.Arduino.forBlock['input_read_pin'] = function(block){
     var pin_number = Blockly.Arduino.valueToCode(block, "PIN", Blockly.Arduino.ORDER_ATOMIC);
     Blockly.Arduino.setups_['setup_input_' + pin_number] = 'pinMode(' + pin_number + ', INPUT_PULLUP);\n';
 
     var code = 'digitalRead(' + pin_number + ')';
     return [code, Blockly.Arduino.ORDER_ATOMIC];
 };


 Blockly.Arduino.forBlock['input_light_sensor'] = function (block) {
  var pin = Blockly.Arduino.valueToCode(block, 'pin', Blockly.Arduino.ORDER_NONE);
  Blockly.Arduino.definitions_['define_light_sensor_' + pin] = "#define LIGHT_SENSOR_PIN_" + pin + " " + pin + "\n";

  Blockly.Arduino.setups_['define_dwenguino_light_sensor_' + pin] = "pinMode(LIGHT_SENSOR_PIN_" + pin + ", INPUT);";
  var code = "digitalRead(LIGHT_SENSOR_PIN_" + pin + ")";

  return [code, Blockly.Arduino.ORDER_NONE];
};