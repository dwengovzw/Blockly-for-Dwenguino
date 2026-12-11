#include <LiquidCrystal.h>
#include <Wire.h>
#include <Dwenguino.h>
#include <DwenguinoMotor.h>
#include <Servo.h>
#include <Pitches.h>

Servo servo1;
DCMotor motor1(MOTOR_1_0, MOTOR_1_1);

void setup() {
  initDwenguino();
  servo1.attach(SERVO_1);
  tone(BUZZER, NOTE_C5, 200);
}

void loop() {
  motor1.setSpeed(255);  // clockwise at full speed
  for (int pos = 0; pos <= 180; pos += 3) {
    servo1.write(pos);
    delay(15);
  }

  motor1.setSpeed(-255);  // counterclockwise at full speed
  for (int pos = 180; pos >= 0; pos -= 3) {
    servo1.write(pos);
    delay(15);
  }

  motor1.setSpeed(100);  // clockwise at intermediate speed
  delay(2000);
}
