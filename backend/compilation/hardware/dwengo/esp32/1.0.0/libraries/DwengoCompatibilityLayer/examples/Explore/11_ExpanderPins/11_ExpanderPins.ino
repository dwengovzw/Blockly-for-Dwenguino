/*
  Explore the Dwenguino v3: expander pins on the header

  Three pins of the TCA9555 I/O expander are free for your own use: EXP_P10,
  EXP_P11 and EXP_P12 on the expansion header (EXP22, EXP24, EXP26).
  pinMode(), digitalWrite() and digitalRead() work on them as on GPIO pins,
  but over I2C: slower, not from an interrupt, and without analogRead() or
  PWM.

  Connect an LED with a series resistor from EXP_P10 to GND: it blinks.
  EXP_P11 and EXP_P12 are inputs, shown on the LCD: connect them to GND or
  3.3 V. An input with nothing connected reads random values.
*/

#include <Dwenguino.h>

bool ledOn = false;
unsigned long lastToggle = 0;

void setup() {
  initDwenguino();
  pinMode(EXP_P10, OUTPUT);
  pinMode(EXP_P11, INPUT);
  pinMode(EXP_P12, INPUT);
}

void loop() {
  if (millis() - lastToggle >= 500) {
    lastToggle = millis();
    ledOn = !ledOn;
    digitalWrite(EXP_P10, ledOn ? HIGH : LOW);
  }

  dwenguinoLCD.setCursor(0, 0);
  dwenguinoLCD.printf("P10 output %-4s", ledOn ? "HIGH" : "LOW");
  dwenguinoLCD.setCursor(0, 1);
  dwenguinoLCD.printf("P11 %d   P12 %d", digitalRead(EXP_P11), digitalRead(EXP_P12));
  delay(50);
}
