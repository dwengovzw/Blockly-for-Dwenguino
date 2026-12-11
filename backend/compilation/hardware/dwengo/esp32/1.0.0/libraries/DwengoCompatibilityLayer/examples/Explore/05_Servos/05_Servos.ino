/*
  Explore the Dwenguino v3: servos

  Two servo connectors: SERVO_1 (GPIO40) and SERVO_2 (GPIO41). The Servo
  library turns a servo to an angle with write(0 .. 180).

  Both servos sweep once; then N and S turn servo 1, E and W servo 2, and C
  centres both.
*/

#include <Dwenguino.h>
#include <Servo.h>

Servo servo1;
Servo servo2;
int angle1 = 90;
int angle2 = 90;

void show() {
  dwenguinoLCD.setCursor(0, 0);
  dwenguinoLCD.printf("Servo 1: %3d", angle1);
  dwenguinoLCD.setCursor(0, 1);
  dwenguinoLCD.printf("Servo 2: %3d", angle2);
}

void setup() {
  initDwenguino();
  servo1.attach(SERVO_1);
  servo2.attach(SERVO_2);

  dwenguinoLCD.print("Sweep");
  for (int angle = 0; angle <= 180; angle += 2) {
    servo1.write(angle);
    servo2.write(180 - angle);
    delay(20);
  }
  servo1.write(angle1);
  servo2.write(angle2);

  dwenguinoLCD.clear();
  show();
}

void loop() {
  int new1 = angle1;
  int new2 = angle2;
  if (digitalRead(SW_N) == PRESSED) new1 += 2;
  if (digitalRead(SW_S) == PRESSED) new1 -= 2;
  if (digitalRead(SW_E) == PRESSED) new2 += 2;
  if (digitalRead(SW_W) == PRESSED) new2 -= 2;
  if (digitalRead(SW_C) == PRESSED) new1 = new2 = 90;
  new1 = constrain(new1, 0, 180);
  new2 = constrain(new2, 0, 180);

  if (new1 != angle1 || new2 != angle2) {
    angle1 = new1;
    angle2 = new2;
    servo1.write(angle1);
    servo2.write(angle2);
    show();
  }
  delay(20);
}
