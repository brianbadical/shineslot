import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const L = createRequire(import.meta.url)('../jp/logic.js');

test('set code is found whatever the case or dashes', () => {
  const ids = ['SV2a', 'SV-P', 'S12a', 'SM12a'];
  assert.equal(L.findSetId('sv2a', ids), 'SV2a');
  assert.equal(L.findSetId(' SV2A ', ids), 'SV2a');
  assert.equal(L.findSetId('svp', ids), 'SV-P');
  assert.equal(L.findSetId('xx9', ids), null);
});

test('card number: slash, hash and leading zeros', () => {
  const ids = ['001', '007', '173', 'TG05'];
  assert.equal(L.findLocalId('173/165', ids), '173');
  assert.equal(L.findLocalId('#7', ids), '007');
  assert.equal(L.findLocalId('tg05', ids), 'TG05');
  assert.equal(L.findLocalId('999', ids), null);
});

test('English match ranking prefers same era, rarity and number', () => {
  const jp = { serie: 'SV', rarity: 'Illustration rare', localId: '173' };
  const en = [
    { id: 'swsh1-50', localId: '50', rarity: 'Rare' },
    { id: 'sv03.5-173', localId: '173', rarity: 'Illustration rare', set: { id: 'sv03.5' } },
    { id: 'sv01-10', localId: '10', rarity: 'Common', set: { id: 'sv01' } },
  ];
  assert.deepEqual(L.rankMatches(jp, en).map(c => c.id), ['sv03.5-173', 'sv01-10', 'swsh1-50']);
});

test('prices from TCGdex pricing', () => {
  const p = { tcgplayer: { unit: 'USD', holofoil: { productId: 513721, marketPrice: 48.96 } }, cardmarket: { trend: 23.76, avg30: 28.47 } };
  assert.deepEqual(L.usdMarket(p), { usd: 48.96, kind: 'holofoil', productId: 513721 });
  assert.equal(L.eurTrend(p), 23.76);
  assert.equal(L.usdMarket({ tcgplayer: null }), null);
  assert.equal(L.money(48.96), '$48.96');
  assert.equal(L.money(1234.5), '$1,235');
  assert.equal(L.money(23.76, 'EUR'), '€23.76');
});

test('English name keeps the ex ending of the Japanese card', () => {
  assert.equal(L.englishName('Venusaur', 'フシギバナex'), 'Venusaur ex');
  assert.equal(L.englishName('Venusaur ex', 'フシギバナ'), 'Venusaur');
  assert.equal(L.englishName('Pikachu', 'ピカチュウ'), 'Pikachu');
});

test('search words and links', () => {
  const q = L.jpQuery('Pikachu', { localId: '173', official: 165, setId: 'SV2a' });
  assert.equal(q, 'Pikachu 173/165 japanese SV2a');
  assert.match(L.soldLink(q), /LH_Sold=1/);
  assert.match(L.soldLink(q), /Pikachu%20173%2F165/);
});

test('deal check: shop yen price against US value', () => {
  const d = L.dealCheck('8,980', 150, [null, { usd: 95, label: 'English' }]);
  assert.equal(d.level, 'good'); assert.equal(Math.round(d.tagUsd * 100) / 100, 59.87); assert.equal(d.ref.label, 'English');
  assert.equal(L.dealCheck(14000, 150, [{ usd: 95 }]).level, 'fair');
  assert.equal(L.dealCheck(49980, 150, [{ usd: 120 }]).level, 'high');
  assert.equal(L.dealCheck(5000, 150, []).level, 'none');
  assert.equal(L.dealCheck('', 150, [{ usd: 10 }]).level, 'none');
  assert.equal(L.yen('49980'), '¥49,980');
  const order = L.caseOrder([{ deal: { ratio: 1.4 } }, { deal: { ratio: null } }, { deal: { ratio: 0.5 } }]).map(x => x.deal.ratio);
  assert.deepEqual(order, [0.5, 1.4, null]);
});

