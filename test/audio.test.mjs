import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rms, newVad, vadStep, vadDone } from '../build-test/audio.js';

// 100 ms chunk of a sine (amplitude a) or silence/noise
function chunk(a, ms = 100, noise = 0) {
  const n = 16 * ms, b = new Uint8Array(n * 2), v = new DataView(b.buffer);
  for (let i = 0; i < n; i++) v.setInt16(i * 2, Math.round(a * Math.sin(i / 3) + (Math.random() - 0.5) * noise), true);
  return b;
}

test('rms', () => {
  assert.equal(rms(new Uint8Array(0)), 0);
  assert.ok(Math.abs(rms(chunk(1000)) - 707) < 20);
});

test('VAD: silence, speech, pause -> done', () => {
  const st = newVad();
  for (let i = 0; i < 5; i++) vadStep(st, chunk(0, 100, 200));   // background
  assert.equal(st.speech, false);
  for (let i = 0; i < 8; i++) vadStep(st, chunk(3000));           // 0.8 s speech
  assert.equal(st.speech, true);
  assert.equal(vadDone(st), false);
  for (let i = 0; i < 13; i++) vadStep(st, chunk(0, 100, 200));  // 1.3 s pause
  assert.equal(vadDone(st), true);
});

test('VAD: noisy room raises the threshold', () => {
  const st = newVad();
  for (let i = 0; i < 4; i++) vadStep(st, chunk(400));           // loud background ~280 rms
  vadStep(st, chunk(500));
  assert.equal(st.speech, false);
  vadStep(st, chunk(4000));
  assert.equal(st.speech, true);
});

test('VAD: a click is not a word', () => {
  const st = newVad();
  for (let i = 0; i < 4; i++) vadStep(st, chunk(0, 100, 100));
  vadStep(st, chunk(5000, 50));
  for (let i = 0; i < 15; i++) vadStep(st, chunk(0, 100, 100));
  assert.equal(vadDone(st), false);
});
