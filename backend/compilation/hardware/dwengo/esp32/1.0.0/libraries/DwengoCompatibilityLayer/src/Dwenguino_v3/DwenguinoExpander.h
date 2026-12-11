/* ---------------------------------------------------------------------------
        Dwenguino Compatibility Layer - Dwenguino v3 (ESP32-S3)

        TCA9555 I/O expander (address 0x20) on the private I2C bus (Wire1):
        port 0 = LED0..LED7, port 1 = EXP_P10..EXP_P12, LCD_BL, M2_DIR,
        M1_DIR, (unused), MOT_FAULT.
* --------------------------------------------------------------------------- */

#ifndef DwenguinoExpander_h
#define DwenguinoExpander_h

#include <Arduino.h>

namespace dwenguino {

// Starts Wire1 on SDA1/SCL1 once.
void privateBusBegin();

// Writes the power-on state: LEDs off, LCD backlight on, motor directions low,
// the other pins inputs.
void expanderBegin();

bool isExpanderPin(uint8_t pin);
void expanderPinMode(uint8_t pin, uint8_t mode);
void expanderWrite(uint8_t pin, uint8_t val);
int expanderRead(uint8_t pin);

void expanderWritePort(uint8_t port, uint8_t value);
uint8_t expanderOutputPort(uint8_t port);

}  // namespace dwenguino

#endif
