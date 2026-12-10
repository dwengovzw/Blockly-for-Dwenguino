// LiquidCrystal_AIP31068 on the Dwenguino v3: the 16x2 LCD is at 0x3E on the
// board's private I2C bus Wire1 (SDA1/SCL1).
#include <Wire.h>
#include <LiquidCrystal_AIP31068_I2C.h>
#include <Dwenguino.h>  // for the backlight, expander pin LCD_BL

LiquidCrystal_AIP31068_I2C lcd(0x3E, 16, 2, Wire1);

void setup() {
  lcd.init();  // starts Wire1, 8-bit interface, display on and cleared

  pinMode(LCD_BL, OUTPUT);
  digitalWrite(LCD_BL, HIGH);

  lcd.print("Hello, world!");
}

void loop() {
  lcd.setCursor(0, 1);
  lcd.print(millis() / 1000);
  lcd.print(" s");
  delay(200);
}
