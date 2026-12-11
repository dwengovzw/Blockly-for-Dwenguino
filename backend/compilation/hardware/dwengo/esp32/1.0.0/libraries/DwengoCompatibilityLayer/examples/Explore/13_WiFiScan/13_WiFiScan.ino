/*
  Explore the Dwenguino v3: WiFi

  The ESP32-S3 has WiFi (2.4 GHz) and Bluetooth LE. This sketch lists the WiFi
  networks around: N and S scroll through them, C scans again. The Serial
  Monitor (115200 baud) gets the full list.

  To connect to a network or serve web pages, see File > Examples > WiFi and
  WebServer; Bluetooth is in the BLE examples.
*/

#include <Dwenguino.h>
#include <WiFi.h>

int count = 0;
int shown = 0;

void waitForRelease(uint8_t button) {
  while (digitalRead(button) == PRESSED) {
    delay(10);
  }
}

void showNetwork() {
  dwenguinoLCD.clear();
  if (count <= 0) {
    dwenguinoLCD.print("No networks");
    dwenguinoLCD.setCursor(0, 1);
    dwenguinoLCD.print("C: scan again");
    return;
  }
  dwenguinoLCD.print(WiFi.SSID(shown).substring(0, 16));
  dwenguinoLCD.setCursor(0, 1);
  dwenguinoLCD.printf("%d/%d %d dBm", shown + 1, count, (int)WiFi.RSSI(shown));
}

void scan() {
  dwenguinoLCD.clear();
  dwenguinoLCD.print("Scanning ...");
  count = WiFi.scanNetworks();
  shown = 0;

  Serial.printf("%d networks\n", count);
  for (int i = 0; i < count; i++) {
    Serial.printf("%2d %-32s %4d dBm channel %2d %s\n", i + 1, WiFi.SSID(i).c_str(), (int)WiFi.RSSI(i), (int)WiFi.channel(i),
                  WiFi.encryptionType(i) == WIFI_AUTH_OPEN ? "open" : "");
  }
  showNetwork();
}

void setup() {
  initDwenguino();
  Serial.begin(115200);
  WiFi.mode(WIFI_STA);
  scan();
}

void loop() {
  if (digitalRead(SW_C) == PRESSED) {
    waitForRelease(SW_C);
    scan();
  }
  if (count > 0 && digitalRead(SW_S) == PRESSED) {
    shown = (shown + 1) % count;
    showNetwork();
    waitForRelease(SW_S);
  }
  if (count > 0 && digitalRead(SW_N) == PRESSED) {
    shown = (shown + count - 1) % count;
    showNetwork();
    waitForRelease(SW_N);
  }
  delay(20);
}
