import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const L = createRequire(import.meta.url)('../psa10/logic.js');

const COLLECTR = `Portfolio Name,Category,Set,Product Name,Card Number,Rarity,Variance,Grade,Card Condition,Average Cost Paid,Quantity,Market Price (As of 2026-12-01),Price Override,Watchlist,Date Added,Notes
Main,Pokemon,Obsidian Flames,Charizard ex,223/197,Special Illustration Rare,Holofoil,Ungraded,Near Mint,$40.00,2,$58.12,,false,2026-11-01,
Main,Pokemon Japan,SV-P Promotional Cards,"Pikachu, Van Gogh",085/SV-P,Promo,Normal,Ungraded,Near Mint,,1,$120.50,,false,2026-11-01,
Main,Pokemon,Obsidian Flames,Charizard ex,223/197,Special Illustration Rare,Holofoil,Ungraded,Near Mint,$40.00,1,$58.12,,false,2026-11-02,
Main,Pokemon,Prismatic Evolutions,Prismatic Evolutions Elite Trainer Box,,,,,,,1,$90.00,,false,2026-11-02,`;

test('Collectr export: columns, Japanese, quotes, duplicates merged, sealed marked', () => {
  const cards = L.parseList(COLLECTR);
  assert.equal(cards.length, 3);
  const [zard, pika, etb] = cards;
  assert.equal(zard.name, 'Charizard ex'); assert.equal(zard.set, 'Obsidian Flames'); assert.equal(zard.number, '223/197');
  assert.equal(zard.qty, 3); assert.equal(zard.raw, 58.12); assert.equal(zard.paid, 40); assert.equal(zard.jp, false); assert.equal(zard.variant, 'Holofoil');
  assert.equal(pika.name, 'Pikachu, Van Gogh'); assert.equal(pika.jp, true);
  assert.equal(etb.sealed, true); assert.equal(zard.sealed, false);
});

test('plain lines and one-field lines', () => {
  const cards = L.parseList('Charizard, Base Set, 4/102\nUmbreon VMAX 215/203 Evolving Skies\nBlastoise, Base Set Japanese, 9');
  assert.equal(cards.length, 3);
  assert.equal(cards[0].set, 'Base Set'); assert.equal(cards[0].number, '4/102');
  assert.equal(cards[1].name, 'Umbreon VMAX 215/203 Evolving Skies'); assert.equal(cards[1].set, '');
  assert.equal(cards[2].jp, true);
});

test('tab-separated paste from a spreadsheet', () => {
  const cards = L.parseList('Name\tSet\tNumber\tQty\nMew ex\t151\t205/165\t2');
  assert.equal(cards[0].name, 'Mew ex'); assert.equal(cards[0].qty, 2);
});

test('Claude reply: last json block, bad links dropped, numbers cleaned', () => {
  const r = L.parseReply('some text\n```json\n{"cards":[{"i":1,"psa10":"$1,250","source":"PriceCharting","comps":12,"url":"https://www.pricecharting.com/game/x","sure":true},{"i":2,"psa10":null,"url":"https://evil.example/x","sure":true}]}\n```');
  assert.equal(r[0].psa10, 1250); assert.equal(r[0].comps, 12); assert.equal(r[0].url, 'https://www.pricecharting.com/game/x');
  assert.equal(r[1].psa10, null); assert.equal(r[1].url, '');
  assert.equal(L.parseReply('no json here'), null);
});

test('confidence: few sales or unsure means check', () => {
  assert.equal(L.confidence({ v: { psa10: 100, comps: 10, sure: true } }), 'ok');
  assert.equal(L.confidence({ v: { psa10: 100, comps: 2, sure: true } }), 'check');
  assert.equal(L.confidence({ v: { psa10: 100, comps: null, sure: false } }), 'check');
  assert.equal(L.confidence({ v: { psa10: 100, by: 'you' } }), 'ok');
  assert.equal(L.confidence({}), 'none');
  assert.equal(L.confidence({ sealed: true }), 'sealed');
});

test('totals count quantity, sorting puts biggest first', () => {
  const cards = [{ qty: 2, v: { psa10: 100, comps: 5 } }, { qty: 1, v: { psa10: 300, comps: 1 } }, { qty: 1 }];
  const t = L.totals(cards);
  assert.equal(t.value, 500); assert.equal(t.priced, 2); assert.equal(t.check, 1); assert.equal(t.todo, 1);
  assert.equal(L.sortCards(cards, 'value')[0].v.psa10, 300);
  assert.equal(L.sortCards(cards, 'check')[0].v.psa10, 300);
});

