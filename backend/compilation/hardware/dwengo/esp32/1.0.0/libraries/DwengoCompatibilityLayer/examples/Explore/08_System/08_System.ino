/*
  Explore the Dwenguino v3: supply voltage and the ESP32-S3

  PIN_VIN_SENSE (GPIO9) measures the supply voltage VIN through a resistor
  divider: VIN = analogReadMilliVolts(PIN_VIN_SENSE) * VIN_SENSE_RATIO.
  The ESP32-S3 also has a temperature sensor (temperatureRead()) and reports
  its model, clock, memory and MAC address.

  W and E page through the values.
*/

#include <Dwenguino.h>

const int PAGES = 6;
int page = 0;

void printLine(uint8_t row, const char *text) {
  dwenguinoLCD.setCursor(0, row);
  dwenguinoLCD.printf("%-16.16s", text);
}

void showPage() {
  char text[32];
  switch (page) {
    case 0: {
      float vin = analogReadMilliVolts(PIN_VIN_SENSE) * VIN_SENSE_RATIO / 1000.0f;
      printLine(0, "Supply voltage");
      snprintf(text, sizeof(text), "VIN %.2f V", vin);
      break;
    }
    case 1:
      printLine(0, "Chip temperature");
      snprintf(text, sizeof(text), "%.1f C", temperatureRead());
      break;
    case 2: {
      unsigned revision = ESP.getChipRevision();
      snprintf(text, sizeof(text), "%s v%u.%u", ESP.getChipModel(), revision / 100, revision % 100);
      printLine(0, text);
      snprintf(text, sizeof(text), "%lu MHz, %d cores", (unsigned long)ESP.getCpuFreqMHz(), (int)ESP.getChipCores());
      break;
    }
    case 3:
      snprintf(text, sizeof(text), "Flash %lu MB", (unsigned long)(ESP.getFlashChipSize() / (1024 * 1024)));
      printLine(0, text);
      snprintf(text, sizeof(text), "Free RAM %lu kB", (unsigned long)(ESP.getFreeHeap() / 1024));
      break;
    case 4: {
      // The factory MAC address, first byte in the lowest bits
      uint64_t mac = ESP.getEfuseMac();
      printLine(0, "MAC address");
      for (int i = 0; i < 6; i++) {
        snprintf(text + 2 * i, sizeof(text) - 2 * i, "%02X", (unsigned)((mac >> (8 * i)) & 0xFF));
      }
      break;
    }
    default: {
      unsigned long seconds = millis() / 1000;
      printLine(0, "Running for");
      snprintf(text, sizeof(text), "%02lu:%02lu:%02lu", seconds / 3600, seconds / 60 % 60, seconds % 60);
      break;
    }
  }
  printLine(1, text);
}

void setup() {
  initDwenguino();
}

void loop() {
  if (digitalRead(SW_W) == PRESSED) {
    page = (page + PAGES - 1) % PAGES;
  }
  if (digitalRead(SW_E) == PRESSED) {
    page = (page + 1) % PAGES;
  }
  showPage();

  // Refresh twice a second; a held button pages on at the same speed.
  delay(500);
}
