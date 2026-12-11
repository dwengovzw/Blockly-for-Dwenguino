/*
  Explore the Dwenguino v3: buzzer

  The buzzer is on GPIO42 (BUZZER) and only sounds with jumper JP1 fitted.
  tone(BUZZER, frequency) starts a tone and noTone(BUZZER) stops it;
  tone(BUZZER, frequency, duration) stops by itself after duration ms.
  Pitches.h names the notes: NOTE_C5 is 523 Hz.

  The sketch plays a tune, then the buttons are a five-note piano.
*/

#include <Dwenguino.h>
#include <Pitches.h>

// Ode to Joy
const unsigned int melody[] = {
  NOTE_E5, NOTE_E5, NOTE_F5, NOTE_G5, NOTE_G5, NOTE_F5, NOTE_E5, NOTE_D5,
  NOTE_C5, NOTE_C5, NOTE_D5, NOTE_E5, NOTE_E5, NOTE_D5, NOTE_D5,
};
const unsigned int durations[] = {
  400, 400, 400, 400, 400, 400, 400, 400, 400, 400, 400, 400, 600, 200, 800,
};

struct Key {
  uint8_t pin;
  unsigned int note;
};

// Left to right: W S C N E plays C D E F G.
const Key keys[] = {
  {SW_W, NOTE_C5}, {SW_S, NOTE_D5}, {SW_C, NOTE_E5}, {SW_N, NOTE_F5}, {SW_E, NOTE_G5},
};

unsigned int playing = 0;

void setup() {
  initDwenguino();

  dwenguinoLCD.print("Ode to Joy");
  for (size_t i = 0; i < sizeof(melody) / sizeof(melody[0]); i++) {
    tone(BUZZER, melody[i], durations[i] * 9 / 10);  // a short rest between notes
    delay(durations[i]);
  }

  dwenguinoLCD.clear();
  dwenguinoLCD.print("Piano W S C N E");
  dwenguinoLCD.setCursor(0, 1);
  dwenguinoLCD.print("      C D E F G");
}

void loop() {
  unsigned int note = 0;
  for (const Key &key : keys) {
    if (digitalRead(key.pin) == PRESSED) {
      note = key.note;
      break;
    }
  }

  // Only start or stop the tone when the note changes.
  if (note != playing) {
    if (note != 0) {
      tone(BUZZER, note);
    } else {
      noTone(BUZZER);
    }
    playing = note;
  }
  delay(10);
}
