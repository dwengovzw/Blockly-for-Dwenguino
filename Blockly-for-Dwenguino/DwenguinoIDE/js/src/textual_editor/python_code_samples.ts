/**
 * The examples of the code view on a board with MicroPython (A18.6), each a whole program that
 * uses the firmware's `dwenguino` package. The C++ examples are dwenguino_code_samples.ts.
 */
const PythonCodeSamples: Record<string, string> = {
  Blink: `# Blinks the LED next to the USB plug.
from dwenguino import *
import time

while True:
    led13.on()
    time.sleep(0.5)
    led13.off()
    time.sleep(0.5)
`,
  Buttons: `# The LEDs show which button is pressed.
from dwenguino import *

while True:
    leds[0].set(button.north.is_pressed())
    leds[1].set(button.east.is_pressed())
    leds[2].set(button.south.is_pressed())
    leds[3].set(button.west.is_pressed())
    leds[7].set(button.center.is_pressed())
`,
  Display: `# Counts on the display.
from dwenguino import *
import time

lcd.print("Hello Dwenguino", 0, 0)
count = 0
while True:
    lcd.print(count, 1, 0)
    count = count + 1
    time.sleep(1)
`,
  Knightrider: `# One light runs up and down the row of LEDs.
from dwenguino import *
import time

while True:
    for number in range(8):
        leds.show(1 << number)
        time.sleep(0.1)
    for number in range(6, 0, -1):
        leds.show(1 << number)
        time.sleep(0.1)
`,
  Motors: `# Drives forward for two seconds, turns, and stops.
from dwenguino import *
import time

motor1.speed(150)
motor2.speed(150)
time.sleep(2)

motor1.speed(150)
motor2.speed(-150)
time.sleep(0.5)

motor1.stop()
motor2.stop()
`,
  Music: `# Plays a tune on the buzzer when the middle button is pressed.
from dwenguino import *
import time

notes = [262, 294, 330, 349, 392, 440, 494, 523]

while True:
    button.center.wait()
    for note in notes:
        buzzer.tone(note)
        time.sleep(0.2)
    buzzer.off()
`,
  ReadAnalog: `# Shows what pin A0 reads: a number from 0 to 4095.
from dwenguino import *
import time

while True:
    lcd.clear()
    lcd.print(analog_read(A0), 0, 0)
    time.sleep(0.2)
`,
  Sonar: `# Shows the distance the sonar measures, in centimetres.
from dwenguino import *
import time

sonar = Sonar(SONAR_1_TRIG, SONAR_1_ECHO)

while True:
    lcd.clear()
    lcd.print(sonar.distance(), 0, 0)
    time.sleep(0.2)
`,
  SweepServo: `# Turns servo 1 from one side to the other and back.
from dwenguino import *
import time

while True:
    for angle in range(0, 181, 5):
        servo1.angle(angle)
        time.sleep(0.02)
    for angle in range(180, -1, -5):
        servo1.angle(angle)
        time.sleep(0.02)
`,
};

export default PythonCodeSamples;
