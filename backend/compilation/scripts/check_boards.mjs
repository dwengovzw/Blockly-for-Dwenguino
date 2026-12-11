#!/usr/bin/env node
/**
 * Compile checks for every board the IDE supports:
 *  1. every pin in blockly/blocks/dwenguino_pins.js compiles on its board, with
 *     each capability the table claims (PWM, analog, tone, servo);
 *  2. every pin missing from a board's table fails to compile there;
 *  3. every textual-editor code sample compiles.
 * It compiles like backend/controllers/util.controller.ts does (AVR Makefile,
 * arduino-cli for the UF2 boards).
 *
 * usage: node backend/compilation/scripts/check_boards.mjs [board ...]
 * Set ARDUINO_DIRECTORIES_DATA to a data dir made by
 * deploy/install_compilation_toolchains.sh to test the in-repo platforms only
 * (an installed dwengo:nrf52 from the board index would shadow the in-repo one).
 */
import fs from "fs";
import os from "os";
import path from "path";
import { execFileSync } from "child_process";
import { fileURLToPath } from "url";

const here = path.dirname(fileURLToPath(import.meta.url));
const compilation = path.resolve(here, "..");
const repo = path.resolve(compilation, "../..");
const cli = path.join(compilation, "bin", "linux", "arduino-cli");
const make = path.join(compilation, "bin", "linux", "make");

// Load the pin tables with just enough of Blockly for the file to run.
globalThis.Blockly = {
  utils: { object: { inherits: (c, p) => { c.prototype = Object.create(p.prototype); c.superClass_ = p.prototype; } } },
  FieldDropdown: function () {}, fieldRegistry: { register() {} }, Blocks: {}, Xml: { domToBlock() {} },
};
(0, eval)(fs.readFileSync(path.join(repo, "Blockly-for-Dwenguino/blockly/blocks/dwenguino_pins.js"), "utf8"));
const { BOARDS, cppName } = globalThis.DwenguinoPins;

const samplesSource = fs.readFileSync(path.join(repo, "Blockly-for-Dwenguino/DwenguinoIDE/js/src/textual_editor/dwenguino_code_samples.ts"), "utf8");
const SAMPLES = (0, eval)("(" + samplesSource.replace(/^[\s\S]*?=\s*\{/, "{").replace(/\}\s*;?\s*export default[\s\S]*$/, "}") + ")");

// Libraries a board does not have yet: samples that need them are skipped.
const MISSING_LIBRARIES = { halberd: ["DwenguinoIOBoard.h", "dht.h"] };

const HEADER = "#include <Wire.h>\n#include <Dwenguino.h>\n#include <LiquidCrystal.h>\n";

function compile(board, code) {
  const name = "sketch-check" + process.pid + Math.floor(Math.random() * 1e6);
  const dir = path.join(compilation, name);
  fs.mkdirSync(dir);
  fs.symlinkSync(path.join(compilation, "hardware"), path.join(dir, "hardware"));
  try {
    if (board === "dwenguino") {
      fs.writeFileSync(path.join(dir, "sketch.cpp"), code);
      fs.copyFileSync(path.join(compilation, "Makefile"), path.join(dir, "Makefile"));
      execFileSync(make, ["-C", dir, "OBJDIR=build"], { stdio: "pipe" });
    } else {
      fs.writeFileSync(path.join(dir, name + ".ino"), code);
      const fqbn = { dwenguino_v3: "dwengo:esp32:dwenguino_v3", halberd: "dwengo:nrf52:halberd" }[board];
      const libs = fs.existsSync(path.join(compilation, "board_libraries", board)) ? ["--libraries", path.join(compilation, "board_libraries", board)] : [];
      execFileSync(cli, ["compile", "--fqbn", fqbn, ...libs, dir, "--build-path", path.join(dir, "build")],
        { stdio: "pipe", env: { ...process.env, ARDUINO_DIRECTORIES_USER: dir } });
    }
    return { ok: true, output: "" };
  } catch (e) {
    return { ok: false, output: String(e.stdout || "") + String(e.stderr || "") };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function pinSketch(board) {
  const lines = [];
  let servo = 0;
  for (const pin of board.order) {
    const caps = board.pins[pin], n = cppName(pin);
    lines.push(`  pinMode(${n}, OUTPUT); digitalWrite(${n}, HIGH); (void)digitalRead(${n});`);
    if (caps.pwm) lines.push(`  analogWrite(${n}, 128);`);
    if (caps.analog) lines.push(`  (void)analogRead(${n});`);
    if (caps.tone) lines.push(`  tone(${n}, 440); noTone(${n});`);
    if (caps.servo) lines.push(`  servos[${servo++ % 4}].attach(${n});`);
  }
  return `${HEADER}#include <Servo.h>\nServo servos[4];\nvoid setup(){\n  initDwenguino();\n${lines.join("\n")}\n}\nvoid loop(){}\n`;
}

const boards = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(BOARDS);
const allPins = new Set(Object.values(BOARDS).flatMap((b) => b.order));
let failures = 0;
const report = (ok, text, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} ${text}`);
  if (!ok && detail) console.log(detail.split("\n").filter((l) => /error/i.test(l)).slice(0, 8).map((l) => "     " + l.trim()).join("\n"));
};

for (const key of boards) {
  const board = BOARDS[key];
  let r = compile(key, pinSketch(board));
  report(r.ok, `${key}: all ${board.order.length} pins with their capabilities`, r.output);

  const missing = [...allPins].filter((p) => !board.pins[p]);
  if (missing.length) {
    r = compile(key, `${HEADER}void setup(){\n${missing.map((p) => `  pinMode(${cppName(p)}, OUTPUT);`).join("\n")}\n}\nvoid loop(){}\n`);
    const undeclared = new Set([...r.output.matchAll(/'(\w+)' was not declared/g)].map((m) => m[1]));
    const unexpected = missing.filter((p) => !undeclared.has(cppName(p)));
    report(!r.ok && unexpected.length === 0, `${key}: pins not in its table do not compile (${missing.join(" ")})`,
      unexpected.length ? `error: these compile but are not in the table: ${unexpected.join(" ")}` : r.output);
  }

  for (const [name, code] of Object.entries(SAMPLES)) {
    const needs = (MISSING_LIBRARIES[key] || []).find((lib) => code.includes(`<${lib}>`));
    if (needs) {
      console.log(`skip ${key}: sample ${name} (no ${needs} for this board)`);
      continue;
    }
    r = compile(key, code);
    report(r.ok, `${key}: sample ${name}`, r.output);
  }
}
console.log(failures ? `\n${failures} check(s) failed` : "\nall checks passed");
process.exit(failures ? 1 : 0);
