/* ---------------------------------------------------------------------------
        Servo for ESP32 (LEDC), Arduino Servo API

        Dwengo vzw (www.dwengo.org)
* --------------------------------------------------------------------------- */

#include "Servo.h"

namespace {

// Print why a servo does not move, once per pin: the ESP32-S3 has 8 PWM channels
// (and 4 PWM timers), shared by Servo, analogWrite(), tone() and the DC motors.
void reportAttachFailure(int pin) {
  static uint64_t reported = 0;
  if (pin < 0 || pin >= 64 || (reported & (1ULL << pin))) {
    return;
  }
  reported |= 1ULL << pin;
  Serial.printf("Servo on pin %d does not work: no free PWM channel. The board has 8 PWM channels "
                "for all servos, motors, analogWrite() and tone() together.\n", pin);
}

}  // namespace

namespace {

const uint32_t SERVO_FREQUENCY = 1000000 / REFRESH_INTERVAL;  // 50 Hz
const uint8_t SERVO_RESOLUTION = 14;

}  // namespace

Servo::Servo() : _pin(-1), _minUs(MIN_PULSE_WIDTH), _maxUs(MAX_PULSE_WIDTH), _us(DEFAULT_PULSE_WIDTH) {}

Servo::~Servo() {
  detach();
}

uint8_t Servo::attach(int pin) {
  return attach(pin, MIN_PULSE_WIDTH, MAX_PULSE_WIDTH);
}

uint8_t Servo::attach(int pin, int min, int max) {
  _minUs = min;
  _maxUs = max;
  if (pin == _pin) {
    return pin;
  }
  detach();
  if (pin < 0 || !ledcAttach(pin, SERVO_FREQUENCY, SERVO_RESOLUTION)) {
    reportAttachFailure(pin);
    return INVALID_SERVO;
  }
  _pin = pin;
  output();
  return pin;
}

void Servo::detach() {
  if (_pin >= 0) {
    ledcDetach(_pin);
    _pin = -1;
  }
}

void Servo::write(int value) {
  if (value < MIN_PULSE_WIDTH) {
    value = constrain(value, 0, 180);
    value = map(value, 0, 180, _minUs, _maxUs);
  }
  writeMicroseconds(value);
}

void Servo::writeMicroseconds(int value) {
  _us = constrain(value, _minUs, _maxUs);
  output();
}

int Servo::read() {
  return map(_us + 1, _minUs, _maxUs, 0, 180);
}

int Servo::readMicroseconds() {
  return _us;
}

bool Servo::attached() {
  return _pin >= 0;
}

void Servo::output() {
  if (_pin >= 0) {
    ledcWrite(_pin, (uint32_t)_us * (1 << SERVO_RESOLUTION) / REFRESH_INTERVAL);
  }
}
