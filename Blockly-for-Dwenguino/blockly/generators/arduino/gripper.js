/**
 * @fileoverview C++ for the gripper blocks (REFACTORING_PLAN.md A17.5), with the libraries of the
 * Halberd: HalberdGripper (the arm's commands over Bluetooth) and HalberdGripperSensor (the
 * sensor module on A0 and I2C). They exist for the Halberd only.
 */
'use strict';

/**
 * What a program that listens to the arm needs: the library, one axis (the opening of a parallel
 * gripper, in metres, as the library's examples), the two poses the arm asks by name, and a
 * function that keeps the connection going and says what the arm last asked. The gripper reports
 * the asked opening at once, so the arm gets its "done" and waits as long as it is set to.
 * `name`: from the "connect" block; without that block the gripper is called "gripper".
 */
Blockly.Arduino.gripperBluetooth_ = function (name) {
  var definitions = Blockly.Arduino.definitions_, setups = Blockly.Arduino.setups_;
  definitions['include_halberd_gripper'] = '#include <HalberdGripper.h>\n';
  definitions['var_halberd_gripper'] = 'HalberdGripper gripper;\n'
    + 'volatile bool gripper_close_asked = false;\n'
    + 'float gripper_open_pose[] = { 0.079f };\n'
    + 'float gripper_closed_pose[] = { 0.0f };\n';
  definitions['function_gripper_close_asked'] = 'bool gripperCloseAsked() {\n'
    + '  gripper.reportPosition(0, gripper_close_asked ? 0.0f : 0.079f);\n'
    + '  gripper.update();\n'
    + '  return gripper_close_asked;\n'
    + '}\n';
  setups['setup_gripper_arm'] = 'gripper.configureAxis(0, 0.0f, 0.079f, 0.15f);\n'
    + '  gripper.definePose("open", gripper_open_pose);\n'
    + '  gripper.definePose("closed", gripper_closed_pose);\n'
    + '  gripper.onOpen([]() { gripper_close_asked = false; });\n'
    + '  gripper.onClose([]() { gripper_close_asked = true; });';
  if (name || !setups['setup_gripper_begin']) {
    setups['setup_gripper_begin'] = 'gripper.begin("' + Blockly.Blocks.gripper.safeName(name) + '");';
  }
};

/** What a program that reads the sensor module needs. */
Blockly.Arduino.gripperSensors_ = function () {
  Blockly.Arduino.definitions_['include_halberd_gripper_sensor'] = '#include <HalberdGripperSensor.h>\n';
  Blockly.Arduino.definitions_['var_halberd_gripper_sensor'] = 'HalberdGripperSensor gripper_sensors;\n';
  Blockly.Arduino.setups_['setup_gripper_sensors'] = 'gripper_sensors.begin();';
};

Blockly.Arduino.forBlock['gripper_connect'] = function (block) {
  Blockly.Arduino.gripperBluetooth_(block.getFieldValue('NAME'));
  return '';
};

Blockly.Arduino.forBlock['gripper_close_asked'] = function () {
  Blockly.Arduino.gripperBluetooth_(null);
  return ['gripperCloseAsked()', Blockly.Arduino.ORDER_ATOMIC];
};

Blockly.Arduino.forBlock['gripper_pressure'] = function () {
  Blockly.Arduino.gripperSensors_();
  return ['gripper_sensors.readPressureRaw()', Blockly.Arduino.ORDER_ATOMIC];
};

Blockly.Arduino.forBlock['gripper_distance'] = function () {
  Blockly.Arduino.gripperSensors_();
  // The sensor has a new measurement only now and then: between two, the last one counts.
  Blockly.Arduino.definitions_['function_gripper_distance'] = 'int gripperDistance() {\n'
    + '  uint16_t millimetres;\n'
    + '  gripper_sensors.readDistance(millimetres);\n'
    + '  return gripper_sensors.lastDistanceMm();\n'
    + '}\n';
  return ['gripperDistance()', Blockly.Arduino.ORDER_ATOMIC];
};