test('old set names and the narrow-down box', () => {
  assert.equal(L.cardLabel('PMCG6-035'), 'Challenge from the Darkness 035');
  assert.equal(L.cardLabel('SV2a-173'), 'SV2a 173');
  assert.equal(L.cardLabel('SV-P-001'), 'SV-P 001');
  const cards = [{ id: 'PMCG6-035', name: 'カツラのファイヤー' }, { id: 'SV2a-146', name: 'ファイヤー' }];
  assert.equal(L.filterCards(cards, 'darkness').length, 1);
  assert.equal(L.usdMarket({ tcgplayer: { '1st-edition-holofoil': { marketPrice: 243 }, 'unlimited-holofoil': { marketPrice: 136 } } }).usd, 136);
  assert.equal(L.filterCards(cards, 'カツラ')[0].id, 'PMCG6-035');
  assert.equal(L.filterCards(cards, '').length, 2);
});

test('auto scan reply is read and ranked', () => {
  const text = 'I found these.\n```json\n{"cards":[{"name":"Typhlosion","tag_yen":"¥4,980","usd":38,"count":2},{"name":"Pikachu","tag_yen":3000,"usd":null,"sure":false},{"name":"Lugia","tag_yen":3000,"usd":40}],"unreadable":3}\n```';
  const r = L.parseScan(text);
  assert.equal(r.cards.length, 3);
  assert.equal(r.unreadable, 3);
  assert.equal(r.cards[0].tag_yen, 4980);
  assert.equal(r.cards[1].sure, false);
  const ranked = L.rankScan(r.cards, 150);
  assert.equal(ranked[0].card.name, 'Lugia');
  assert.equal(ranked[0].deal.level, 'good');
  assert.equal(ranked[2].deal.level, 'none');
  assert.equal(L.parseScan('no json here'), null);
});

const TODAY = Date.parse('2026-12-27T12:00:00Z');
const RATE = { rate: 150, date: '2026-12-27' };
const OPTS = { feePct: 15, shipUsd: 1, marginPct: 25 };
const sale = (n, usd = 40, date = '2026-12-20', extra = {}) => ({ usd, currency: 'USD', date, url: 'https://www.ebay.com/itm/' + (100000000000 + n), grade: 'ungraded', ok: true, ...extra });
const GOOD = () => ({ name: 'Lugia', set: 'Neo 1', number: '009', variant: 'holo, unlimited', tag_yen: 3000, condition: '状態A', box: [0.1, 0.1, 0.2, 0.3],
  sure: true, tag_sure: true, comps: [sale(1, 38), sale(2, 40), sale(3, 42), sale(4, 41)], owner: {} });
const lv = (c, r = RATE) => L.flipCheck(c, r, OPTS, TODAY);

test('a fully proven card is a good buy, with a careful value', () => {
  const f = lv(GOOD());
  assert.equal(f.level, 'green');
  assert.equal(f.value, 40); // lower median of 38, 40, 41, 42
  assert.equal(f.comps.n, 4);
  assert.equal(f.maxYen, 3960);
  assert.deepEqual(f.why, []);
});

test('Dot case 1: sure missing or not a real true never makes green', () => {
  for (const v of [undefined, 1, 'true', 'yes', null]) {
    const raw = { ...GOOD(), sure: v, tag_sure: v };
    const c = L.parseScan('```json\n' + JSON.stringify({ cards: [raw], unreadable: 0 }) + '\n```').cards[0];
    assert.equal(c.sure, false); assert.equal(c.tag_sure, false);
    assert.notEqual(lv(c).level, 'green');
  }
  // set, number, version or condition missing
  for (const k of ['set', 'number', 'variant', 'condition']) assert.equal(lv({ ...GOOD(), [k]: '' }).level, 'yellow', k);
});

test('Dot case 2: future, old, malformed or missing sale dates do not count', () => {
  for (const d of ['2027-12-27', '2026-12-28', '2026-06-01', '2026-13-40', '', '12/20/2026']) {
    const c = { ...GOOD(), comps: [sale(1, 40, d), sale(2, 40, d), sale(3, 40, d)] };
    assert.notEqual(lv(c).level, 'green', d);
    assert.equal(L.compsCheck(c, TODAY).n, 0, d);
  }
  assert.equal(L.compsCheck({ ...GOOD(), comps: [sale(1, 40, '2026-12-27')] }, TODAY).n, 1); // today is fine
});

