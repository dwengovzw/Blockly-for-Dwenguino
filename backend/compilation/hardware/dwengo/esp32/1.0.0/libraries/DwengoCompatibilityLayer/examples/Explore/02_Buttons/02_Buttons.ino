/*
  Explore the Dwenguino v3: buttons

  Five push buttons: SW_N (north), SW_E (east), SW_S (south), SW_W (west) and
  SW_C (center). initDwenguino() makes them inputs; digitalRead() returns
  PRESSED (LOW) while a button is held down.

  The LCD shows the last button pressed and how many presses there have been,
  LED0 .. LED4 which buttons are down right now. The Serial Monitor (115200
  baud) logs every press.

  Two buttons also start a bootloader: SW_C held while you press RESET starts
  the ESP32-S3's ROM bootloader, SW_S pressed right after RESET starts TinyUF2.
*/

#include <Dwenguino.h>

struct Button {
  uint8_t pin;
  const char *name;
};

const Button buttons[] = {
  {SW_N, "North"}, {SW_E, "East"}, {SW_S, "South"}, {SW_W, "West"}, {SW_C, "Center"},
};
const int BUTTON_COUNT = sizeof(buttons) / sizeof(buttons[0]);

bool wasPressed[BUTTON_COUNT];
unsigned long presses = 0;

void setup() {
  initDwenguino();
  Serial.begin(115200);
  dwenguinoLCD.print("Press a button");
}

void loop() {
  uint8_t down = 0;
  for (int i = 0; i < BUTTON_COUNT; i++) {
    bool pressed = digitalRead(buttons[i].pin) == PRESSED;
    if (pressed) {
      down |= 1 << i;
    }
    // Count a press when the button goes down, not all the time it is held.
    if (pressed && !wasPressed[i]) {
      presses++;
      dwenguinoLCD.clear();
      dwenguinoLCD.print(buttons[i].name);
      dwenguinoLCD.setCursor(0, 1);
      dwenguinoLCD.print("Presses: ");
      dwenguinoLCD.print(presses);
      Serial.printf("%s pressed (%lu presses)\n", buttons[i].name, presses);
    }
    wasPressed[i] = pressed;
  }
  LEDS = down;
  delay(20);  // skip the contact bounce of the buttons
}
