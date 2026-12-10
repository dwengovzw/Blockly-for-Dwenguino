/* ---------------------------------------------------------------------------
        Servo for ESP32 (LEDC), Arduino Servo API

        Dwengo vzw (www.dwengo.org)
* --------------------------------------------------------------------------- */

#ifndef Servo_h
#define Servo_h

#include <Arduino.h>

#define MIN_PULSE_WIDTH     544   // shortest pulse sent to a servo (us)
#define MAX_PULSE_WIDTH     2400  // longest pulse sent to a servo (us)
#define DEFAULT_PULSE_WIDTH 1500  // default pulse width when attached (us)
#define REFRESH_INTERVAL    20000 // servo period (us)

#define INVALID_SERVO 255

class Servo {
public:
  Servo();
  ~Servo();

  // Returns the pin, or INVALID_SERVO on failure. Attaching again to the same
  // pin keeps the current pulse.
  uint8_t attach(int pin);
  uint8_t attach(int pin, int min, int max);
  void detach();

  // Below MIN_PULSE_WIDTH the value is an angle in degrees (0..180),
  // otherwise a pulse width in microseconds.
  void write(int value);
  void writeMicroseconds(int value);

  int read();
  int readMicroseconds();
  bool attached();

private:
  void output();

  int _pin;
  int _minUs;
  int _maxUs;
  int _us;
};

#endif
