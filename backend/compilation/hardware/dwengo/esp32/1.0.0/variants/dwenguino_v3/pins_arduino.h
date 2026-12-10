#ifndef Pins_Arduino_h
#define Pins_Arduino_h

#include <stdint.h>
#include "soc/soc_caps.h"

// Dwenguino v3: ESP32-S3-MINI-1-N8 (8 MB flash, no PSRAM)

// TODO: placeholder USB IDs, keep them equal to boards.txt and the TinyUF2
// board.h until a PID is allocated.
#define USB_VID          0x303A
#define USB_PID          0x7002
#define USB_MANUFACTURER "Dwengo"
#define USB_PRODUCT      "Dwenguino v3"
#define USB_SERIAL       ""  // Empty string for MAC address

// LED13 (LD13), active high
#define LED_BUILTIN 12
#define BUILTIN_LED LED_BUILTIN  // backward compatibility
static const uint8_t LED13 = LED_BUILTIN;

// UART0 (J8 and EXP33/EXP35)
static const uint8_t TX = 43;
static const uint8_t RX = 44;

// Wire: public I2C bus on the Qwiic connector (3V3) and EXP5/EXP7
static const uint8_t SDA = 35;
static const uint8_t SCL = 34;

// Wire1: private I2C bus to the TCA9555 expander (0x20) and the LCD (0x3E).
// The Dwenguino library starts it in initDwenguino().
#define WIRE1_PIN_DEFINED 1
static const uint8_t SDA1 = 47;
static const uint8_t SCL1 = 48;

// SPI on EXP15/EXP11/EXP9/EXP13 (SCK shares LED13, like the Arduino Uno)
static const uint8_t SS = 10;
static const uint8_t MOSI = 11;
static const uint8_t SCK = 12;
static const uint8_t MISO = 13;

// Analog inputs on the EXP header (ADC1)
static const uint8_t A0 = 1;
static const uint8_t A1 = 2;
static const uint8_t A2 = 3;
static const uint8_t A3 = 4;
static const uint8_t A4 = 5;
static const uint8_t A5 = 6;
static const uint8_t A6 = 7;
static const uint8_t A7 = 8;

// Touch pads
static const uint8_t T1 = 1;
static const uint8_t T2 = 2;
static const uint8_t T3 = 3;
static const uint8_t T4 = 4;
static const uint8_t T5 = 5;
static const uint8_t T6 = 6;
static const uint8_t T7 = 7;
static const uint8_t T8 = 8;
static const uint8_t T9 = 9;
static const uint8_t T10 = 10;
static const uint8_t T11 = 11;
static const uint8_t T12 = 12;
static const uint8_t T13 = 13;
static const uint8_t T14 = 14;

// Supply voltage sense: VIN through a 100k/18k divider
#define PIN_VIN_SENSE   9
#define VIN_SENSE_RATIO ((100.0f + 18.0f) / 18.0f)

// Buttons, active low (PRESSED == 0), external pull-ups
static const uint8_t SW_C = 0;  // also the ROM download (BOOT) button
static const uint8_t SW_N = 36;
static const uint8_t SW_E = 37;
static const uint8_t SW_S = 38;  // also the TinyUF2 button
static const uint8_t SW_W = 39;

static const uint8_t BUZZER = 42;  // needs jumper JP1

static const uint8_t SERVO_1 = 40;
static const uint8_t SERVO_2 = 41;

// TCA9555 expander pins: numbers from 128 up, port 0 bit 0 is 128. pinMode(),
// digitalWrite() and digitalRead() reach them once the Dwenguino library is
// included and initDwenguino() has run.
#define DWENGUINO_EXPANDER_PIN_BASE 128
#define DWENGUINO_EXPANDER_PIN(port, bit) (DWENGUINO_EXPANDER_PIN_BASE + (port) * 8 + (bit))

