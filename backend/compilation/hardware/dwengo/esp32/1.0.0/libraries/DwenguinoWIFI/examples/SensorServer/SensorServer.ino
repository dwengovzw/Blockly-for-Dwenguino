// Serves the value of A0 and the state of the buttons over WiFi.
// Open http://<ip>/a0 or http://<ip>/button?name=N in a browser on the same network;
// the IP address is shown on the LCD.
#include <Dwenguino.h>
#include <DwenguinoWIFI.h>

DwenguinoWIFI wifi("network name", "password");

void analogValue(const char* query, char* result) {
  snprintf(result, MAX_RESPONSE_LENGTH, "%d", analogRead(A0));
}

void button(const char* query, char* result) {
  // query is "name=N" (or nullptr without ?...)
  uint8_t pin = SW_C;
  if (query != nullptr && strlen(query) == 6 && strncmp(query, "name=", 5) == 0) {
    switch (query[5]) {
      case 'N': pin = SW_N; break;
      case 'E': pin = SW_E; break;
      case 'S': pin = SW_S; break;
      case 'W': pin = SW_W; break;
    }
  }
  strcpy(result, digitalRead(pin) == PRESSED ? "pressed" : "released");
}

void setup() {
  initDwenguino();
  dwenguinoLCD.print("Connecting...");
  wifi.setupESP();
  wifi.routeManager.addRouteHandler("a0", analogValue);
  wifi.routeManager.addRouteHandler("button", button);
  dwenguinoLCD.clear();
  dwenguinoLCD.print(wifi.localIP().toString());
}

void loop() {
  wifi.handleHTTPRequest();
}
