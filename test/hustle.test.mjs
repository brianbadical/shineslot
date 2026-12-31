import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const H = createRequire(import.meta.url)('../hustle/logic.js');
const E = [
  { date: '2026-12-02', lane: 'eBay', kind: 'in', amount: 120 }, { date: '2026-12-05', lane: 'eBay', kind: 'out', amount: 20 },
  { date: '2026-12-10', lane: 'Etsy', kind: 'in', amount: 40.5 }, { date: '2026-11-30', lane: 'Etsy', kind: 'in', amount: 99 },
  { date: '2026-12-20', lane: 'Freelance', kind: 'out', amount: 9.99, note: 'Plus plan, "monthly"' },
];
test('month summary by lane, best lane first', () => {
  const s = H.summary(E, '2026-12');
  assert.equal(s.in, 160.5); assert.equal(s.out, 29.99); assert.equal(s.net, 130.51); assert.equal(s.best.lane, 'eBay'); assert.equal(s.rows.at(-1).lane, 'Freelance');
});
test('months trend and set-aside', () => {
  const m = H.months(E, '2027-01', 3); assert.deepEqual(m.map(x => x.month), ['2026-11', '2026-12', '2027-01']); assert.equal(m[0].net, 99); assert.equal(m[2].net, 0);
  assert.equal(H.setAside(100, 25), 25); assert.equal(H.setAside(-5, 25), 0);
});
test('csv export signs expenses and quotes notes', () => { const c = H.csv(E); assert.ok(c.includes('-9.99') && c.includes('"Plus plan, ""monthly"""')); assert.ok(c.split('\n')[1].startsWith('2026-11-30')); });
