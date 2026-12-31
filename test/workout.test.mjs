import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const WL = createRequire(import.meta.url)('../workout/logic.js');

test('starter plans build with ids', () => {
  for (const s of WL.STARTERS) {
    const p = WL.planFrom(s.key);
    assert.ok(p.id && p.days.length >= 2);
    p.days.forEach(d => { assert.ok(d.id); assert.ok(d.ex.length >= 3); });
  }
});

test('next day rotates after the last finished workout', () => {
  const p = WL.planFrom('ppl');
  assert.equal(WL.nextDay(p, []).name, 'Push');
  assert.equal(WL.nextDay(p, [{ planId: p.id, dayId: p.days[0].id, ex: [] }]).name, 'Pull');
  assert.equal(WL.nextDay(p, [{ planId: p.id, dayId: p.days[2].id, ex: [] }]).name, 'Push');
  assert.equal(WL.nextDay(p, [{ planId: 'old', dayId: 'x', ex: [] }]).name, 'Push');
});

const done = (name, w, reps, weight = true) => ({ planId: 'x', dayId: 'y', start: 1, end: 2, ex: [{ name, weight, sets: reps.map(r => ({ w, r, done: true })) }] });

test('coach adds weight only when every rep was hit', () => {
  const e = { name: 'Bench press', sets: 3, reps: 8, weight: true, unit: 'reps' };
  assert.equal(WL.suggest(e, WL.lastFor('bench press', [done('Bench press', '100', [8, 8, 8])])).w, '105');
  assert.equal(WL.suggest(e, WL.lastFor('Bench press', [done('Bench press', '100', [8, 8, 6])])).w, '100');
  assert.equal(WL.suggest({ ...e, name: 'Squat' }, WL.lastFor('Squat', [done('Squat', '185', [8, 8, 8])])).w, '195');
  assert.equal(WL.suggest(e, null).w, '');
});

test('a new workout starts from the coach weight', () => {
  const p = WL.planFrom('gym');
  const w = WL.startWorkout(p, p.days[0], [done('Squat', '135', [8, 8, 8])]);
  assert.equal(w.ex[0].sets.length, 3);
  assert.equal(w.ex[0].sets[0].w, '145');
  assert.equal(w.ex[1].sets[0].w, '');
});

test('summary and weekly stats', () => {
  const w = { start: 0, end: 30 * 60000, ex: [{ weight: true, sets: [{ w: '100', r: '10', done: true }, { w: '100', r: '10', done: false }] }] };
  assert.deepEqual(WL.summary(w), { sets: 1, volume: 1000, mins: 30 });
  const now = new Date(2026, 10, 25, 12).getTime(); // Wed
  const day = 864e5;
  const h = [{ end: now - day, ex: [] }, { end: now - 7 * day, ex: [] }, { end: now - 14 * day, ex: [] }, { end: now - 35 * day, ex: [] }];
  const s = WL.stats(h, now);
  assert.equal(s.thisWeek, 1); assert.equal(s.streak, 3); assert.equal(s.total, 4);
  assert.equal(WL.stats([{ end: now - 7 * day, ex: [] }], now).streak, 1);
});

test('home dumbbell plan climbs reps at the same weight', () => {
  const p = WL.planFrom('dumbbells');
  const e = p.days[0].ex[0]; // Goblet squat 3 x 10-15, starts at 25
  assert.equal(WL.suggest(e, null).w, '25');
  assert.equal(WL.startWorkout(p, p.days[0], []).ex[0].sets[0].w, '25');
  const s1 = WL.suggest(e, WL.lastFor('Goblet squat', [done('Goblet squat', '25', [10, 10, 10])]));
  assert.equal(s1.w, '25'); assert.equal(s1.r, 11);
  const w = WL.startWorkout(p, p.days[0], [done('Goblet squat', '25', [12, 12, 12])]);
  assert.equal(w.ex[0].sets[0].r, 13); assert.equal(w.ex[0].sets[0].w, '25');
  assert.equal(WL.suggest(e, WL.lastFor('Goblet squat', [done('Goblet squat', '25', [10, 10, 8])])).r, 10);
  const top = WL.suggest(e, WL.lastFor('Goblet squat', [done('Goblet squat', '25', [15, 15, 15])]));
  assert.equal(top.r, 15); assert.match(top.tip, /heavier|slower/);
});

test('quick workout uses only the gear you have', async () => {
  const { createRequire } = await import('node:module');
  const W = createRequire(import.meta.url)('../workout/logic.js');
  const bw = W.quickDay([], 30, 'full');
  assert.equal(bw.ex.length, 5);
  for (const e of bw.ex) assert.ok(W.MOVES.find(m => m.name === e.name).needs.every(n => n === 'none'), e.name);
  const gym = W.quickDay(['barbell', 'bench', 'bar'], 45, 'full');
  assert.equal(gym.ex.length, 6); assert.equal(gym.ex[0].name, 'Squat'); assert.equal(new Set(gym.ex.map(e => e.name)).size, 6);
  const short = W.quickDay(['db'], 20, 'upper');
  assert.equal(short.ex.length, 4); assert.ok(short.ex.every(e => e.sets === 2));
  assert.notEqual(W.quickDay(['db', 'kb', 'band'], 30, 'lower', 1).ex[0].name, W.quickDay(['db', 'kb', 'band'], 30, 'lower', 0).ex[0].name);
});

test('plate picker loads each side from big plates down', async () => {
  const { createRequire } = await import('node:module');
  const W = createRequire(import.meta.url)('../workout/logic.js');
  assert.deepEqual(W.plates(135, 'lb').side, [45]);
  assert.deepEqual(W.plates(185, 'lb').side, [45, 25]);
  assert.deepEqual(W.plates(140, 'lb').side, [45, 2.5]);
  assert.deepEqual(W.plates(100, 'kg').side, [25, 15]);
  assert.equal(W.plates(137, 'lb').left, 2); assert.ok(W.plates(30, 'lb').under); assert.equal(W.plates('', 'lb'), null);
  assert.ok(W.isBarbell('Bench press') && W.isBarbell('Squat') && !W.isBarbell('Goblet squat') && !W.isBarbell('Dumbbell bench press'));
});
