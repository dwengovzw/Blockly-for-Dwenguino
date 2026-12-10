/*
  Explore the Dwenguino v3: LEDs

  The board has nine LEDs of its own:
  - LED13 (also called LED_BUILTIN) on GPIO12 of the ESP32-S3.
  - LED0 .. LED7, a row of eight LEDs on port 0 of the TCA9555 I/O expander.

  pinMode() and digitalWrite() work on all of them. LED0 .. LED7 can also be
  written at once through LEDS, a byte in which bit n is LEDn.
*/

#include <Dwenguino.h>

void showStep(const char *text) {
  dwenguinoLCD.clear();
  dwenguinoLCD.print("LEDs");
  dwenguinoLCD.setCursor(0, 1);
  dwenguinoLCD.print(text);
}

void setup() {
  initDwenguino();  // also turns LED0 .. LED7 off
  pinMode(LED13, OUTPUT);
}

void loop() {
  // LED13 is an ordinary GPIO pin.
  showStep("LED13 blinks");
  for (int i = 0; i < 4; i++) {
    digitalWrite(LED13, HIGH);
    delay(250);
    digitalWrite(LED13, LOW);
    delay(250);
  }

  // LED0 .. LED7 one at a time: LED0 + i is LEDi.
  showStep("digitalWrite()");
  for (int i = 0; i < 8; i++) {
    digitalWrite(LED0 + i, HIGH);
    delay(150);
    digitalWrite(LED0 + i, LOW);
  }

  // All eight at once: count from 0 to 255 in binary.
  showStep("LEDS = 0 .. 255");
  for (int value = 0; value < 256; value++) {
    LEDS = value;
    delay(20);
  }

  // Move one lit LED back and forth with the shift operators.
  showStep("LEDS <<= 1");
  LEDS = 0b00000001;
  for (int i = 0; i < 7; i++) {
    delay(100);
    LEDS <<= 1;
  }
  showStep("LEDS >>= 1");
  for (int i = 0; i < 7; i++) {
    delay(100);
    LEDS >>= 1;
  }
  delay(100);

  // Invert all eight with exclusive or.
  showStep("LEDS ^= 0xFF");
  LEDS = 0b00001111;
  for (int i = 0; i < 6; i++) {
    delay(300);
    LEDS ^= 0xFF;
  }
  LEDS = 0;
}
