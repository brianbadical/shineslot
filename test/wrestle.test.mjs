import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const WF = createRequire(import.meta.url)('../wrestle/logic.js');

test('name match is whole words and ignores case and accents', () => {
  assert.ok(WF.mentions('BIG Bad Bréndan vs Joe', 'big bad brendan'));
  assert.ok(!WF.mentions('Spaceman vs Joe', 'Ace'));
  assert.ok(WF.mentions('Ace vs Joe', 'ace'));
});

test('videos sort into match, promo and other', () => {
  assert.equal(WF.kind({ title: 'Ace vs Joe | Full Match' }), 'match');
  assert.equal(WF.kind({ title: 'Ace v. Joe' }), 'match');
  assert.equal(WF.kind({ title: 'Ace Battle Royal' }), 'match');
  assert.equal(WF.kind({ title: 'Ace cuts a PROMO on Joe' }), 'promo');
  assert.equal(WF.kind({ title: 'Ace backstage interview' }), 'promo');
  assert.equal(WF.kind({ title: 'Ace at the gym' }), 'other');
});

test('opponents come out of match titles', () => {
  assert.deepEqual(WF.opponents('XYZ Wrestling: Ace vs Joe Blow | Full Match', 'Ace'), ['Joe Blow']);
  assert.deepEqual(WF.opponents('Ace & Bo vs Cy and Di - Tag Team Titles', 'Ace'), ['Cy', 'Di']);
  assert.deepEqual(WF.opponents('Joe vs Ace vs Max (Triple Threat)', 'Ace'), ['Joe', 'Max']);
  assert.deepEqual(WF.opponents('Joe vs Max', 'Ace'), []);
});

test('build counts, hides "not me", drops videos that never name them', () => {
  const vids = [
    { id: 'a', title: 'Ace vs Joe', channel: 'XYZ', date: '2025-03-01', views: 1000 },
    { id: 'b', title: 'Ace vs Joe rematch', channel: 'XYZ', date: '2026-01-01', views: 500 },
    { id: 'c', title: 'Ace promo', channel: 'ABC', date: '2024-05-05', views: 50 },
    { id: 'd', title: 'Some other show', description: 'no name here', date: '2024-01-01' },
    { id: 'e', title: 'Ace vs Max', channel: 'ABC', date: '2026-02-01', views: 1 },
    { id: 'a', title: 'Ace vs Joe', channel: 'XYZ', date: '2025-03-01', views: 1000 },
  ];
  const r = WF.build('Ace', vids, ['e']);
  assert.equal(r.videos.length, 3);
  assert.equal(r.matches, 2); assert.equal(r.promos, 1);
  assert.equal(r.views, 1550);
  assert.deepEqual(r.opponents[0], { name: 'Joe', n: 2 });
  assert.equal(r.channels[0].name, 'XYZ');
  assert.deepEqual(r.years, [{ year: '2025', n: 1 }, { year: '2026', n: 1 }]);
  assert.equal(r.first, '2024-05-05'); assert.equal(r.last, '2026-01-01');
  assert.equal(r.videos[0].id, 'b');
});

test('small helpers', () => {
  assert.equal(WF.seconds('PT1H2M3S'), 3723);
  assert.equal(WF.clock(3723), '1:02:03');
  assert.equal(WF.clock(65), '1:05');
  assert.equal(WF.short(1530), '1.5K');
  assert.equal(WF.queries('Ace').length, 3);
  assert.ok(WF.elsewhere('Big Ace')[0].url.includes('Big%20Ace'));
});

test('other camera angles of one match count once', () => {
  const vids = [
    { id: 'a', title: 'Ace vs Joe | Full Match', channel: 'XYZ', date: '2025-03-01' },
    { id: 'b', title: 'Ace vs Joe (hard cam)', channel: 'Fan', date: '2025-03-03' },
    { id: 'c', title: 'Joe vs Ace ringside view', channel: 'Fan2', date: '2025-03-02' },
    { id: 'd', title: 'Ace vs Joe rematch', channel: 'XYZ', date: '2025-06-01' },
    { id: 'e', title: 'Ace tag team match', channel: 'XYZ', date: '2025-07-01' },
    { id: 'f', title: 'Ace tag team match crowd cam', channel: 'Fan', date: '2025-07-01' },
  ];
  const r = WF.build('Ace', vids, []);
  assert.equal(r.matches, 3);
  const main = r.videos.find(v => v.id === 'a');
  assert.deepEqual(main.angles.sort(), ['b', 'c']);
  assert.equal(r.videos.find(v => v.id === 'f').dupOf, 'e');
  assert.deepEqual(r.opponents[0], { name: 'Joe', n: 2 });
});
