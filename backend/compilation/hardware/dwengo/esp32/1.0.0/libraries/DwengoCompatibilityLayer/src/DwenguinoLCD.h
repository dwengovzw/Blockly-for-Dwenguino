/* ---------------------------------------------------------------------------
        Dwenguino Compatibility Layer - Dwenguino v3 (ESP32-S3)

        1602 LCD with an AiP31068L I2C controller (address 0x3E) on Wire1,
        driven by LiquidCrystal_AIP31068. Same API as the LiquidCrystal based
        dwenguinoLCD of the original Dwenguino.
* --------------------------------------------------------------------------- */

#ifndef DwenguinoLCD_h
#define DwenguinoLCD_h

#include <Arduino.h>
#include <Wire.h>
#include <LiquidCrystal_AIP31068_I2C.h>

#define DWENGUINO_LCD_I2C_ADDRESS 0x3E

class BufferedLCD : public LiquidCrystal_AIP31068_I2C {
public:
  BufferedLCD();

  // Only the 2 rows of the display: a larger row selects the last one.
  void setCursor(uint8_t col, uint8_t row);

  // The backlight is expander pin LCD_BL.
  void backlightOn(void);
  void backlightOff(void);

private:
  static const uint8_t MAX_LCD_ROWS = 2;
};

extern BufferedLCD dwenguinoLCD;

#endif
