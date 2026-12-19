/**
 * @fileoverview The gripper blocks in the simulator (REFACTORING_PLAN.md A17.5): they ask the
 * gripper scenario (scenario/gripper/index.ts).
 */
'use strict';

// In the simulator the arm is the scenario's: there is nothing to connect.
Blockly.JavaScript.forBlock['gripper_connect'] = function () {
  return '';
};

Blockly.JavaScript.forBlock['gripper_close_asked'] = function () {
  return ['DwenguinoSimulation.gripperCloseAsked()', Blockly.JavaScript.ORDER_ATOMIC];
};

Blockly.JavaScript.forBlock['gripper_pressure'] = function () {
  return ['DwenguinoSimulation.gripperPressure()', Blockly.JavaScript.ORDER_ATOMIC];
};

Blockly.JavaScript.forBlock['gripper_distance'] = function () {
  return ['DwenguinoSimulation.gripperDistance()', Blockly.JavaScript.ORDER_ATOMIC];
};
