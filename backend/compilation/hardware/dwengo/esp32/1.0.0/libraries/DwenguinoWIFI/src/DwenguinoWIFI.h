#ifndef DwenguinoWIFI_h
#define DwenguinoWIFI_h

#include <Arduino.h>
#include <WiFi.h>
#include "RouteHandler.h"

#define MAX_RESPONSE_LENGTH 100

/**
 * HTTP server on port 80 over the Dwenguino v3's built-in WiFi.
 *
 * Same API as DwenguinoWIFI 1.x for the original Dwenguino, which used an
 * ESP-01 module with AT commands:
 *
 *   DwenguinoWIFI wifi("ssid", "password");
 *   void temperature(const char* query, char* result) { strcpy(result, "21"); }
 *   void setup() { wifi.setupESP(); wifi.routeManager.addRouteHandler("temp", temperature); }
 *   void loop() { wifi.handleHTTPRequest(); }
 *
 * GET http://<ip>/temp answers "21". localIP() gives the board's address
 * (with debug on, setupESP() also prints it on Serial).
 */
class DwenguinoWIFI {
    public:
        DwenguinoWIFI(String ssid, String password, bool pDebug = false);

        /** Connects to the WiFi network (waits at most 20 s) and starts the HTTP server. */
        void setupESP();

        /** Answers the HTTP requests that arrive within about 50 ms. Call it from loop(). */
        void handleHTTPRequest();

        /** The board's IP address (0.0.0.0 when not connected). */
        IPAddress localIP();

        RouteManager routeManager;

        /** AT commands to an ESP-01: not used on the Dwenguino v3, always returns false. */
        bool sendCommand(String command, int timeout, String expectedResponse);

        /** Answers an ESP-01 client: not used on the Dwenguino v3, does nothing. */
        void respondToClient(String clientID, String response);

    private:
        String ssid;
        String password;
        bool printDebug;
        WiFiServer server;
};

#endif
