# Board libraries

Third-party Arduino libraries that the backend passes to `arduino-cli compile --libraries`
for one board, on top of the libraries that come with the board's vendored platform in
`../hardware/`. They are what the blocks and the code samples need but the platform does not
ship.

| Folder | Board (`shared/types/boards.ts`) |
| --- | --- |
| `dwenguino_v3/` | Dwenguino V3 (`dwengo:esp32:dwenguino_v3`) |

The original Dwenguino builds with the Makefile and its libraries in
`../hardware/dwengo/avr/libraries/`. Halberd's extra libraries are in its vendored platform
(`../hardware/dwengo/nrf52/1.0.0/libraries/`).

Each library keeps its own `library.properties` and licence file. Note in this table where it
came from and which version it is, and whether it was changed for the board.

## dwenguino_v3

| Library | Version | Source | Changes |
| --- | --- | --- | --- |
