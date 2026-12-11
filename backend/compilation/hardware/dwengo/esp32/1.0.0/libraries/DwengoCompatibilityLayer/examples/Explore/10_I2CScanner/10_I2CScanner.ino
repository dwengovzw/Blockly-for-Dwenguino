/*
  Explore the Dwenguino v3: I2C buses

  The board has two I2C buses:
  - Wire, the public bus on the Qwiic connector and EXP5/EXP7 (SDA GPIO35,
    SCL GPIO34, 3.3 V). Connect your own I2C sensors here.
  - Wire1, the private bus (SDA1 GPIO47, SCL1 GPIO48) with the TCA9555 I/O
    expander (0x20) and the LCD (0x3E). initDwenguino() starts it.

  Every 2 seconds the sketch lists the devices on both buses on the LCD and
  the Serial Monitor (115200 baud). Plug in a Qwiic sensor to see it appear.
*/

#include <Wire.h>
#include <Dwenguino.h>

// Lists the addresses that answer on one LCD row: a label and up to three
// addresses, then '+' if there are more.
void scan(TwoWire &bus, const char *label, uint8_t row) {
  int found = 0;
  size_t column = 0;
  dwenguinoLCD.setCursor(0, row);
  column += dwenguinoLCD.print(label);
  Serial.printf("%s:", label);

  for (uint8_t address = 0x08; address < 0x78; address++) {
    bus.beginTransmission(address);
    if (bus.endTransmission() == 0) {
      if (found < 3) {
        column += dwenguinoLCD.printf(" %02X", address);
      } else if (found == 3) {
        column += dwenguinoLCD.print('+');
      }
      Serial.printf(" 0x%02X", address);
      found++;
    }
  }

  if (found == 0) {
    column += dwenguinoLCD.print(" none");
    Serial.print(" none");
  }
  // Clear what an earlier, longer list left on the row.
  for (; column < 16; column++) {
    dwenguinoLCD.print(' ');
  }
  Serial.println();
}

void setup() {
  initDwenguino();
  Serial.begin(115200);
  Wire.begin();  // Qwiic: SDA and SCL
}

void loop() {
  scan(Wire1, "Board", 0);
  scan(Wire, "Qwiic", 1);
  delay(2000);
}