test('Dot case 3: the model cannot claim the owner checked it', () => {
  const raw = { ...GOOD(), sure: undefined, tag_sure: 1, comp_kind: 'you', owner: { card: true, tag: true, cond: true, myPrice: 500 }, comps: [] };
  const c = L.parseScan('```json\n' + JSON.stringify({ cards: [raw], unreadable: 0 }) + '\n```').cards[0];
  assert.deepEqual(c.owner, {});
  assert.notEqual(lv(c).level, 'green');
});

test('Dot case 4: no valid or fresh rate means no green, never a silent 150', () => {
  for (const r of [null, { rate: null, date: '2026-12-27' }, { rate: 0 }, { rate: 'abc', date: '2026-12-27' }]) {
    const f = lv(GOOD(), r); assert.equal(f.level, 'none'); assert.equal(f.tagUsd, null);
  }
  for (const d of ['', '2026-12-01', '2027-01-05', '2026-12-28']) assert.equal(lv(GOOD(), { rate: 150, date: d }).level, 'yellow', d);
});

test('Dot case 5: red only on proven sales, never on listings or guide prices', () => {
  const guideOnly = { ...GOOD(), tag_yen: 9000, comps: [], guide_usd: 40 };
  const f = lv(guideOnly); assert.equal(f.level, 'yellow'); assert.equal(f.hint, 'looks high'); assert.equal(f.basis, 'guide');
  assert.equal(lv({ ...GOOD(), tag_yen: 9000 }).level, 'red');
});

test('sales must be USD, eBay item pages, same grade, not repeated, not outliers', () => {
  const c = GOOD();
  c.comps = [sale(1), sale(1), sale(2, 40, '2026-12-20', { currency: 'JPY' }), sale(3, 40, '2026-12-20', { url: 'https://www.pricecharting.com/game/x' }),
    sale(4, 40, '2026-12-20', { grade: 'PSA 10' }), sale(5, 400), sale(6, 41)];
  const cc = L.compsCheck(c, TODAY);
  assert.equal(cc.n, 2); assert.equal(cc.outliers, 1);
  assert.deepEqual(cc.dropped.sort(), ['different grade', 'listed twice', 'no eBay item link', 'not in US dollars']);
  assert.equal(lv(c).level, 'yellow'); // 2 sales are not proof; their middle is only a hint
  // a slab needs sales of the same grade
  const slab = { ...GOOD(), condition: 'PSA 10' };
  assert.notEqual(lv(slab).level, 'green'); // raw sales don't price a slab
  slab.comps = [1, 2, 3].map(n => sale(n, 40, '2026-12-20', { grade: 'PSA 10' }));
  assert.equal(lv(slab).level, 'green');
  assert.equal(L.ebayItem('https://www.ebay.com/itm/Lugia-Neo/123456789012?x=1'), '123456789012');
  assert.equal(L.ebayItem('https://ebay.com.evil.com/itm/123456789012'), null);
});

test('owner checks and estimates: estimate alone is never green', () => {
  const c = { ...GOOD(), sure: false, tag_sure: false, comps: [], owner: { card: true, tag: true, cond: true, myPrice: 60 } };
  const f = lv(c); assert.equal(f.level, 'yellow'); assert.equal(f.basis, 'yours'); assert.equal(f.hint, 'looks cheap');
  // owner confirmations + real sales: green
  assert.equal(lv({ ...c, comps: GOOD().comps }).level, 'green');
});

test('fee and shipping headroom, and high-value cards', () => {
  // profit at 15%/$1 but gone at 20%/$3
  const thin = { ...GOOD(), tag_yen: 4900, comps: [1, 2, 3].map(n => sale(n, 40)) };
  const t = L.flipCheck(thin, RATE, { feePct: 15, shipUsd: 1, marginPct: 0 }, TODAY);
  assert.equal(t.level, 'yellow'); assert.ok(t.why.some(w => /fees or shipping/.test(w)));
  const big = { ...GOOD(), tag_yen: 30000, comps: [1, 2, 3].map(n => sale(n, 600)) };
  assert.equal(lv(big).level, 'yellow');
  assert.equal(lv({ ...big, owner: { card: true, tag: true, cond: true } }).level, 'green');
});

test('old saved scans and odd shapes stay safe', () => {
  const old = { name: 'Typhlosion', tag_yen: 4980, usd: 38, source: 'PriceCharting', sure: true, owner: undefined };
  const f = lv(old); assert.notEqual(f.level, 'green'); assert.notEqual(f.level, 'red');
  assert.equal(L.parseScan('```json\n{"cards":[null,7,"x",[1],{"name":"A","comps":"lots"}],"unreadable":"many"}\n```').cards.length, 1);
  assert.equal(L.parseScan('```json\n{"cards":"no"}\n```'), null);
});

