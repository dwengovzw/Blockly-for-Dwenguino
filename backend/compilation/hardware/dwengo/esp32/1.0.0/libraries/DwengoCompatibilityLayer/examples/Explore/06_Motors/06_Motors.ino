/*
  Explore the Dwenguino v3: DC motors

  Two DC motor outputs on a DRV8847 motor driver. A DCMotor controls one:
  setSpeed(-255 .. 255), where a negative speed turns the other way and 0
  stops. Motor 1 is DCMotor(MOTOR_1_0, MOTOR_1_1), motor 2
  DCMotor(MOTOR_2_0, MOTOR_2_1). The driver pulls expander pin MOT_FAULT low
  when it switches the motors off for a fault, such as overcurrent,
  overheating or a too low supply voltage.

  W selects motor 1, E motor 2; N and S change its speed; C stops both.
*/

#include <Dwenguino.h>
#include <DwenguinoMotor.h>

DCMotor motors[2] = {DCMotor(MOTOR_1_0, MOTOR_1_1), DCMotor(MOTOR_2_0, MOTOR_2_1)};
int speeds[2] = {0, 0};
int selected = 0;

void setup() {
  initDwenguino();
  motors[0].init();
  motors[1].init();
}

void loop() {
  int newSpeeds[2] = {speeds[0], speeds[1]};
  if (digitalRead(SW_W) == PRESSED) selected = 0;
  if (digitalRead(SW_E) == PRESSED) selected = 1;
  if (digitalRead(SW_N) == PRESSED) newSpeeds[selected] += 5;
  if (digitalRead(SW_S) == PRESSED) newSpeeds[selected] -= 5;
  if (digitalRead(SW_C) == PRESSED) newSpeeds[0] = newSpeeds[1] = 0;

  for (int m = 0; m < 2; m++) {
    newSpeeds[m] = constrain(newSpeeds[m], -255, 255);
    if (newSpeeds[m] != speeds[m]) {
      speeds[m] = newSpeeds[m];
      motors[m].setSpeed(speeds[m]);
    }
  }

  bool fault = digitalRead(MOT_FAULT) == LOW;

  dwenguinoLCD.setCursor(0, 0);
  dwenguinoLCD.printf("M1 %+4d  M2 %+4d", speeds[0], speeds[1]);
  dwenguinoLCD.setCursor(0, 1);
  dwenguinoLCD.printf("Motor %d   %s", selected + 1, fault ? "FAULT" : "     ");
  delay(50);
}
