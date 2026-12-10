/*
  Explore the Dwenguino v3: touch inputs

  The ESP32-S3 senses a touch on A0 .. A7 (touch channels T1 .. T8, GPIO1 ..
  GPIO8). Connect a wire or a piece of aluminium foil to one of them and
  touch it. touchRead() returns a value that rises when the pad is touched.

  At start the sketch measures each pad untouched, so don't touch them then.
  After that, LEDn lights while An is touched. The Serial Monitor (115200
  baud) shows the raw values, to choose your own threshold.
*/

#include <Dwenguino.h>

const uint8_t pads[] = {T1, T2, T3, T4, T5, T6, T7, T8};
touch_value_t untouched[8];

void setup() {
  initDwenguino();
  Serial.begin(115200);

  dwenguinoLCD.print("Calibrating ...");
  for (int i = 0; i < 8; i++) {
    uint32_t sum = 0;
    for (int n = 0; n < 8; n++) {
      sum += touchRead(pads[i]);
    }
    untouched[i] = sum / 8;
  }

  dwenguinoLCD.clear();
  dwenguinoLCD.print("Touch A0 .. A7");
}

void loop() {
  uint8_t touched = 0;
  for (int i = 0; i < 8; i++) {
    touch_value_t value = touchRead(pads[i]);
    // touched: 10 % above the untouched value
    if (value > untouched[i] + untouched[i] / 10) {
      touched |= 1 << i;
    }
    Serial.printf("A%d:%lu ", i, (unsigned long)value);
  }
  Serial.println();

  LEDS = touched;

  dwenguinoLCD.setCursor(0, 1);
  for (int i = 0; i < 8; i++) {
    dwenguinoLCD.print(touched & (1 << i) ? (char)('0' + i) : '.');
    dwenguinoLCD.print(' ');
  }
  delay(100);
}
