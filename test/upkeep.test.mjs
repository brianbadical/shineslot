import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const U = createRequire(import.meta.url)('../upkeep/logic.js');
test('due dates and states', () => {
  const t = { id: 'x', name: 'Filter', days: 90, last: '2026-10-01' };
  assert.equal(U.due(t, '2026-12-31'), '2026-12-30');
  assert.equal(U.status(t, '2026-12-31').state, 'late');
  assert.equal(U.status({ ...t, last: '2026-12-25' }, '2026-12-31').state, 'ok');
  assert.equal(U.status({ ...t, last: '2026-10-06' }, '2026-12-31').state, 'soon');
  assert.equal(U.status({ ...t, last: null }, '2026-12-31').state, 'new');
});
test('done logs the day and sorting puts late first', () => {
  const a = U.done({ id: 'a', name: 'A', days: 30 }, '2026-12-31'); assert.equal(a.last, '2026-12-31'); assert.deepEqual(a.history, ['2026-12-31']);
  const s = U.sorted([a, { id: 'b', name: 'B', days: 30, last: '2026-11-01' }], '2026-12-31'); assert.equal(s[0].t.id, 'b');
});
test('calendar file has one repeating all-day event per task', () => {
  const f = U.ics([{ id: 'a', name: 'Test, alarms', days: 30, last: '2026-12-01', tip: 'x' }], '2026-12-31');
  assert.ok(f.includes('DTSTART;VALUE=DATE:20261231') && f.includes('RRULE:FREQ=DAILY;INTERVAL=30') && f.includes('SUMMARY:Test\\, alarms'));
  assert.equal(U.addDays('2026-12-31', 1), '2027-01-01'); assert.equal(U.between('2026-12-01', '2026-12-31'), 30);
});
