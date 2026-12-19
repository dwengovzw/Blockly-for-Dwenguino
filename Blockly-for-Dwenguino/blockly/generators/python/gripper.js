/**
 * @fileoverview The gripper blocks in the simulator (REFACTORING_PLAN.md A17.5): they ask the
 * gripper scenario (scenario/gripper/index.ts).
 */
'use strict';

// In the simulator the arm is the scenario's: there is nothing to connect.
Blockly.Python.forBlock['gripper_connect'] = function () {
  return '';
};

Blockly.Python.forBlock['gripper_close_asked'] = function () {
  return ['DwenguinoSimulation.gripperCloseAsked()', Blockly.Python.ORDER_ATOMIC];
};

Blockly.Python.forBlock['gripper_pressure'] = function () {
  return ['DwenguinoSimulation.gripperPressure()', Blockly.Python.ORDER_ATOMIC];
};

Blockly.Python.forBlock['gripper_distance'] = function () {
  return ['DwenguinoSimulation.gripperDistance()', Blockly.Python.ORDER_ATOMIC];
};
