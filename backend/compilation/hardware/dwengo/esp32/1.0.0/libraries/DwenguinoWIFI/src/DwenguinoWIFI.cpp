#include "DwenguinoWIFI.h"

namespace {

const uint32_t CONNECT_TIMEOUT_MS = 20000;
const uint32_t HANDLE_WINDOW_MS = 50;      // like version 1.x
const uint32_t REQUEST_TIMEOUT_MS = 1000;  // per client, to read the request line

}  // namespace

DwenguinoWIFI::DwenguinoWIFI(String id, String pw, bool pDebug)
    : ssid(id), password(pw), printDebug(pDebug), server(80) {}

void DwenguinoWIFI::setupESP() {
    WiFi.mode(WIFI_STA);
    WiFi.begin(ssid.c_str(), password.c_str());
    uint32_t start = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - start < CONNECT_TIMEOUT_MS) {
        delay(100);
    }
    if (printDebug) {
        if (WiFi.status() == WL_CONNECTED) {
            Serial.println("Connected to " + ssid + ", IP address: " + WiFi.localIP().toString());
        } else {
            Serial.println("Could not connect to " + ssid);
        }
    }
    server.begin();
}

IPAddress DwenguinoWIFI::localIP() {
    return WiFi.localIP();
}

void DwenguinoWIFI::handleHTTPRequest() {
    uint32_t start = millis();
    while (millis() - start < HANDLE_WINDOW_MS) {
        WiFiClient client = server.accept();
        if (!client) {
            delay(1);
            continue;
        }

        // The request line, e.g. "GET /temp?unit=c HTTP/1.1"
        client.setTimeout(REQUEST_TIMEOUT_MS);
        String request = client.readStringUntil('\n');
        if (printDebug) {
            Serial.println("HTTP request: " + request);
        }

        int get = request.indexOf("GET /");
        if (get != -1) {
            int end = request.indexOf(' ', get + 5);
            String route = request.substring(get + 5, end == -1 ? request.length() : end);
            if (printDebug) {
                Serial.println("Route: " + route);
            }

            char responseData[MAX_RESPONSE_LENGTH];
            responseData[0] = '\0';
            routeManager.handleRequest(route.c_str(), responseData);
            responseData[MAX_RESPONSE_LENGTH - 1] = '\0';

            // Skip the request headers, up to the empty line
            while (client.connected()) {
                String header = client.readStringUntil('\n');
                if (header.length() <= 1) {
                    break;
                }
            }

            client.print("HTTP/1.1 200 OK\r\n"
                         "Content-Type: text/plain\r\n"
                         "Access-Control-Allow-Origin: *\r\n"
                         "Access-Control-Allow-Methods: GET\r\n"
                         "Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With\r\n"
                         "Connection: close\r\n\r\n");
            client.print(responseData);
        }
        client.stop();
    }
}

bool DwenguinoWIFI::sendCommand(String command, int timeout, String expectedResponse) {
    if (printDebug) {
        Serial.println("sendCommand() is for an ESP-01 module; the Dwenguino v3 has WiFi built in");
    }
    return false;
}

void DwenguinoWIFI::respondToClient(String clientID, String response) {
}
