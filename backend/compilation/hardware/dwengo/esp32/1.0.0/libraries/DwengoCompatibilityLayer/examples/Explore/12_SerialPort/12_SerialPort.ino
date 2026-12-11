/*
  Explore the Dwenguino v3: serial port

  Serial is the USB connection to the computer. Serial0 is UART0 of the
  ESP32-S3 on connector J8 (TX GPIO43, RX GPIO44, 3.3 V levels), for a GPS,
  a Bluetooth module or another board.

  This sketch connects the two: what you type in the Serial Monitor goes out
  on J8, and what comes in on J8 appears in the Serial Monitor. The LCD counts
  the bytes. Connect TX to RX on J8 to get your own text back.
*/

#include <Dwenguino.h>

const unsigned long J8_BAUD_RATE = 9600;

unsigned long sent = 0;
unsigned long received = 0;

void setup() {
  initDwenguino();
  Serial.begin(115200);
  Serial0.begin(J8_BAUD_RATE, SERIAL_8N1, RX, TX);
}

void loop() {
  while (Serial.available() > 0) {
    Serial0.write(Serial.read());
    sent++;
  }
  while (Serial0.available() > 0) {
    Serial.write(Serial0.read());
    received++;
  }

  dwenguinoLCD.setCursor(0, 0);
  dwenguinoLCD.printf("J8 sent %8lu", sent);
  dwenguinoLCD.setCursor(0, 1);
  dwenguinoLCD.printf("J8 recv %8lu", received);
  delay(20);
}
