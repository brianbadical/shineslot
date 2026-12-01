// PSA 10 Values: pure helpers (no network, no page). Tested by test/psa10.test.mjs.
(function (root) {
  // ---------- reading a list ----------
  // Split CSV or tab text into rows of cells. Handles "quoted, cells" and "" inside quotes.
  function splitRows(text) {
    text = String(text || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
    const first = text.split('\n').find(l => l.trim()) || '';
    const sep = (first.match(/\t/g) || []).length > (first.match(/,/g) || []).length ? '\t' : ',';
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"' && cell.trim() === '') { q = true; cell = ''; }
      else if (ch === sep) { row.push(cell.trim()); cell = ''; }
      else if (ch === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    row.push(cell.trim()); rows.push(row);
    return rows.filter(r => r.some(c => c !== ''));
  }

  const key = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  // Which header names mean what (Collectr's export, our own export, and common spreadsheets)
  const COLS = {
    name: ['productname', 'name', 'cardname', 'card', 'title', 'product', 'item'],
    set: ['set', 'setname', 'expansion', 'seriesset'],
    number: ['cardnumber', 'number', 'no', 'num', 'cardno', 'collectornumber', 'cardnum'],
    qty: ['quantity', 'qty', 'count', 'copies', 'amount'],
    rarity: ['rarity'],
    variant: ['variance', 'variant', 'printing', 'finish', 'edition', 'version'],
    category: ['category', 'game', 'language', 'lang', 'japanese'],
    grade: ['grade', 'condition', 'cardcondition', 'grading'],
    raw: ['marketprice', 'rawprice', 'price', 'marketvalue', 'value', 'currentprice'],
    paid: ['averagecostpaid', 'costpaid', 'paid', 'cost', 'purchaseprice', 'buyprice'],
    psa10: ['psa10value', 'psa10', 'psa10price'],
    source: ['source'],
    comps: ['soldcomps', 'comps', 'sales'],
    conf: ['confidence'],
    url: ['link', 'url'],
    note: ['note', 'notes'],
  };
  function headerMap(cells) {
    const k = cells.map(key), map = {};
    for (const [field, names] of Object.entries(COLS)) {
      let at = -1;
      for (const n of names) { at = k.findIndex((h, i) => (h === n || (n === 'marketprice' && h.startsWith(n))) && !Object.values(map).includes(i)); if (at >= 0) break; }
      if (at >= 0) map[field] = at;
    }
    return map.name != null ? map : null;
  }

  const money = v => { if (v == null || v === '') return null; const n = Number(String(v).replace(/[^0-9.]/g, '')); return isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null; };
  const JP_TEXT = /[぀-ヿ一-龯]/;
  function isJapanese(c) {
    return /japan|jpn/i.test([c.category, c.set, c.variant, c.name].join(' ')) || /\bjp\b/i.test([c.set, c.variant].join(' ')) || JP_TEXT.test(c.name + c.set);
  }
  const SEALED = /\b(booster (box|pack|bundle|display)|elite trainer box|etb|tin|blister|collection box|premium collection|bundle|display box|sealed|build ?& ?battle|case)\b/i;
  function isSealed(c) { return !c.number && SEALED.test(c.name); }

  // A Collectr export, our own export, or plain lines like "Charizard, Base Set, 4/102"
  function parseList(text) {
    const rows = splitRows(text);
    if (!rows.length) return [];
    const map = headerMap(rows[0]);
    const body = map ? rows.slice(1) : rows;
    const get = (r, f, i) => map ? (map[f] != null ? (r[map[f]] || '') : '') : (r[i] || '');
    const cards = body.map(r => {
      const c = {
        name: get(r, 'name', 0), set: get(r, 'set', 1), number: get(r, 'number', 2),
        qty: Math.max(1, Math.round(Number(String(get(r, 'qty', 3)).replace(/[^0-9.]/g, '')) || 1)),
        variant: get(r, 'variant', 9), category: get(r, 'category', 9), grade: get(r, 'grade', 9),
        raw: money(get(r, 'raw', 9)), paid: money(get(r, 'paid', 9)),
      };
      if (!map && r.length === 1) { c.set = ''; c.number = ''; } // one free-text line per card
      c.rarity = get(r, 'rarity', 9);
      // A slab: Collectr's price is the price at that grade, not a raw price
      const slab = String(c.grade).match(/\b(PSA|BGS|CGC|SGC|TAG|ACE)\s*(\d+(?:\.5)?)/i);
      if (slab) { c.gradedPrice = c.raw; c.raw = null; }
      c.jp = map && map.category != null && key(rows[0][map.category]) === 'japanese' ? /^(y|yes|true|1)$/i.test(c.category) : isJapanese(c);
      c.sealed = isSealed(c) || (!!map && map.rarity != null && !c.number && !c.rarity && !slab);
      if (slab && /^psa$/i.test(slab[1]) && slab[2] === '10' && c.gradedPrice != null) c.v = { psa10: c.gradedPrice, source: 'Collectr (your PSA 10)', comps: null, url: '', sure: true, note: '', by: 'file' };
      const p = map ? money(get(r, 'psa10')) : null;
      if (p != null) {
        const comps = Number(get(r, 'comps'));
        c.v = { psa10: p, source: get(r, 'source') || 'File', comps: isFinite(comps) && get(r, 'comps') !== '' ? comps : null, url: safeUrl(get(r, 'url')),
          sure: !/check/i.test(get(r, 'conf')), note: get(r, 'note'), by: 'file' };
      }
      return c;
    }).filter(c => c.name && !/^total/i.test(c.name));
    return merge(cards);
  }
  // The same card twice: one line, quantities added up
  function merge(cards) {
    const out = [], seen = {};
    for (const c of cards) {
      const k = [key(c.name), key(c.set), key(c.number), key(c.variant), c.jp, key(c.grade)].join('|');
      if (seen[k]) { seen[k].qty += c.qty; continue; }
      seen[k] = c; out.push(c);
    }
    return out;
  }

  // ---------- results from Claude ----------
  function parseReply(text) {
    const blocks = String(text || '').match(/```(?:json)?\s*([\s\S]*?)```/g);
    const raw = blocks ? blocks[blocks.length - 1].replace(/^```(?:json)?\s*/, '').replace(/```$/, '') : String(text || '');
    let o; try { o = JSON.parse(raw.trim()); } catch (e) { return null; }
    if (!o || !Array.isArray(o.cards)) return null;
    return o.cards.filter(c => c && typeof c === 'object' && Number(c.i) >= 1).map(c => ({
      i: Math.round(Number(c.i)), psa10: money(c.psa10), raw: money(c.raw), source: String(c.source || '').slice(0, 60),
      comps: c.comps == null || c.comps === '' || !isFinite(Number(c.comps)) ? null : Math.max(0, Math.round(Number(c.comps))),
      url: safeUrl(c.url), sure: c.sure !== false, note: String(c.note || '').slice(0, 200),
    }));
  }
  const OK_SITES = /^https:\/\/([a-z0-9-]+\.)*(pricecharting\.com|ebay\.com|psacard\.com|getcollectr\.com)\//i;
  function safeUrl(u) { u = String(u || '').trim(); return OK_SITES.test(u) ? u : ''; }

  // How much to trust a value: ok, check (not sure of the card, or fewer than 3 sales), none, sealed
  function confidence(c) {
    if (c.sealed) return 'sealed';
    const v = c.v;
    if (!v || v.psa10 == null) return 'none';
    if (v.by === 'you') return 'ok';
    if (v.sure === false) return 'check';
    if (v.comps != null && v.comps < 3) return 'check';
    return 'ok';
  }

  function totals(cards) {
    let value = 0, priced = 0, check = 0, todo = 0, count = 0;
    for (const c of cards) {
      const f = confidence(c);
      count += c.qty;
      if (c.v && c.v.psa10 != null) { value += c.v.psa10 * c.qty; priced++; }
      if (f === 'check') check++;
      if (f === 'none') todo++;
    }
    return { value: Math.round(value * 100) / 100, priced, check, todo, count, lines: cards.length };
  }

  function sortCards(cards, how) {
    const list = cards.map((c, i) => ({ c, i }));
    const val = x => (x.c.v && x.c.v.psa10) || 0;
    const rank = { check: 0, none: 1, ok: 2, sealed: 3 };
    if (how === 'value') list.sort((a, b) => val(b) - val(a) || a.i - b.i);
    else if (how === 'check') list.sort((a, b) => rank[confidence(a.c)] - rank[confidence(b.c)] || val(b) - val(a));
    return list.map(x => x.c);
  }

  // ---------- value filter for long lists ----------
  // What the card is worth now, from the list itself (raw price, or the slab's price at its grade).
  function nowValue(c) { return c.raw != null ? c.raw : c.gradedPrice != null ? c.gradedPrice : null; }
  // Keep cards worth min or more. Cards with no price in the list stay in, so nothing is lost by accident.
  function keep(c, min) { const v = nowValue(c); return !(min > 0) || v == null || v >= min; }

  // The cards to work on: worth min or more, and only the top N by value now (top 0 = all). Keeps list order.
  function pick(cards, min, top) {
    let out = cards.filter(c => keep(c, min));
    if (top > 0 && out.length > top) {
      const ranked = out.map((c, i) => ({ c, i, v: nowValue(c) })).sort((a, b) => (b.v == null ? -1 : b.v) - (a.v == null ? -1 : a.v) || a.i - b.i);
      const set = new Set(ranked.slice(0, top).map(x => x.c));
      out = out.filter(c => set.has(c));
    }
    return out;
  }

  // ---------- links for checking by hand ----------
  function searchText(c, withGrade) {
    return [c.name, c.set, String(c.number || '').split('/')[0], c.jp && !/japan/i.test(c.name + c.set) ? 'Japanese' : '', withGrade ? 'PSA 10' : ''].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  }
  const enc = encodeURIComponent;
  function links(c) {
    return [
      { label: 'eBay sold PSA 10', href: 'https://www.ebay.com/sch/i.html?_nkw=' + enc(searchText(c, true)) + '&LH_Sold=1&LH_Complete=1' },
      { label: 'PriceCharting', href: 'https://www.pricecharting.com/search-products?type=prices&q=' + enc(searchText(c, false)) },
      { label: 'PSA auction prices', href: 'https://www.psacard.com/auctionprices/search?q=' + enc(searchText(c, false)) },
      { label: 'Collectr', href: 'https://app.getcollectr.com/?query=' + enc(searchText(c, false)) },
    ];
  }

  // ---------- export ----------
  const CSV_HEAD = ['Name', 'Set', 'Number', 'Variant', 'Japanese', 'Qty', 'Grade', 'Raw price', 'PSA 10 value', 'PSA 10 total', 'Source', 'Sold comps', 'Confidence', 'Link', 'Note', 'Checked'];
  const CONF_WORD = { ok: 'Good', check: 'Check', none: 'No price', sealed: 'Sealed' };
  function toCsv(cards) {
    const cell = v => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const lines = [CSV_HEAD.join(',')].concat(cards.map(c => {
      const v = c.v || {};
      return [c.name, c.set, c.number, c.variant, c.jp ? 'yes' : 'no', c.qty, c.grade, c.raw, v.psa10, v.psa10 != null ? Math.round(v.psa10 * c.qty * 100) / 100 : '',
        v.source, v.comps, CONF_WORD[confidence(c)], v.url, v.note, v.at ? String(v.at).slice(0, 10) : ''].map(cell).join(',');
    }));
    return lines.join('\n') + '\n';
  }

  // ---------- the ask for Claude ----------
  function cardLine(c, i) {
    return (i + 1) + '. ' + [c.name, c.set ? 'set: ' + c.set : '', c.number ? '#' + c.number : '', c.variant ? 'version: ' + c.variant : '',
      c.jp ? 'JAPANESE card' : 'English card'].filter(Boolean).join(' | ');
  }
  function prompt(batch) {
    return 'Find what a PSA 10 copy of each card below sells for in the US right now.\n\n' + batch.map(cardLine).join('\n') + '\n\n' +
      'Where to look, best first:\n' +
      '1. PriceCharting: the exact card\'s page, its "PSA 10" price. Also note its "Ungraded" price.\n' +
      '2. eBay sold listings of PSA 10 copies from the last 90 days: average the recent sales and count them.\n' +
      '3. PSA auction prices (psacard.com/auctionprices) or Collectr when the others have little or nothing.\n' +
      'Rules:\n' +
      '- Match the exact version: set, number, holo or reverse holo, 1st edition, promo stamps, language.\n' +
      '- A JAPANESE card gets the Japanese PSA 10 price only, never the English version\'s price. The same goes the other way.\n' +
      '- Never guess a price from memory. If you find no PSA 10 sales, use null.\n' +
      '- comps = how many real sales the price rests on (eBay or PSA sales you counted; PriceCharting\'s sales count if it shows one). Use null if unknown.\n' +
      '- sure=false when you are not certain you found the right card or version.\n' +
      '- Keep notes to a few plain words.\n' +
      'End your reply with one ```json code block, exactly this shape, one entry per card, i = the card\'s number above:\n' +
      '{"cards":[{"i":1,"psa10":0,"raw":null,"source":"PriceCharting","comps":0,"url":"","sure":true,"note":""}]}';
  }

  const fmt = v => v == null ? '—' : '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: v < 100 ? 2 : 0, maximumFractionDigits: v < 100 ? 2 : 0 });

  const api = { nowValue, keep, pick, splitRows, headerMap, parseList, isJapanese, isSealed, parseReply, safeUrl, confidence, totals, sortCards, links, searchText, toCsv, prompt, cardLine, money: fmt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.P10 = api;
})(this);
