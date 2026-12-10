#include "RouteHandler.h"

#include <string.h>

RouteHandler::RouteHandler() {
    handler = nullptr;
    route[0] = '\0';
}

void RouteHandler::setRoute(const char* r) {
    safeStrCopy(route, r, MAX_ROUTE_LENGTH);
}

void RouteHandler::safeStrCopy(char* dest, const char* src, int maxLen) {
    int i;
    for (i = 0; i < maxLen - 1 && src[i] != '\0'; ++i) {
        dest[i] = src[i];
    }
    dest[i] = '\0';
}

RouteManager::RouteManager() {
    for (int i = 0; i < MAX_ROUTES; ++i) {
        handlers[i] = RouteHandler();
    }
}

void RouteManager::addRouteHandler(const char* route, HandlerFunction handler) {
    for (int i = 0; i < MAX_ROUTES; ++i) {
        if (handlers[i].handler == nullptr) {
            handlers[i].setRoute(route);
            handlers[i].handler = handler;
            break;
        }
    }
}

void RouteManager::removeRouteHandler(const char* route) {
    for (int i = 0; i < MAX_ROUTES; ++i) {
        if (strcmp(handlers[i].route, route) == 0) {
            handlers[i].route[0] = '\0';
            handlers[i].handler = nullptr;
            break;
        }
    }
}

void RouteManager::handleRequest(const char* route, char* result) {
    // Split the query ("a=1&b=2") from the route. Unlike version 1.x, a route
    // longer than MAX_ROUTE_LENGTH is cut off instead of overflowing the buffer.
    const char* query = strchr(route, '?');
    size_t routeLength = query != nullptr ? (size_t)(query - route) : strlen(route);
    char routeCopy[MAX_ROUTE_LENGTH];
    if (routeLength > MAX_ROUTE_LENGTH - 1) {
        routeLength = MAX_ROUTE_LENGTH - 1;
    }
    memcpy(routeCopy, route, routeLength);
    routeCopy[routeLength] = '\0';
    if (query != nullptr) {
        query++;  // skip the '?'
    }
    for (int i = 0; i < MAX_ROUTES; ++i) {
        if (handlers[i].handler != nullptr && strcmp(handlers[i].route, routeCopy) == 0) {
            handlers[i].handler(query, result);
            return;
        }
    }
    strcpy(result, "404 Not Found");
}
