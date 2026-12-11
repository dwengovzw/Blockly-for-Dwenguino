#include <Wire.h>
#include <Dwenguino.h>

void setup() {
  initDwenguino();  // initialize all dwenguino functionality
  pinMode(LED13, OUTPUT);

  dwenguinoLCD.clear();
  dwenguinoLCD.print("Welcome to");
  dwenguinoLCD.setCursor(0, 1);
  dwenguinoLCD.print("Dwenguino v3");
}

void loop() {
  digitalWrite(LED13, HIGH);
  LEDS = 0b10101010;
  delay(1000);
  digitalWrite(LED13, LOW);
  LEDS = 0b01010101;
  delay(1000);
}
