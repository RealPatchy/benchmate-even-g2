import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as e from '../build-test/electronics.js';

test('formatOhms', () => {
  assert.equal(e.formatOhms(4700), '4.7 kΩ');
  assert.equal(e.formatOhms(0.47), '0.47 Ω');
  assert.equal(e.formatOhms(1e6), '1 MΩ');
  assert.equal(e.formatOhms(330), '330 Ω');
  assert.equal(e.formatOhms(e.ohms(2.2, 5)), '220 kΩ');
});

test('4-band colours', () => {
  assert.deepEqual(e.bands4(4700), ['yellow', 'violet', 'red', 'gold']);
  assert.deepEqual(e.bands4(10), ['brown', 'black', 'black', 'gold']);
  assert.deepEqual(e.bands4(4.7), ['yellow', 'violet', 'gold', 'gold']);
  assert.deepEqual(e.bands4(0.47), ['yellow', 'violet', 'silver', 'gold']);
  assert.deepEqual(e.bands4(1e6), ['brown', 'black', 'green', 'gold']);
});

test('5-band colours', () => {
  assert.deepEqual(e.bands5(4700), ['yellow', 'violet', 'black', 'brown', 'brown']);
  assert.deepEqual(e.bands5(1), ['brown', 'black', 'black', 'silver', 'brown']);
  assert.equal(e.bands5(0.1), null); // needs 10^-3
});

test('SMD codes', () => {
  assert.equal(e.smd3(4700), '472');
  assert.equal(e.smd3(10), '100');
  assert.equal(e.smd3(4.7), '4R7');
  assert.equal(e.smd3(0.47), 'R47');
  assert.equal(e.smd3(1e6), '105');
  assert.equal(e.smd4(4700), '4701');
  assert.equal(e.smd4(47), '47R0');
  assert.equal(e.smd4(4.7), '4R70');
  assert.equal(e.smd4(100), '1000');
  assert.equal(e.smd4(0.1), 'R100');
});

test('LED resistor', () => {
  const r = e.ledResistor(5, 2.0, 20);
  assert.equal(r.exact, 150);
  assert.equal(r.chosen, 150);
  const r2 = e.ledResistor(12, 3.1, 20); // 445 -> 470
  assert.equal(r2.chosen, 470);
  assert.ok(r2.realmA < 20);
  assert.equal(e.ledResistor(3.3, 3.1, 20).chosen, 10);
  assert.equal(e.ledResistor(3.0, 3.1, 20), null);
  assert.equal(e.nextESeries(9.95), 10);
  assert.equal(e.powerRating(40), '1/8 W');
  assert.equal(e.powerRating(178), '1/2 W');
});
