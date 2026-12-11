# Dwenguino V3: hardware checklist

What the compile checks (`node backend/compilation/scripts/check_boards.mjs`) cannot
prove. Run these on a real board, ideally next to an original Dwenguino with the same
program. Download from the IDE with **Dwenguino V3** selected, then press RESET and,
within half a second, S. Copy `program.uf2` to the `DWENGUINO3` drive.

## Basics
- [ ] An empty program and the "clear board" button run; the LCD shows "Dwenguino ;)".
- [ ] The UF2 drive appears every time; after a program that hangs the USB port, holding C
      while pressing RESET still recovers the board.
- [ ] LED0–LED7 and LED13 respond to "set LED". `LEDS = 0b...` (Knightrider sample) works.
- [ ] The five buttons read PRESSED / not pressed; "wait for button" returns.
- [ ] LCD text, cursor and backlight (LCD_BL is on the I/O expander).
- [ ] Buzzer: tone and noTone (JP1 must be fitted).

## Pins and PWM (8 LEDC channels, 4 timers)
- [ ] `digitalWrite` then `analogWrite` on the same pin, and the other way round, behave
      as on AVR: `pinMode(OUTPUT)` keeps PWM running, `digitalWrite` stops it.
- [ ] RGB_1 (D11/D14/D15), RGB_2 (A6–A4) and RGB_3 (A3–A1) give mixed colours.
- [ ] Servo blocks on SERVO_1, SERVO_2 and SERVO_3–6 (D19–D16) move the servo.
- [ ] Using a 9th PWM or servo pin prints a "no free PWM channel" message on the
      Serial monitor once, instead of failing silently.
- [ ] D20–D23 (expander) work for digital write/read; the pin block warns for PWM there.
- [ ] analogRead on A0–A7 returns 0–4095 (12 bit) where the original gives 0–1023.
      Note whether existing lessons need the range explained.

## Sensors and libraries
- [ ] Sonar (NewPing) on SONAR_1 and SONAR_2: sensible distances.
- [ ] DHT11/DHT22 (patched `dht` library reads with digitalRead): readings are stable,
      not just compiling. Timing is the main risk.
- [ ] LED matrix (LedController on PIN_SPI_*): images and scrolling text.
- [ ] Sound sensor on SOUND_1, PIR, touch sensor and button blocks.
- [ ] DwenguinoIOBoard sample on the I2C connector (D14/D15).
- [ ] SoftwareSerial (EspSoftwareSerial) at 9600 baud, e.g. the Bluetooth sample.

## Known open items
- [ ] DC motors (DRV8847): not working yet. The motor driver's VM comes from VIN, not
      USB, so test on external power. MOT_SLEEP and MOT_FAULT have pull-ups.
      `circuit.py` says to verify the MODE/TRQ/ISEN straps.
- [ ] Social robot expansion board: untested. Try each component of the social robot
      scenario with the pins its simulator panel shows (D-numbers).
- [ ] DwenguinoWIFI (port to native WiFi): connect with `setupESP`, then run the
      SensorServer example and request a route from a browser.
