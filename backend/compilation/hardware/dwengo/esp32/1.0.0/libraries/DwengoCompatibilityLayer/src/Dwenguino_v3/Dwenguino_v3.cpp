/* ---------------------------------------------------------------------------
        Dwenguino Compatibility Layer - Dwenguino v3 (ESP32-S3)
* --------------------------------------------------------------------------- */

#include "../Dwenguino.h"
#include "DwenguinoExpander.h"
#include "esp32-hal-periman.h"

LEDRegister LEDS;

void initDwenguino() {
  // LEDs off, LCD backlight on, motor directions low
  dwenguino::expanderBegin();

  // 8-bit interface, 16x2, display on and cleared
  dwenguinoLCD.init();

  pinMode(SW_W, INPUT_PULLUP);
  pinMode(SW_S, INPUT_PULLUP);
  pinMode(SW_E, INPUT_PULLUP);
  pinMode(SW_N, INPUT_PULLUP);
  pinMode(SW_C, INPUT_PULLUP);

  pinMode(BUZZER, OUTPUT);
  digitalWrite(BUZZER, LOW);
}

LEDRegister::operator uint8_t() const {
  return dwenguino::expanderOutputPort(0);
}

uint8_t LEDRegister::operator=(uint8_t v) {
  dwenguino::expanderWritePort(0, v);
  return v;
}

uint8_t LEDRegister::operator|=(uint8_t v) {
  return *this = *this | v;
}

uint8_t LEDRegister::operator&=(uint8_t v) {
  return *this = *this & v;
}

uint8_t LEDRegister::operator^=(uint8_t v) {
  return *this = *this ^ v;
}

uint8_t LEDRegister::operator<<=(uint8_t v) {
  return *this = *this << v;
}

uint8_t LEDRegister::operator>>=(uint8_t v) {
  return *this = *this >> v;
}

namespace {

// True when the pin is driving a PWM signal (analogWrite(), tone(), Servo, DCMotor).
bool ARDUINO_ISR_ATTR hasPwm(uint8_t pin) {
  return pin < SOC_GPIO_PIN_COUNT && perimanGetPinBus(pin, ESP32_BUS_TYPE_LEDC) != NULL;
}

}  // namespace

// The expander pins (DWENGUINO_EXPANDER_PIN_BASE and up) go through the
// TCA9555; every other pin goes to the core's GPIO functions. The core
// defines pinMode(), digitalWrite() and digitalRead() as weak aliases of these.
//
// PWM pins behave like on the original Dwenguino (AVR): pinMode(pin, OUTPUT)
// leaves a running PWM signal alone, and digitalWrite() stops it. In the ESP32
// core pinMode() would detach the PWM signal, so programs that call
// pinMode(pin, OUTPUT) before every analogWrite() or tone() (as the generated
// block code does) would restart the signal on every call.
extern "C" {

void __pinMode(uint8_t pin, uint8_t mode);
void __digitalWrite(uint8_t pin, uint8_t val);
int __digitalRead(uint8_t pin);

void pinMode(uint8_t pin, uint8_t mode) {
  if (dwenguino::isExpanderPin(pin)) {
    dwenguino::expanderPinMode(pin, mode);
  } else if (mode == OUTPUT && hasPwm(pin)) {
    return;
  } else {
    __pinMode(pin, mode);
  }
}

void ARDUINO_ISR_ATTR digitalWrite(uint8_t pin, uint8_t val) {
  if (dwenguino::isExpanderPin(pin)) {
    dwenguino::expanderWrite(pin, val);
  } else {
    if (hasPwm(pin)) {
      __pinMode(pin, OUTPUT);
    }
    __digitalWrite(pin, val);
  }
}

int ARDUINO_ISR_ATTR digitalRead(uint8_t pin) {
  if (dwenguino::isExpanderPin(pin)) {
    return dwenguino::expanderRead(pin);
  }
  return __digitalRead(pin);
}

}  // extern "C"
