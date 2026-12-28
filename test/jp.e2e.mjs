// No-cost end-to-end test of the Japanese card app (jp/): a sample case photo plus a mock Claude reply,
// pasted through the free "Paste Claude's reply" route. Every request off this machine is blocked, so it
// can't spend anything. Run: node --test test/jp.e2e.mjs (skips if Playwright isn't installed).
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let chromium = null;
const SHOTS = process.env.JP_SHOTS || ''; // folder for phone-width screenshots, if set
const shot = async (p, name, sel) => { if (!SHOTS) return; if (sel) await p.evaluate(s => { const e = document.querySelector(s); if (e) { e.scrollIntoView(); window.scrollBy(0, -70); } }, sel); await p.screenshot({ path: path.join(SHOTS, name + '.png') }); };
try { chromium = createRequire(import.meta.url)('playwright').chromium; } catch (e) { /* not installed */ }

test('case photo -> pasted reply -> shortlist, with no paid call', { skip: !chromium && 'Playwright not installed' }, async () => {
  const srv = http.createServer((q, r) => {
    let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; // like GitHub Pages
    fs.readFile(f, (e, d) => {
      if (e) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); r.end(d);
    });
  });
  await new Promise(ok => srv.listen(0, ok));
  const base = 'http://localhost:' + srv.address().port;
  const b = await chromium.launch();
  try {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1 })).newPage();
    const errors = [], outside = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.route(u => !String(u).startsWith(base), r => { outside.push(r.request().url()); r.abort(); });
    await p.goto(base + '/jp/index.html'); await p.waitForTimeout(300);
    await p.evaluate(() => localStorage.setItem('jp-claude-key', 'sk-ant-fake-not-real'));
    await p.reload(); await p.waitForTimeout(300);

    // A representative case photo: 6 cards in two rows, each with a yen tag under it.
    await p.evaluate(async () => {
      tab = 'scan'; render();
      const c = document.createElement('canvas'); c.width = 1200; c.height = 900; const g = c.getContext('2d');
      g.fillStyle = '#2a2f3a'; g.fillRect(0, 0, 1200, 900);
      for (let i = 0; i < 6; i++) {
        const x = 60 + (i % 3) * 380, y = 60 + Math.floor(i / 3) * 420;
        g.fillStyle = ['#c84', '#48c', '#8c4', '#c48', '#4c8', '#cc4'][i]; g.fillRect(x, y, 240, 330);
        g.fillStyle = '#fff'; g.fillRect(x, y + 340, 240, 50); g.fillStyle = '#000'; g.font = '32px sans-serif'; g.fillText('¥' + [1000, 1500, 5200, 9800, 2500, 3000][i], x + 20, y + 378);
      }
      const im = new Image(); im.src = c.toDataURL(); await new Promise(r => im.onload = r);
      scan.photo = im; scan.photoId = 1; render();
    });

    // Rate: the first provider answers with no date (Dot's case), so the app moves on to the backup and labels it.
    await p.unroute(u => !String(u).startsWith(base));
    const fx = { frank: { amount: 1, base: 'USD', rates: { JPY: 155 } }, er: { result: 'success', time_last_update_utc: new Date().toUTCString(), rates: { JPY: 161.920312 } } };
    await p.route(u => !String(u).startsWith(base), r => {
      const u = r.request().url(); outside.push(u);
      if (u.includes('frankfurter.dev')) return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(fx.frank) });
      if (u.includes('open.er-api.com')) return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(fx.er) });
      return r.abort();
    });
    await p.click('#fx'); await p.waitForTimeout(300);
    const rate1 = await p.evaluate(() => ({ rate: yenRate, date: rateDate, src: rateSrc, fresh: L.rateCheck(rateInfo()).fresh, text: document.querySelector('.rate .hint').textContent }));
    assert.equal(rate1.rate, 161.92); assert.equal(rate1.src, 'open.er-api.com'); assert.ok(rate1.fresh);
    assert.match(rate1.text, /open\.er-api\.com, dated \d{4}-\d{2}-\d{2}/);
    await shot(p, '01-rate-backup-provider', '.rate');
    // Both providers undated: nothing is stamped, old rate kept with its own date.
    fx.er = { result: 'success', rates: { JPY: 170 } };
    await p.evaluate(() => { yenRate = 150; rateDate = '2026-01-01'; rateSrc = 'typed by you'; render(); });
    await p.click('#fx'); await p.waitForTimeout(300);
    const rate2 = await p.evaluate(() => ({ rate: yenRate, date: rateDate, fresh: L.rateCheck(rateInfo()).fresh, text: document.querySelector('.rate .hint').textContent }));
    assert.deepEqual([rate2.rate, rate2.date, rate2.fresh], [150, '2026-01-01', false]);
    assert.match(rate2.text, /not checked in the last 3 days/);
    // A typed rate is labeled as typed, dated today.
    await p.evaluate(() => { const r = document.querySelector('#rate'); r.value = '150'; r.onchange(); });
    assert.match(await p.evaluate(() => document.querySelector('.rate .hint').textContent), /typed by you, dated/);

    const ui = await p.evaluate(() => ({
      paidButton: !!document.querySelector('#autoscan'), keyBox: !!document.querySelector('#claudekey'),
      paste: !!document.querySelector('#pastebox'), prompt: AUTO_PROMPT().length,
    }));
    assert.equal(ui.paidButton, false, 'paid auto scan button must be hidden');
    assert.equal(ui.keyBox, false, 'API key box hidden while paid scans are off');
    assert.ok(ui.paste && ui.prompt > 500);
    assert.match(await p.evaluate(async () => { await autoScan(); const m = auto.err; auto.err = ''; return m; }), /switched off/);

    // Mock reply, written the way Claude answers the prompt.
    const today = await p.evaluate(() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); });
    const sale = (n, usd, extra = {}) => ({ usd, currency: 'USD', date: today, url: 'https://www.ebay.com/itm/' + (300000000000 + n), grade: 'ungraded', title: 'Pokemon Japanese holo #' + (extra.no || ''), ...extra });
    const box = i => [(60 + (i % 3) * 380) / 1200, (60 + Math.floor(i / 3) * 420) / 900, 240 / 1200, 330 / 900];
    const cards = [
      { name: 'Lugia', set: 'Neo Genesis', number: '9', variant: 'holo', tag_yen: 1000, condition: '状態A', box: box(0), sure: true, tag_sure: true, comps: [sale(1, 40, { no: '009' }), sale(2, 42, { no: '9' }), sale(3, 39, { no: '009/111' })] },
      { name: 'Ho-Oh', set: 'Neo Revelation', number: '7', variant: 'holo', tag_yen: 1500, condition: '状態A', box: box(1), sure: true, tag_sure: true, guide_usd: 35 },
      { name: 'Celebi', set: 'Neo Destiny', number: '1', variant: 'holo', tag_yen: 5200, condition: '状態B', box: box(2), sure: true, tag_sure: true, comps: [sale(4, 30, { no: 1 }), sale(5, 31, { no: 1 }), sale(6, 29, { no: 1 })] },
      { name: 'Charizard', set: 'Base', number: '6', variant: 'holo', tag_yen: 9800, condition: 'PSA 99', box: box(3), sure: true, tag_sure: true, comps: [sale(7, 900, { grade: 'PSA 99', no: 6 })] },
      { name: 'Suicune', set: 'Neo 3', number: '13', variant: 'holo', tag_yen: 2500, condition: '状態A', box: box(4), sure: true, tag_sure: true, comps: [sale(8, 45, { title: 'Suicune 13 English not Japanese' }), sale(9, 44, { no: 13 }), sale(10, 46, { no: 13 })] },
      { name: 'Raikou', tag_yen: 3000, box: box(5), sure: false, tag_sure: false },
    ];
    const reply = 'Here is the case.\n```json\n' + JSON.stringify({ cards, unreadable: 1 }) + '\n```';
    await p.evaluate(() => localStorage.setItem('jp-list', JSON.stringify([{ name: 'Old pick', tag_yen: 1000, usd: 20 }])));
    await p.evaluate(() => { shopList = load('jp-list', []); render(); });
    await shot(p, '02-paste-box', '#copyprompt');
    await p.fill('#pastebox', reply); await p.click('#pasteok'); await p.waitForTimeout(200);
    await shot(p, '03-shortlist-check-first', '.triage');

    const out = await p.evaluate(() => ({
      levels: auto.run.cards.map(c => L.flipCheck(c, rateInfo(), flipOpts).level),
      rows: document.querySelectorAll('.arow[data-aopen]').length,
      triage: [...document.querySelectorAll('.tri')].map(e => e.textContent),
      unverified: document.querySelectorAll('.arow .sub').length && [...document.querySelectorAll('.arow .sub')].filter(e => /Claude read \(unverified\)/.test(e.textContent)).length,
      crops: auto.run.cards.filter(c => c.crop).length, saved: autoRuns[0].model, owner: auto.run.cards.every(c => JSON.stringify(c.owner) === '{}'),
      charizard: L.flipCheck(auto.run.cards[3], rateInfo(), flipOpts).why.join(' '),
      suicune: L.compsCheck(auto.run.cards[4]).dropped,
    }));
    assert.equal(out.rows, 6);
    assert.ok(!out.levels.includes('green'), 'nothing is a Good buy before the owner checks it: ' + out.levels);
    assert.ok(out.triage.length >= 2 && out.triage.length <= 5, 'short check-first list: ' + out.triage);
    assert.match(out.triage[0], /Lugia/);
    assert.ok(!out.triage.some(t => /Charizard|Raikou/.test(t)));
    assert.equal(out.unverified, 6);
    assert.equal(out.crops, 6); assert.equal(out.saved, 'pasted'); assert.ok(out.owner);
    assert.deepEqual(out.suicune, ['title says English']);

    // Owner opens Lugia, ticks its three sales: now it's a Good buy.
    await p.evaluate(() => [...document.querySelectorAll('.arow[data-aopen]')].find(e => e.textContent.includes('Lugia')).click());
    await p.evaluate(() => { document.querySelectorAll('[data-sale]').forEach(b => b.checked = true); document.querySelector('#fxsave').click(); });
    await shot(p, '04-lugia-ticked', '.afix');
    assert.equal(await p.evaluate(() => L.flipCheck(auto.run.cards[0], rateInfo(), flipOpts).level), 'green');
    // Celebi is a proven loss once its sales are ticked; Charizard (PSA 99) can't go green even with every tick.
    await p.evaluate(() => { auto.run.cards[3].owner = { card: true, tag: true, cond: true, at: 'x' }; auto.run.cards[3].comps.forEach(c => c.ok = true); saveRuns(); render(); });
    assert.notEqual(await p.evaluate(() => L.flipCheck(auto.run.cards[3], rateInfo(), flipOpts).level), 'green');

    // Reload: the pasted scan, the ticks and the shopping list are still there.
    await p.evaluate(() => { const c = auto.run.cards[0]; shopList.push({ name: c.name, tag_yen: c.tag_yen, usd: 40 }); store('jp-list', shopList); });
    await p.reload(); await p.waitForTimeout(400);
    const after = await p.evaluate(() => { tab = 'scan'; render(); return { runs: autoRuns.length, model: autoRuns[0].model, ticked: autoRuns[0].cards[0].comps.filter(c => c.ok).length, list: shopList.map(x => x.name), key: !!document.querySelector('#claudekey') }; });
    assert.deepEqual(after, { runs: 1, model: 'pasted', ticked: 3, list: ['Old pick', 'Lugia'], key: false });
    await p.evaluate(() => { auto.run = autoRuns[0]; auto.open = -1; render(); });
    await shot(p, '05-after-reload', '.quick h3');

    // Offline: the app shell comes from the phone's cache, past scans and the list still open, and the check-by-hand list shows.
    await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 5000 }).catch(() => {});
    await p.context().setOffline(true);
    await p.reload(); await p.waitForTimeout(500);
    const off = await p.evaluate(() => { tab = 'scan'; render(); return { online: navigator.onLine, runs: autoRuns.length, list: shopList.length, checklist: /check by hand/i.test(document.body.textContent), past: !!document.querySelector('[data-run]') }; });
    assert.deepEqual(off, { online: false, runs: 1, list: 2, checklist: true, past: true });
    await shot(p, '06-offline', '.quick');
    await p.context().setOffline(false);

    // A broken paste is refused, and nothing ever left this machine.
    await p.evaluate(() => { auto.open = -1; render(); });
    assert.match(await p.evaluate(() => importReply('no json here')), /doesn't have the card list/);
    assert.deepEqual(errors, []);
    assert.ok(outside.every(u => !/anthropic|claude\.ai|jsdelivr/.test(u)), 'no call to Claude: ' + outside);
    assert.ok(outside.every(u => /frankfurter\.dev|open\.er-api\.com|fonts\.|tcgdex/.test(u)), 'only the rate providers were asked: ' + outside);
  } finally { await b.close(); srv.close(); }
});
