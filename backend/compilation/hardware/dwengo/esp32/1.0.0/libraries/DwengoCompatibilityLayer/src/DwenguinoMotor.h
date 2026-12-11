/* ---------------------------------------------------------------------------
        Dwenguino Compatibility Layer - Dwenguino v3 (ESP32-S3)

        DC motors on the DRV8847: PWM on MOTOR_n_0 (GPIO), direction on
        MOTOR_n_1 (expander pin).
* --------------------------------------------------------------------------- */

#ifndef DwenguinoMotor_h
#define DwenguinoMotor_h

#include <Arduino.h>

class DCMotor {
public:
  DCMotor(uint8_t motor_PWM_pin, uint8_t motor_DIR_pin);
  void init();
  void setSpeed(int speed);  // -255 .. 255

private:
  void writeDuty(int duty);

  uint8_t _motor_PWM, _motor_DIR;
  int currentSpeed;
  bool initialized;
};

#endif
