import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCommand, normalise, findOhms } from '../build-test/voice.js';

const R = (text) => {
  const c = parseCommand(text);
  assert.equal(c.type, 'resistor', `"${text}" → ${JSON.stringify(c)}`);
  return c.ohms;
};

test('normalise number words', () => {
  assert.equal(normalise('four point seven k'), '4.7 k');
  assert.equal(normalise('vier komma sieben kilo ohm'), '4.7 kilo ohm');
  assert.equal(normalise('four hundred seventy ohms'), '470 ohms');
  assert.equal(normalise('vierhundertsiebzig Ohm'), '470 ohm');
  assert.equal(normalise('zweiundzwanzig k'), '22 k');
  assert.equal(normalise('4,7 kΩ'), '4.7 k ohm');
});

test('resistor values, digits (Whisper style)', () => {
  assert.equal(R('4.7k'), 4700);
  assert.equal(R('4.7 kΩ'), 4700);
  assert.equal(R('4,7 Kiloohm'), 4700);
  assert.equal(R('4k7'), 4700);
  assert.equal(R('220 Ohm.'), 220);
  assert.equal(R('10k'), 10000);
  assert.equal(R('1 Megaohm'), 1e6);
  assert.equal(R('2.2 meg'), 2.2e6);
  assert.equal(R('4R7'), 4.7);
  assert.equal(R('R47'), 0.47);
  assert.equal(R('Resistor 330.'), 330);
  assert.equal(R('Widerstand 1,5 k'), 1500);
});

test('resistor values, spoken words', () => {
  assert.equal(R('four point seven kilo ohm'), 4700);
  assert.equal(R('Four point seven K.'), 4700);
  assert.equal(R('vier komma sieben Kilo'), 4700);
  assert.equal(R('four hundred and seventy ohms'), 470);
  assert.equal(R('zweihundertzwanzig Ohm'), 220);
  assert.equal(R('one meg'), 1e6);
  assert.equal(R('ten k'), 10000);
});

test('LED commands', () => {
  assert.deepEqual(parseCommand('LED 5 volt blue'), { type: 'led', volts: 5, led: 4 });
  assert.deepEqual(parseCommand('Blaue LED an 12 Volt'), { type: 'led', volts: 12, led: 4 });
  assert.deepEqual(parseCommand('red LED five volts'), { type: 'led', volts: 5, led: 0 });
  assert.deepEqual(parseCommand('LED 3.3V weiss'), { type: 'led', volts: 3.3, led: 5 });
  assert.deepEqual(parseCommand('LED'), { type: 'led', volts: undefined, led: undefined });
});

test('pinouts', () => {
  assert.deepEqual(parseCommand('NE555'), { type: 'pinout', index: 0 });
  assert.deepEqual(parseCommand('555 timer pinout'), { type: 'pinout', index: 0 });
  assert.deepEqual(parseCommand('LM 358'), { type: 'pinout', index: 1 });
  assert.deepEqual(parseCommand('74HC595'), { type: 'pinout', index: 2 });
  assert.deepEqual(parseCommand('Pinbelegung 7805'), { type: 'pinout', index: 4 });
  assert.deepEqual(parseCommand('BC 547'), { type: 'pinout', index: 7 });
  assert.deepEqual(parseCommand('IRLZ44N'), { type: 'pinout', index: 9 });
  assert.equal(parseCommand('555 ohm').type, 'resistor');
});

test('navigation and formulas', () => {
  assert.equal(parseCommand('Checkliste').type, 'checklist');
  assert.equal(parseCommand('home').type, 'home');
  assert.deepEqual(parseCommand('Spannungsteiler'), { type: 'formula', index: 1 });
  assert.deepEqual(parseCommand("Ohm's law"), { type: 'formula', index: 0 });
  assert.deepEqual(parseCommand('capacitor codes'), { type: 'formula', index: 4 });
  assert.equal(parseCommand('').type, 'unknown');
  assert.equal(parseCommand('hello there').type, 'unknown');
});

test('findOhms edge cases', () => {
  assert.equal(findOhms('nothing here'), null);
  assert.equal(findOhms('2m2'), 2.2e6);
});

test('real Whisper transcripts from the live worker (test/fixtures/*.wav)', () => {
  assert.deepEqual(parseCommand('4.7 k'), { type: 'resistor', ohms: 4700 });
  assert.deepEqual(parseCommand('4.7 kOhm.'), { type: 'resistor', ohms: 4700 });
  assert.deepEqual(parseCommand('Blue LED 12 volt.'), { type: 'led', volts: 12, led: 4 });
  assert.deepEqual(parseCommand('LM358.'), { type: 'pinout', index: 1 });
});

test('misheard audio must not trigger navigation', () => {
  assert.equal(parseCommand('And key to home.').type, 'unknown');
  assert.equal(parseCommand('Go back home please now').type, 'unknown');
  assert.equal(parseCommand('Home').type, 'home');
  assert.equal(parseCommand('Zurück zum Start').type, 'home');
  assert.deepEqual(parseCommand('Thank you, 10kOhm.'), { type: 'resistor', ohms: 10000 });
  assert.deepEqual(parseCommand('10kOhm.'), { type: 'resistor', ohms: 10000 });
  assert.deepEqual(parseCommand('2.2 K.'), { type: 'resistor', ohms: 2200 });
  assert.deepEqual(parseCommand('Red LED 5 volt.'), { type: 'led', volts: 5, led: 0 });
});
