import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const T = createRequire(import.meta.url)('../pricer/tools.js');

test('tag prices mark up and round up, unpriced cards get none', () => {
  assert.equal(T.tagPrice(12.3, 0, 1), 13); assert.equal(T.tagPrice(12, 0, 1), 12);
  assert.equal(T.tagPrice(41, 10, 5), 50); assert.equal(T.tagPrice(0.2, 0, 1), 1);
  assert.equal(T.tagPrice(999999, 0, 1), null); assert.equal(T.tagPrice(null, 0, 1), null);
});
test('trade check: fair within 5% or $5', () => {
  assert.equal(T.trade([{ value: 100 }], [{ value: 104 }]).verdict, 'fair');
  assert.equal(T.trade([{ value: 10 }], [{ value: 14 }]).verdict, 'fair');
  assert.equal(T.trade([{ value: 100 }], [{ value: 80 }]).verdict, 'you lose');
  assert.equal(T.trade([{ value: 50 }], [{ value: 30 }, { value: 40 }]).verdict, 'you win');
  assert.equal(T.trade([], []).verdict, 'empty');
});
test('show recap adds up a day', () => {
  const day = iso => iso.slice(0, 10), val = c => c.mkt;
  const cards = [
    { name: 'A', paid: 10, mkt: 30, sold: { price: 25, at: '2027-01-02T15:00:00Z' } },
    { name: 'B', paid: 50, mkt: 40, sold: { price: 40, at: '2027-01-02T16:00:00Z' } },
    { name: 'C', mkt: 999999, sold: { price: 5, at: '2027-01-02T17:00:00Z' } },
    { name: 'D', paid: 1, mkt: 2, sold: { price: 3, at: '2027-01-09T17:00:00Z' } },
  ];
  const extras = [{ kind: 'binder', amount: 20, at: '2027-01-02T18:00:00Z' }, { kind: 'expense', amount: 8, at: '2027-01-02T12:00:00Z' }];
  const r = T.recap(cards, extras, '2027-01-02', day, val);
  assert.equal(r.count, 3); assert.equal(r.cardSales, 70); assert.equal(r.takeHome, 82);
  assert.equal(r.profit, 5); assert.equal(r.vsMarket, -5); assert.equal(r.marketCounted, 2);
  assert.equal(r.best[0].c.name, 'A'); assert.equal(r.worst[0].c.name, 'B');
});
