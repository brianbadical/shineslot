import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const S = createRequire(import.meta.url)('../sleep/logic.js');
test('timer fades out over the last 5 minutes', () => {
  assert.equal(S.fadeLevel(null), 1); assert.equal(S.fadeLevel(10 * 60000), 1);
  assert.ok(S.fadeLevel(2.5 * 60000) > 0 && S.fadeLevel(2.5 * 60000) < 0.5); assert.equal(S.fadeLevel(0), 0);
});
test('mixes are cleaned to every sound between 0 and 1', () => {
  const m = S.cleanMix({ rain: 2, fan: -1, nope: 1 }); assert.equal(m.rain, 1); assert.equal(m.fan, 0); assert.equal(m.nope, undefined); assert.equal(Object.keys(m).length, 6);
  for (const x of Object.values(S.MIXES)) for (const k of Object.keys(x.mix)) assert.ok(S.SOUNDS[k], k);
});
test('time left reads plainly', () => { assert.equal(S.fmt(null), 'All night'); assert.equal(S.fmt(65000), '1:05'); assert.equal(S.fmt(3725000), '1:02:05'); });
