/* ---------------------------------------------------------------------------
        Dwenguino Compatibility Layer - Dwenguino v3 (ESP32-S3)
* --------------------------------------------------------------------------- */

#include <Wire.h>
#include "DwenguinoExpander.h"

namespace dwenguino {

namespace {

const uint8_t TCA9555_ADDRESS = 0x20;
const uint8_t REG_INPUT = 0x00;
const uint8_t REG_OUTPUT = 0x02;
const uint8_t REG_CONFIG = 0x06;  // 1 = input

const uint32_t PRIVATE_BUS_FREQUENCY = 100000;

// Port 1: P13 (LCD_BL) high; P13, P14 (M2_DIR) and P15 (M1_DIR) outputs.
const uint8_t DEFAULT_OUTPUT[2] = {0x00, 0x08};
const uint8_t DEFAULT_CONFIG[2] = {0x00, 0xC7};

bool busStarted = false;
bool expanderStarted = false;
uint8_t output[2];
uint8_t config[2];

uint8_t portOf(uint8_t pin) {
  return (pin - DWENGUINO_EXPANDER_PIN_BASE) / 8;
}

uint8_t maskOf(uint8_t pin) {
  return 1 << ((pin - DWENGUINO_EXPANDER_PIN_BASE) % 8);
}

void writeRegister(uint8_t reg, uint8_t port, uint8_t value) {
  Wire1.beginTransmission(TCA9555_ADDRESS);
  Wire1.write(reg + port);
  Wire1.write(value);
  Wire1.endTransmission();
}

uint8_t readRegister(uint8_t reg, uint8_t port) {
  Wire1.beginTransmission(TCA9555_ADDRESS);
  Wire1.write(reg + port);
  if (Wire1.endTransmission(false) != 0 || Wire1.requestFrom(TCA9555_ADDRESS, (uint8_t)1) != 1) {
    return 0xFF;
  }
  return Wire1.read();
}

void ensureStarted() {
  if (!expanderStarted) {
    expanderBegin();
  }
}

}  // namespace

void privateBusBegin() {
  if (!busStarted) {
    Wire1.begin(SDA1, SCL1, PRIVATE_BUS_FREQUENCY);
    busStarted = true;
  }
}

void expanderBegin() {
  privateBusBegin();
  for (uint8_t port = 0; port < 2; port++) {
    output[port] = DEFAULT_OUTPUT[port];
    config[port] = DEFAULT_CONFIG[port];
    writeRegister(REG_OUTPUT, port, output[port]);
    writeRegister(REG_CONFIG, port, config[port]);
  }
  expanderStarted = true;
}

bool isExpanderPin(uint8_t pin) {
  return pin >= DWENGUINO_EXPANDER_PIN_BASE && pin < DWENGUINO_EXPANDER_PIN_BASE + 16;
}

void expanderPinMode(uint8_t pin, uint8_t mode) {
  ensureStarted();
  uint8_t port = portOf(pin);
  uint8_t value = ((mode & OUTPUT) == OUTPUT) ? (config[port] & ~maskOf(pin)) : (config[port] | maskOf(pin));
  if (value != config[port]) {
    config[port] = value;
    writeRegister(REG_CONFIG, port, value);
  }
}

void expanderWrite(uint8_t pin, uint8_t val) {
  uint8_t port = portOf(pin);
  ensureStarted();
  expanderWritePort(port, val ? (output[port] | maskOf(pin)) : (output[port] & ~maskOf(pin)));
}

int expanderRead(uint8_t pin) {
  ensureStarted();
  return (readRegister(REG_INPUT, portOf(pin)) & maskOf(pin)) ? HIGH : LOW;
}

void expanderWritePort(uint8_t port, uint8_t value) {
  ensureStarted();
  if (value != output[port]) {
    output[port] = value;
    writeRegister(REG_OUTPUT, port, value);
  }
}

uint8_t expanderOutputPort(uint8_t port) {
  ensureStarted();
  return output[port];
}

}  // namespace dwenguino
