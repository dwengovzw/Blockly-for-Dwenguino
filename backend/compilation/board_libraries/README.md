# Board libraries

Third-party Arduino libraries that the backend passes to `arduino-cli compile --libraries`
for one board, on top of the libraries that come with the board's vendored platform in
`../hardware/`. They are what the blocks and the code samples need but the platform does not
ship.

| Folder | Board (`shared/types/boards.ts`) |
| --- | --- |
| `dwenguino_v3/` | Dwenguino V3 (`dwengo:esp32:dwenguino_v3`) |

The original Dwenguino builds with the Makefile and its libraries in
`../hardware/dwengo/avr/libraries/`. Halberd's extra libraries are in its vendored platform
(`../hardware/dwengo/nrf52/1.0.0/libraries/`).

Each library keeps its own `library.properties` and licence file. Note in this table where it
came from and which version it is, and whether it was changed for the board.

## dwenguino_v3

| Library | Version | Source | Changes |
| --- | --- | --- | --- |
| AdafruitBusIO | 1.16.1 | copy of `../hardware/dwengo/avr/libraries/AdafruitBusIO` | none |
| Adafruit_DotStar | 1.2.5 | copy of Halberd's `Adafruit_DotStar-1.2.5` | none |
| dht (DHTlib) | 0.1.26 | copy of the AVR `dht` | `src/dht.cpp`: reads the pin with `digitalRead()` instead of AVR port registers on ESP32; `architectures=avr,esp32` |
| DS18B20 | 1.0.0 | copy of the AVR `DS18B20` | none |
| DS3231_RTC | 1.0.0 | copy of the AVR `DS3231_RTC` | none |
| DwenguinoIOBoard | 1.0.0 | copy of `DwenguinoIOBoard.{h,cpp}` from the AVR `Dwenguino` library | `src/DwenguinoIOBoard.h`: the `avr/` includes only on AVR; `library.properties` added |
| ENS160 | 3.0.1 | copy of the AVR `ENS160` | none |
| EspSoftwareSerial | 8.1.0 | Arduino library index (provides `SoftwareSerial.h`) | none |
| LedController | 2.0.2 | Arduino library index (AVR has 2.0.0-rc1, which does not build for ESP32) | `src/LedController_config.hpp` line 275: `this->rows` → `rows` (a template parameter; GCC 14 rejects it) |
| MPL3115A2 | 2.1.2 | copy of the AVR `MPL3115A2` | none |
| MPU6050 | 1.3.1 | copy of the AVR `MPU6050` | none |
| NewPing | 1.9.7 | copy of Halberd's `NewPing` (AVR has 1.9.0) | none |
| OneWire | 2.3.8 | Arduino library index (AVR has 2.3.7, which does not build for ESP32 core 3+) | none |
| PubSubClient | 2.8 | copy of the AVR `PubSubClient` | none |
| RTClib | 2.1.4 | copy of the AVR `RTClib` | none |
| scd4x | 0.4.0 | copy of the AVR `scd4x` | none |
| Sensirion_Core | 0.7.1 | copy of the AVR `Sensirion_Core` | none |

Not here, compared with the AVR Makefile's `ARDUINO_LIBS`: `Wire`, `SPI`, `EEPROM`, `Servo`
and `SD` (replaces `SDCustom`) come with the ESP32 platform; `Dwenguino`, `LiquidCrystal` and
`DwenguinoWIFI` are Dwengo's own and live in the vendored platform (`DwengoCompatibilityLayer`,
`DwenguinoWIFI`); `LinxDwenguino` (LabVIEW) is not ported.