test('boxes and rates are cleaned', () => {
  assert.deepEqual(L.cleanBox([0.1, 0.2, 0.3, 0.4]), [0.1, 0.2, 0.3, 0.4]);
  assert.equal(L.cleanBox([100, 200, 50, 50]), null);
  assert.equal(L.cleanBox(null), null);
  assert.deepEqual(L.readRate({ base: 'USD', date: '2026-12-24', rates: { JPY: 156.123 } }, 'frankfurter.dev', TODAY), { rate: 156.12, date: '2026-12-24', source: 'frankfurter.dev' });
  assert.equal(L.readRate({ rates: {} }), null);
});


test("Dot review 2: unrelated, unconfirmed or fake sales and unknown condition never make green", () => {
  const dot = { name: 'Pikachu', set: 'SV2a', number: '173', variant: 'Japanese holo', tag_yen: 3000, condition: 'unknown', box: [0.1, 0.1, 0.2, 0.2],
    sure: true, tag_sure: true, owner: {},
    comps: [1, 2, 3].map(n => ({ usd: 40, currency: 'USD', date: '2026-12-27', url: 'https://www.ebay.com/itm/1234567890' + n, grade: 'raw', title: 'English nonholo unrelated listing—not sold' })) };
  const parsed = L.parseScan('```json\n' + JSON.stringify({ cards: [{ ...dot, comps: dot.comps.map(x => ({ ...x, ok: true })) }], unreadable: 0 }) + '\n```').cards[0];
  assert.ok(parsed.comps.every(x => x.ok === false)); // the model can't mark sales checked
  assert.notEqual(lv(parsed).level, 'green');
  assert.ok(lv(parsed).why.includes('Condition unknown'));
  assert.equal(L.compsCheck(dot, TODAY).n, 0); // 11-digit ids are not eBay item numbers
  // real-looking ids, a real condition, but the owner hasn't opened the sales: still not green
  const ids = { ...dot, condition: '状態A', comps: [1, 2, 3].map(n => sale(n, 40, '2026-12-27', { ok: false, title: 'Pikachu 173/165 SV2a Japanese' })) };
  const f = lv(ids); assert.equal(f.level, 'yellow'); assert.ok(f.why.some(w => /Open and confirm 3 more/.test(w))); assert.equal(f.basis, 'unconfirmed');
  // titles that say English, not sold, or another number are dropped even if ticked
  const bad = { ...ids, comps: [sale(1, 40, '2026-12-27', { title: 'Pikachu 173 English' }), sale(2, 40, '2026-12-27', { title: 'Pikachu 173 not sold' }), sale(3, 40, '2026-12-27', { title: 'Pikachu 098 SV2a Japanese' })] };
  assert.deepEqual(L.compsCheck(bad, TODAY).dropped.sort(), ['title lacks this card number', 'title says English', 'title says not sold']);
  // owner ticks can't stand in for a missing print or condition
  const blank = { ...ids, set: '', number: '', variant: '', condition: '', owner: { card: true, tag: true, cond: true }, comps: [1, 2, 3].map(n => sale(n, 40)) };
  const fb = lv(blank); assert.notEqual(fb.level, 'green'); assert.ok(fb.why.includes('Condition unknown')); assert.ok(fb.why.some(w => /Exact print/.test(w)));
  // the same card with confirmed sales is green
  assert.equal(lv({ ...ids, comps: [1, 2, 3].map(n => sale(n, 40, '2026-12-27', { title: 'Pikachu 173/165 SV2a Japanese' })) }).level, 'green');
});

test('condition must be a real one', () => {
  for (const c of ['unknown', '', '?', 'n/a', 'good', 'used']) assert.equal(L.condClass(c), null, c);
  assert.equal(L.condClass('状態A'), 'raw A'); assert.equal(L.condClass('状態B'), 'raw B'); assert.equal(L.condClass('NM'), 'raw A');
  assert.equal(L.condClass('HP'), 'raw C'); assert.equal(L.condClass('PSA 10'), 'PSA 10');
});

