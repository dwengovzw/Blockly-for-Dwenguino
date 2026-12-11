/*
  Explore the Dwenguino v3: LCD

  A 16x2 character LCD with an AIP31068 controller on the board's private I2C
  bus (Wire1, address 0x3E); its backlight is expander pin LCD_BL.
  initDwenguino() starts it. dwenguinoLCD has the functions of Arduino's
  LiquidCrystal library (print, setCursor, clear, createChar, cursor, blink,
  scrollDisplayLeft, ...) plus backlightOn() and backlightOff().

  This sketch shows them one after the other.
*/

#include <Dwenguino.h>

// A custom character is 5x8 pixels: one byte per row, bit 4 is the left pixel.
uint8_t heart[8] = {
  0b00000, 0b01010, 0b11111, 0b11111, 0b11111, 0b01110, 0b00100, 0b00000,
};
uint8_t smiley[8] = {
  0b00000, 0b01010, 0b01010, 0b00000, 0b10001, 0b01110, 0b00000, 0b00000,
};

// The LCD holds eight custom characters, 0 .. 7. Here 1 .. 5 are bar graph
// cells with 1 .. 5 columns filled, 6 is the heart and 7 the smiley.
const uint8_t HEART = 6;
const uint8_t SMILEY = 7;

void title(const char *text) {
  dwenguinoLCD.clear();
  dwenguinoLCD.print(text);
  dwenguinoLCD.setCursor(0, 1);
}

// A bar of 0 .. 80 pixels on the second row.
void drawBar(int pixels) {
  dwenguinoLCD.setCursor(0, 1);
  for (int cell = 0; cell < 16; cell++) {
    int filled = constrain(pixels - cell * 5, 0, 5);
    dwenguinoLCD.write(filled > 0 ? (uint8_t)filled : (uint8_t)' ');
  }
}

void setup() {
  initDwenguino();

  for (uint8_t columns = 1; columns <= 5; columns++) {
    uint8_t cell[8];
    for (int row = 0; row < 8; row++) {
      cell[row] = (0x1F << (5 - columns)) & 0x1F;
    }
    dwenguinoLCD.createChar(columns, cell);
  }
  dwenguinoLCD.createChar(HEART, heart);
  dwenguinoLCD.createChar(SMILEY, smiley);
}

void loop() {
  title("Hello, world!");
  dwenguinoLCD.print("This is row 1");
  delay(2000);

  // setCursor(column, row) counts from 0.
  title("setCursor(c, r)");
  for (int column = 0; column < 16; column++) {
    dwenguinoLCD.setCursor(column, 1);
    dwenguinoLCD.print('*');
    delay(100);
  }
  delay(500);

  // print() also takes numbers.
  title("print(number)");
  for (int i = 0; i <= 100; i++) {
    dwenguinoLCD.setCursor(0, 1);
    dwenguinoLCD.print(i * 0.25, 2);
    delay(30);
  }
  delay(500);

  title("Backlight off");
  delay(1000);
  dwenguinoLCD.backlightOff();
  delay(1500);
  dwenguinoLCD.backlightOn();
  title("Backlight on");
  delay(1000);

  title("Custom chars");
  dwenguinoLCD.write(HEART);
  dwenguinoLCD.print(' ');
  dwenguinoLCD.write(SMILEY);
  delay(2000);

  title("Bar graph");
  for (int pixels = 0; pixels <= 80; pixels++) {
    drawBar(pixels);
    delay(20);
  }
  for (int pixels = 80; pixels >= 0; pixels--) {
    drawBar(pixels);
    delay(20);
  }

  title("cursor()");
  dwenguinoLCD.cursor();
  delay(2000);
  dwenguinoLCD.noCursor();
  title("blink()");
  dwenguinoLCD.blink();
  delay(2000);
  dwenguinoLCD.noBlink();

  // Scrolling moves both rows over the display.
  title("Scrolling");
  dwenguinoLCD.print("scrollDisplay");
  delay(500);
  for (int i = 0; i < 16; i++) {
    dwenguinoLCD.scrollDisplayLeft();
    delay(150);
  }
  for (int i = 0; i < 16; i++) {
    dwenguinoLCD.scrollDisplayRight();
    delay(150);
  }
  delay(1000);
}
