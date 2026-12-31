import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const G = createRequire(import.meta.url)('../grade/logic.js');

test('a cheap card with a big PSA 10 price is worth grading', () => {
  const r = G.evaluate({ raw: 20, v10: 250, v9: 60, v8: 30, ...G.LOOKS.perfect }, {});
  assert.equal(r.verdict, 'grade'); assert.ok(r.gain > 50); assert.ok(r.breakEven10 < 0.3);
});
test('a card worth about the same graded is a sell', () => {
  const r = G.evaluate({ raw: 40, v10: 60, v9: 35, v8: 25, ...G.LOOKS.clean });
  assert.equal(r.verdict, 'sell'); assert.ok(r.gain < 0);
});
test('costs change the answer and missing grades get safe guesses', () => {
  const card = { raw: 30, v10: 120, ...G.LOOKS.clean };
  const cheap = G.evaluate(card, { fee: 15, ship: 1 }), dear = G.evaluate(card, { fee: 75, ship: 10 });
  assert.ok(cheap.gain > dear.gain); assert.ok(cheap.used.v9 >= 30);
});
test('bad input says why', () => {
  assert.equal(G.evaluate({ raw: '', v10: 100, p10: 1 }).ok, false);
  assert.equal(G.evaluate({ raw: 10, v10: 100 }).ok, false);
  assert.equal(G.num('$1,200'), 1200);
});
