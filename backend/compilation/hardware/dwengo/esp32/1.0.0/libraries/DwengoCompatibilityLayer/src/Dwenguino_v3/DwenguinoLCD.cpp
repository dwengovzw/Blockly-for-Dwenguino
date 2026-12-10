/* ---------------------------------------------------------------------------
        Dwenguino Compatibility Layer - Dwenguino v3 (ESP32-S3)
* --------------------------------------------------------------------------- */

#include "../DwenguinoLCD.h"
#include "DwenguinoExpander.h"

BufferedLCD dwenguinoLCD;

BufferedLCD::BufferedLCD() : LiquidCrystal_AIP31068_I2C(DWENGUINO_LCD_I2C_ADDRESS, 16, MAX_LCD_ROWS, Wire1) {}

void BufferedLCD::setCursor(uint8_t col, uint8_t row) {
  if (row >= MAX_LCD_ROWS) {
    row = MAX_LCD_ROWS - 1;
  }
  LiquidCrystal_AIP31068_I2C::setCursor(col, row);
}

void BufferedLCD::backlightOn(void) {
  dwenguino::expanderWrite(LCD_BL, HIGH);
}

void BufferedLCD::backlightOff(void) {
  dwenguino::expanderWrite(LCD_BL, LOW);
}
