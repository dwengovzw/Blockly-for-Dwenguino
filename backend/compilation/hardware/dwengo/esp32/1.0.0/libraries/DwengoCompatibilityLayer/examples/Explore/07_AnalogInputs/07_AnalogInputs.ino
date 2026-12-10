/*
  Explore the Dwenguino v3: analog inputs

  A0 .. A7 on the expansion header (GPIO1 .. GPIO8) are analog inputs of the
  ESP32-S3. analogRead() returns 0 .. 4095, analogReadMilliVolts() the
  voltage in mV (0 .. about 3100 mV). Never connect more than 3.3 V.

  W and E choose an input: the LCD shows its value and LED0 .. LED7 light up
  as a bar. The Serial Monitor or Serial Plotter (115200 baud) shows all
  eight. An input with nothing connected reads random values.
*/

#include <Dwenguino.h>

const uint8_t inputs[] = {A0, A1, A2, A3, A4, A5, A6, A7};
int selected = 0;
unsigned long lastPrint = 0;

void waitForRelease(uint8_t button) {
  while (digitalRead(button) == PRESSED) {
    delay(10);
  }
}

void setup() {
  initDwenguino();
  Serial.begin(115200);
}

void loop() {
  if (digitalRead(SW_W) == PRESSED) {
    selected = (selected + 7) % 8;
    waitForRelease(SW_W);
  }
  if (digitalRead(SW_E) == PRESSED) {
    selected = (selected + 1) % 8;
    waitForRelease(SW_E);
  }

  int milliVolts = analogReadMilliVolts(inputs[selected]);
  int raw = analogRead(inputs[selected]);

  dwenguinoLCD.setCursor(0, 0);
  dwenguinoLCD.printf("A%d: %4d mV     ", selected, milliVolts);
  dwenguinoLCD.setCursor(0, 1);
  dwenguinoLCD.printf("analogRead %4d ", raw);

  // 0 .. 8 LEDs for 0 .. 3.3 V
  int lit = constrain(milliVolts * 9 / 3300, 0, 8);
  LEDS = (1 << lit) - 1;

  // name:value pairs for the Serial Plotter
  if (millis() - lastPrint >= 200) {
    lastPrint = millis();
    for (int i = 0; i < 8; i++) {
      Serial.printf("A%d:%d ", i, (int)analogReadMilliVolts(inputs[i]));
    }
    Serial.println();
  }
  delay(50);
}