test('export reads back in with its prices', () => {
  const cards = L.parseList(COLLECTR);
  cards[0].v = { psa10: 410.5, source: 'eBay sold', comps: 8, url: 'https://www.ebay.com/itm/1', sure: true, note: 'avg of 8, "recent"', at: '2026-12-01T00:00:00Z' };
  cards[1].v = { psa10: 900, source: 'PriceCharting', comps: 1, sure: true };
  const csv = L.toCsv(cards);
  assert.match(csv.split('\n')[1], /^Charizard ex,Obsidian Flames,223\/197,Holofoil,no,3,Ungraded,58.12,410.5,1231.5,eBay sold,8,Good,/);
  const back = L.parseList(csv);
  assert.equal(back[0].v.psa10, 410.5); assert.equal(back[0].v.comps, 8); assert.equal(back[0].qty, 3); assert.equal(back[0].raw, 58.12);
  assert.equal(back[0].v.note, 'avg of 8, "recent"');
  assert.equal(back[1].jp, true); assert.equal(back[1].v.sure, false); // was "Check"
  assert.equal(back[2].v, undefined);
});

test('Japanese cards: search says Japanese, prompt says Japanese price only', () => {
  const [, pika] = L.parseList(COLLECTR);
  assert.match(L.searchText(pika, true), /Japanese PSA 10$/);
  const p = L.prompt([pika]);
  assert.match(p, /1\. Pikachu, Van Gogh \| set: SV-P Promotional Cards \| #085\/SV-P \| version: Normal \| JAPANESE card/);
  assert.match(p, /never the English/);
  assert.match(L.links(pika)[0].href, /LH_Sold=1/);
});

test('Collectr slabs: a PSA 10 keeps its Collectr price, other grades are not raw prices, sealed without rarity', () => {
  const cards = L.parseList(`Portfolio,Product Name,Set,Card Number,Rarity,Variance,Grade,Card Condition,Quantity,Market Price
main,Blastoise (JP),Base Set (Japanese),009,Rare,,PSA 10,,1,4549.21
main,Sabrina's Gengar (JP),Gym Challenge (Japanese),094,Rare,,PSA 9,,1,1493.15
main,Shining Gyarados,Neo Revelation,65,Secret Rare,Unlimited Holofoil,Ungraded,Near Mint,1,1053.00
main,Holiday Calendar 2023,Miscellaneous Cards & Products,,,,,,1,131.27`);
  const [bl, ge, gy, cal] = cards;
  assert.equal(bl.v.psa10, 4549.21); assert.equal(bl.raw, null); assert.equal(bl.jp, true); assert.equal(L.confidence(bl), 'ok');
  assert.equal(ge.v, undefined); assert.equal(ge.raw, null); assert.equal(ge.gradedPrice, 1493.15);
  assert.equal(gy.raw, 1053); assert.equal(gy.v, undefined);
  assert.equal(cal.sealed, true);
});

test('value filter: keeps cards at or above the amount, and cards with no price', () => {
  assert.equal(L.keep({ raw: 30 }, 50), false);
  assert.equal(L.keep({ raw: 50 }, 50), true);
  assert.equal(L.keep({ raw: null, gradedPrice: 120 }, 50), true);
  assert.equal(L.keep({}, 50), true);
  assert.equal(L.keep({ raw: 1 }, 0), true);
});

test('top N by value now, combined with the minimum, list order kept', () => {
  const cards = [{ n: 'a', raw: 5 }, { n: 'b', raw: 90 }, { n: 'c' }, { n: 'd', gradedPrice: 300 }, { n: 'e', raw: 40 }];
  assert.deepEqual(L.pick(cards, 0, 2).map(c => c.n), ['b', 'd']);
  assert.deepEqual(L.pick(cards, 0, 0).map(c => c.n), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(L.pick(cards, 50, 0).map(c => c.n), ['b', 'c', 'd']);
  assert.deepEqual(L.pick(cards, 0, 4).map(c => c.n), ['a', 'b', 'd', 'e']);
});
