/*
  Explore the Dwenguino v3: board test

  Goes through the parts of the board one by one; the LCD says what to look
  for or what to do, and C goes to the next step. Connect servos and motors
  to see them move; the buzzer needs jumper JP1. The Serial Monitor (115200
  baud) logs the steps.
*/

#include <Wire.h>
#include <Dwenguino.h>
#include <DwenguinoMotor.h>
#include <Servo.h>
#include <Pitches.h>

Servo servo1;
Servo servo2;
DCMotor motor1(MOTOR_1_0, MOTOR_1_1);
DCMotor motor2(MOTOR_2_0, MOTOR_2_1);

bool centerWasPressed = true;  // a C still held from the last step is no press

// True once per press of C.
bool nextPressed() {
  bool pressed = digitalRead(SW_C) == PRESSED;
  bool press = pressed && !centerWasPressed;
  centerWasPressed = pressed;
  return press;
}

// Waits ms milliseconds; returns true as soon as C is pressed.
bool waitOrNext(unsigned long ms) {
  unsigned long start = millis();
  do {
    if (nextPressed()) {
      return true;
    }
    delay(10);
  } while (millis() - start < ms);
  return false;
}

void waitForNext() {
  while (!waitOrNext(1000)) {
  }
}

void showStep(const char *line0, const char *line1) {
  dwenguinoLCD.clear();
  dwenguinoLCD.print(line0);
  dwenguinoLCD.setCursor(0, 1);
  dwenguinoLCD.print(line1);
  Serial.printf("%s: %s\n", line0, line1);
}

bool i2cAnswers(TwoWire &bus, uint8_t address) {
  bus.beginTransmission(address);
  return bus.endTransmission() == 0;
}

void testLeds() {
  showStep("1 LEDs", "All run? C: next");
  pinMode(LED13, OUTPUT);
  for (int i = 0; !waitOrNext(150); i++) {
    LEDS = 1 << (i % 8);
    digitalWrite(LED13, i % 2);
  }
  LEDS = 0;
  digitalWrite(LED13, LOW);
}

void testBacklight() {
  showStep("2 Backlight", "Blinks? C: next");
  bool on = true;
  while (!waitOrNext(500)) {
    on = !on;
    if (on) {
      dwenguinoLCD.backlightOn();
    } else {
      dwenguinoLCD.backlightOff();
    }
  }
  dwenguinoLCD.backlightOn();
}

void testButtons() {
  const uint8_t pins[] = {SW_N, SW_E, SW_S, SW_W};
  const char names[] = "NESW";
  bool done[4] = {false, false, false, false};
  int remaining = 4;

  showStep("3 Buttons", "Press N E S W");
  while (remaining > 0) {
    for (int i = 0; i < 4; i++) {
      if (!done[i] && digitalRead(pins[i]) == PRESSED) {
        done[i] = true;
        remaining--;
        LEDS |= 1 << i;
        Serial.printf("Button %c ok\n", names[i]);

        dwenguinoLCD.setCursor(0, 1);
        dwenguinoLCD.print("Press           ");
        dwenguinoLCD.setCursor(6, 1);
        for (int j = 0; j < 4; j++) {
          if (!done[j]) {
            dwenguinoLCD.print(names[j]);
            dwenguinoLCD.print(' ');
          }
        }
      }
    }
    delay(10);
  }
  LEDS = 0;
  showStep("3 Buttons ok", "C: next");
  waitForNext();
}

void testBuzzer() {
  const unsigned int notes[] = {NOTE_C5, NOTE_E5, NOTE_G5, NOTE_C6};
  showStep("4 Buzzer (JP1)", "Sound? C: next");
  for (int i = 0; !waitOrNext(250); i++) {
    tone(BUZZER, notes[i % 4], 200);
  }
  noTone(BUZZER);
}

void testServos() {
  showStep("5 Servos", "Sweep? C: next");
  servo1.attach(SERVO_1);
  servo2.attach(SERVO_2);
  int angle = 0;
  int step = 3;
  while (!waitOrNext(20)) {
    servo1.write(angle);
    servo2.write(180 - angle);
    angle += step;
    if (angle >= 180 || angle <= 0) {
      step = -step;
    }
  }
  servo1.write(90);
  servo2.write(90);
  delay(300);
  servo1.detach();
  servo2.detach();
}

void testMotors() {
  showStep("6 Motors", "");
  int speed = 0;
  int step = 5;
  while (!waitOrNext(50)) {
    motor1.setSpeed(speed);
    motor2.setSpeed(-speed);
    dwenguinoLCD.setCursor(0, 1);
    dwenguinoLCD.printf("%+4d %-5s C:next", speed, digitalRead(MOT_FAULT) == LOW ? "FAULT" : "");
    speed += step;
    if (speed >= 255 || speed <= -255) {
      step = -step;
    }
  }
  motor1.setSpeed(0);
  motor2.setSpeed(0);
}

void testSupply() {
  char line[17];
  float vin = analogReadMilliVolts(PIN_VIN_SENSE) * VIN_SENSE_RATIO / 1000.0f;
  snprintf(line, sizeof(line), "%.2f V  %.0f C", vin, temperatureRead());
  showStep("7 VIN, chip temp", line);
  waitForNext();
}

void testI2C() {
  char line0[17];
  char line1[17];
  int qwiic = 0;
  for (uint8_t address = 0x08; address < 0x78; address++) {
    if (i2cAnswers(Wire, address)) {
      qwiic++;
    }
  }
  snprintf(line0, sizeof(line0), "8 IO %s LCD %s", i2cAnswers(Wire1, 0x20) ? "ok" : "NO", i2cAnswers(Wire1, 0x3E) ? "ok" : "NO");
  snprintf(line1, sizeof(line1), "Qwiic: %d found", qwiic);
  showStep(line0, line1);
  waitForNext();
}

void setup() {
  initDwenguino();
  Serial.begin(115200);
  Wire.begin();  // Qwiic bus
}

void loop() {
  testLeds();
  testBacklight();
  testButtons();
  testBuzzer();
  testServos();
  testMotors();
  testSupply();
  testI2C();
  showStep("Test done", "C: again");
  waitForNext();
}