static const uint8_t LED0 = DWENGUINO_EXPANDER_PIN(0, 0);
static const uint8_t LED1 = DWENGUINO_EXPANDER_PIN(0, 1);
static const uint8_t LED2 = DWENGUINO_EXPANDER_PIN(0, 2);
static const uint8_t LED3 = DWENGUINO_EXPANDER_PIN(0, 3);
static const uint8_t LED4 = DWENGUINO_EXPANDER_PIN(0, 4);
static const uint8_t LED5 = DWENGUINO_EXPANDER_PIN(0, 5);
static const uint8_t LED6 = DWENGUINO_EXPANDER_PIN(0, 6);
static const uint8_t LED7 = DWENGUINO_EXPANDER_PIN(0, 7);
static const uint8_t EXP_P10 = DWENGUINO_EXPANDER_PIN(1, 0);  // EXP22
static const uint8_t EXP_P11 = DWENGUINO_EXPANDER_PIN(1, 1);  // EXP24
static const uint8_t EXP_P12 = DWENGUINO_EXPANDER_PIN(1, 2);  // EXP26
static const uint8_t LCD_BL = DWENGUINO_EXPANDER_PIN(1, 3);   // also EXP28
static const uint8_t MOT_FAULT = DWENGUINO_EXPANDER_PIN(1, 7);  // DRV8847 nFAULT, active low

// DC motors (DRV8847): _0 is the PWM pin, _1 the direction pin
static const uint8_t MOTOR_1_0 = 45;
static const uint8_t MOTOR_1_1 = DWENGUINO_EXPANDER_PIN(1, 5);
static const uint8_t MOTOR_2_0 = 46;
static const uint8_t MOTOR_2_1 = DWENGUINO_EXPANDER_PIN(1, 4);

// SPI pin names of the original Dwenguino variant (used by the LED matrix blocks)
#define PIN_SPI_MISO MISO
#define PIN_SPI_MOSI MOSI
#define PIN_SPI_SCK  SCK
#define PIN_SPI_SS   SS

// Original Dwenguino digital pins D0..D23, by position on the EXP connector: Dn is the
// v3 pin on the same connector pin as Arduino pin n of the original Dwenguino (v2.0).
// Programs for the original board that use these names (or the function names
// below) keep driving the same connector pins. D20..D23 are expander pins:
// digital only (no PWM, no analog, not from interrupts).
static const uint8_t D0 = RX;          // EXP35
static const uint8_t D1 = TX;          // EXP33
static const uint8_t D2 = MOSI;        // EXP31
static const uint8_t D3 = 14;          // EXP29
static const uint8_t D4 = 15;          // EXP27
static const uint8_t D5 = 16;          // EXP25
static const uint8_t D6 = 17;          // EXP23
static const uint8_t D7 = 18;          // EXP21
static const uint8_t D8 = 21;          // EXP19
static const uint8_t D9 = 26;          // EXP17
static const uint8_t D10 = SS;         // EXP15
static const uint8_t D11 = 33;         // EXP13
static const uint8_t D12 = MISO;       // EXP11
static const uint8_t D13 = LED13;      // EXP9 (also SCK)
static const uint8_t D14 = SCL;        // EXP7
static const uint8_t D15 = SDA;        // EXP5
static const uint8_t D16 = SW_N;       // EXP36
static const uint8_t D17 = SW_E;       // EXP34
static const uint8_t D18 = SW_S;       // EXP32
static const uint8_t D19 = SW_W;       // EXP30
static const uint8_t D20 = LCD_BL;     // EXP28
static const uint8_t D21 = EXP_P12;    // EXP26
static const uint8_t D22 = EXP_P11;    // EXP24
static const uint8_t D23 = EXP_P10;    // EXP22

// Expansion boards of the original Dwenguino (social robot, sensor boards): the same
// connector pins as on the original board.
#define RGB_1_R D11
#define RGB_1_G D14
#define RGB_1_B D15
#define RGB_2_R A6
#define RGB_2_G A5
#define RGB_2_B A4
#define RGB_3_R A3
#define RGB_3_G A2
#define RGB_3_B A1
#define SERVO_3 D19
#define SERVO_4 D18
#define SERVO_5 D17
#define SERVO_6 D16
#define SOUND_1 A4
#define SONAR_1_TRIG A1
#define SONAR_1_ECHO A0
#define SONAR_2_TRIG A3
#define SONAR_2_ECHO A2

#endif /* Pins_Arduino_h */
