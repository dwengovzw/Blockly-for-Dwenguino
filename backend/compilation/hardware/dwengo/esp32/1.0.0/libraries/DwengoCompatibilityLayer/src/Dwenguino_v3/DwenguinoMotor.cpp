/* ---------------------------------------------------------------------------
        Dwenguino Compatibility Layer - Dwenguino v3 (ESP32-S3)

        DRV8847 in 4-pin mode, same drive scheme as the original Dwenguino:
        forward = DIR low with PWM speed, reverse = DIR high with PWM 255 + speed.
* --------------------------------------------------------------------------- */

#include "../DwenguinoMotor.h"

namespace {

const uint32_t MOTOR_PWM_FREQUENCY = 20000;  // above the audible range
const uint8_t MOTOR_PWM_RESOLUTION = 8;

}  // namespace

// Global DCMotor objects are constructed before the hardware is ready, so the
// pins are set up by init() or by the first setSpeed().
DCMotor::DCMotor(uint8_t motor_PWM_pin, uint8_t motor_DIR_pin)
  : _motor_PWM(motor_PWM_pin), _motor_DIR(motor_DIR_pin), currentSpeed(0), initialized(false) {}

void DCMotor::init() {
  if (initialized) {
    return;
  }
  pinMode(_motor_DIR, OUTPUT);
  digitalWrite(_motor_DIR, LOW);
  if (!ledcAttach(_motor_PWM, MOTOR_PWM_FREQUENCY, MOTOR_PWM_RESOLUTION)) {
    // Once: init() is retried on every setSpeed() while it fails.
    static uint8_t reported = 0;
    uint8_t bit = (_motor_PWM == MOTOR_2_0) ? 2 : 1;
    if (!(reported & bit)) {
      reported |= bit;
      Serial.printf("DC motor on pin %u does not work: no free PWM channel. The board has 8 PWM channels "
                    "for all servos, motors, analogWrite() and tone() together.\n", _motor_PWM);
    }
    return;
  }
  writeDuty(0);
  initialized = true;
}

void DCMotor::writeDuty(int duty) {
  // LEDC full on is 2^resolution
  ledcWrite(_motor_PWM, duty >= 255 ? 256 : duty);
}

void DCMotor::setSpeed(int speed) {
  init();

  if (speed > 255) {
    speed = 255;
  }
  if (speed < -255) {
    speed = -255;
  }

  // On a change of direction, rest 1 ms
  if ((speed >= 0 && currentSpeed < 0) || (speed < 0 && currentSpeed > 0)) {
    digitalWrite(_motor_DIR, LOW);
    writeDuty(0);
    delayMicroseconds(1000);
  }

  if (speed >= 0) {
    digitalWrite(_motor_DIR, LOW);
    writeDuty(speed);
  } else {
    digitalWrite(_motor_DIR, HIGH);
    writeDuty(255 + speed);
  }
  currentSpeed = speed;
}
