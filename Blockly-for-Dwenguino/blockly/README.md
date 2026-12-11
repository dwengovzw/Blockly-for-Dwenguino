# Dwengo's blocks and generators

Blockly itself comes from npm (`blockly`, built by `webpack.blockly.cjs`). This folder only holds
Dwengo's own code, which started as Blockly 3's blocks and generators (Apache 2.0, see `LICENSE`):

- `blocks/` block definitions, including Blockly's standard blocks as Dwengo changed them
  (typed variables and procedures, colours) and the pin blocks (`dwenguino_pins.js`)
- `generators/` code generators: Arduino C++ (compiled for the board), JavaScript (run by the
  simulator) and Python

The pages load these files with `<script>` tags after `blockly.bundle.js`, which provides the global
`Blockly`. Generators are registered as `Blockly.Arduino.forBlock['type']`.