test('one scan stays under the 50 cent cap on the cheaper model', () => {
  const lim = { searches: 3, fetches: 1, searchTok: 6000, fetchTok: 3000, baseTok: 4000, maxTokens: 8000 };
  assert.ok(L.worstCaseUsd({ inUsd: 2, outUsd: 10 }, lim) <= 0.5);
  assert.ok(L.worstCaseUsd({ inUsd: 4, outUsd: 20 }, lim) > 0.5); // Opus is blocked by the cap
});

test('Dot review 3: impossible grades and English titles', () => {
  for (const g of ['PSA 99', 'PSA 9.5', 'CGC 11', 'BGS 9.3', 'CGC 0', 'PSA', 'ARS 9.5']) { assert.equal(L.gradeOf(g), 'bad', g); assert.equal(L.condClass(g), null, g); }
  for (const g of ['PSA 10', 'PSA 8.5', 'BGS 9.5', 'CGC 10', 'ARS 10']) assert.equal(L.condClass(g), g);
  assert.notEqual(lv({ ...GOOD(), condition: 'PSA 99', comps: [1, 2, 3].map(n => sale(n, 40, '2026-12-20', { grade: 'PSA 99' })) }).level, 'green');
  const c = { ...GOOD(), comps: [sale(1, 40, '2026-12-20', { title: 'Lugia 9 English not Japanese' }), sale(2, 40, '2026-12-20', { title: 'Lugia 009 ENG holo' }), sale(3, 40, '2026-12-20', { grade: 'PSA 99' })] };
  assert.deepEqual(L.compsCheck(c, TODAY).dropped.sort(), ['impossible grade', 'title says English', 'title says English']);
});

test('triage lists a few cards worth checking, never as verdicts', () => {
  const un = n => sale(n, 40, '2026-12-20', { ok: false });
  const cards = [
    { ...GOOD(), name: 'A', tag_yen: 1500, comps: [un(1), un(2), un(3)] },           // est. big margin
    { ...GOOD(), name: 'B', tag_yen: 5200, comps: [un(4), un(5), un(6)] },           // over max: not listed
    { ...GOOD(), name: 'C', tag_yen: 2500, comps: [], guide_usd: 40 },               // guide only: listed, lower margin
    { ...GOOD(), name: 'D', tag_yen: 1000 },                                          // already green: not in triage
    { ...GOOD(), name: 'E', tag_yen: 9000, comps: [], guide_usd: 40 },               // looks high: not listed
  ];
  const t = L.triage(cards, RATE, OPTS, TODAY, 5).map(r => r.card.name);
  assert.deepEqual(t, ['A', 'C']);
  assert.ok(L.triage(cards, RATE, OPTS, TODAY, 5).every(r => r.flip.level === 'yellow'));
});

test('Dot review 4: a rate without a trustworthy date is refused, never stamped today', () => {
  // Shapes the two free providers send (no keys needed)
  const frank = { amount: 1, base: 'USD', date: '2026-12-26', rates: { JPY: 162.57 } };
  const er = { result: 'success', time_last_update_utc: 'Sat, 27 Dec 2026 00:02:31 +0000', base_code: 'USD', rates: { JPY: 161.920312 } };
  assert.deepEqual(L.readRate(frank, 'frankfurter.dev', TODAY), { rate: 162.57, date: '2026-12-26', source: 'frankfurter.dev' });
  assert.deepEqual(L.readRate(er, 'open.er-api.com', TODAY), { rate: 161.92, date: '2026-12-27', source: 'open.er-api.com' });
  for (const bad of [
    { rates: { JPY: 155 } },                                   // no date (Dot's case)
    { date: '', rates: { JPY: 155 } }, { date: '2026-13-01', rates: { JPY: 155 } }, { date: '27/12/2026', rates: { JPY: 155 } },
    { date: '2026-12-29', rates: { JPY: 155 } },               // after today
    { time_last_update_utc: 'not a date', rates: { JPY: 155 } },
    { date: '2026-12-26', rates: { JPY: 0.0067 } },            // upside down
  ]) assert.equal(L.readRate(bad, 'x', TODAY), null, JSON.stringify(bad));
  // A refused reply leaves the old rate stale: no Good buy on it.
  assert.equal(L.rateCheck({ rate: 155, date: '' }, TODAY).fresh, false);
});
