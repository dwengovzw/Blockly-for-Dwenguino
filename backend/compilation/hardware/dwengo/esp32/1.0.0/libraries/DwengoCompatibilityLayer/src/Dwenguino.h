/* ---------------------------------------------------------------------------
        Dwenguino Compatibility Layer - Dwenguino v3 (ESP32-S3)

        Dwengo vzw (www.dwengo.org)
* --------------------------------------------------------------------------- */

#ifndef Dwenguino_h
#define Dwenguino_h

#include <Arduino.h>

#ifndef BOARD_DWENGUINO_V3
#error "This Dwenguino library supports the Dwenguino v3 board (dwengo:esp32:dwenguino_v3) only"
#endif

#include "DwenguinoLCD.h"
#include "DwenguinoMotor.h"

#define PRESSED 0

/**
 * \brief Initialize Dwenguino board
 *
 * Starts the private I2C bus, turns all LEDS off, switches the LCD backlight
 * on, initializes and clears the LCD, enables all switches and sets BUZZER.
 */
void initDwenguino();

/**
 * \brief The eight LEDs LED0..LED7 as one byte, bit n is LEDn.
 *
 * Works like the LEDS port register of the original Dwenguino:
 * LEDS = 0b10101010; LEDS |= 0x01; LEDS <<= 1; uint8_t v = LEDS;
 */
class LEDRegister {
public:
  operator uint8_t() const;
  uint8_t operator=(uint8_t v);
  uint8_t operator|=(uint8_t v);
  uint8_t operator&=(uint8_t v);
  uint8_t operator^=(uint8_t v);
  uint8_t operator<<=(uint8_t v);
  uint8_t operator>>=(uint8_t v);
};

extern LEDRegister LEDS;

#endif
