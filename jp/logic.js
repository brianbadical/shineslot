// Japanese Card Converter: pure helpers (no network, no page). Tested by test/jp.test.mjs.
(function (root) {
  // "sv2a" -> the set id as TCGdex spells it ("SV2a"). Returns null when no set matches.
  function findSetId(input, setIds) {
    const want = String(input || '').trim().toLowerCase().replace(/\s+/g, '');
    if (!want) return null;
    const exact = setIds.find(id => id.toLowerCase() === want);
    if (exact) return exact;
    const loose = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    return setIds.find(id => loose(id) === loose(want)) || null;
  }

  // "173/165", "#173", "173" -> "173". Keeps letters for promo numbers like "SV-P 001" or "TG05".
  function cleanNumber(input) {
    let s = String(input || '').trim();
    if (s.includes('/')) s = s.split('/')[0];
    return s.replace(/^#/, '').replace(/\s+/g, '').trim();
  }

  // Pick the card in a set whose number matches what was typed ("7" finds "007").
  function findLocalId(input, localIds) {
    const n = cleanNumber(input);
    if (!n) return null;
    const exact = localIds.find(l => l.toLowerCase() === n.toLowerCase());
    if (exact) return exact;
    if (/^\d+$/.test(n)) return localIds.find(l => /^\d+$/.test(l) && Number(l) === Number(n)) || null;
    return null;
  }

  // Japanese series id ("SV", "S", "SM", "XY", "BW") -> the English set id prefix.
  const SERIES = { SV: 'sv', S: 'swsh', SM: 'sm', XY: 'xy', BW: 'bw', M: 'me' };
  function seriesPrefix(jpSerieId) { return SERIES[String(jpSerieId || '').toUpperCase()] || null; }

  // Rank English cards that might be the same picture as the Japanese card. Best first.
  // en: [{id, localId, name, rarity?, set?{id}}]
  function rankMatches(jp, en) {
    const prefix = seriesPrefix(jp.serie);
    const score = c => {
      let s = 0;
      const setId = (c.set && c.set.id) || String(c.id).split('-').slice(0, -1).join('-');
      if (prefix && setId.toLowerCase().startsWith(prefix)) s += 4;
      if (jp.rarity && c.rarity && jp.rarity.toLowerCase() === c.rarity.toLowerCase()) s += 2;
      if (jp.localId && Number(c.localId) === Number(jp.localId)) s += 1;
      return s;
    };
    return en.map(c => ({ c, s: score(c) })).sort((a, b) => b.s - a.s).map(x => x.c);
  }

  // Prices the app shows. TCGdex pricing: { tcgplayer: {unit:'USD', <variant>: {marketPrice,...}}, cardmarket: {trend, avg30, unit:'EUR'} }
  function usdMarket(pricing) {
    const t = pricing && pricing.tcgplayer;
    if (!t) return null;
    // Unlimited before 1st edition: shop copies are rarely 1st edition, and its price is much higher
    const order = ['holofoil', 'normal', 'unlimited-holofoil', 'unlimitedHolofoil', 'unlimited', 'reverse-holofoil', 'reverseHolofoil', '1st-edition-holofoil', '1stEditionHolofoil', '1st-edition', '1stEdition'];
    const keys = order.filter(k => t[k]).concat(Object.keys(t).filter(k => t[k] && typeof t[k] === 'object' && !order.includes(k)));
    for (const k of keys) { const v = t[k].marketPrice || t[k].midPrice || t[k].lowPrice; if (v) return { usd: v, kind: k, productId: t[k].productId }; }
    return null;
  }
  function eurTrend(pricing) {
    const c = pricing && pricing.cardmarket;
    if (!c) return null;
    const v = c.trend || c.avg30 || c.avg7 || c.avg || c['trend-holo'] || c['avg30-holo'];
    return v ? v : null;
  }
  function money(v, cur) {
    if (v == null) return '—';
    const sign = cur === 'EUR' ? '€' : '$';
    return sign + (v >= 100 ? Math.round(v).toLocaleString('en-US') : v.toFixed(2));
  }

  function soldLink(q) { return 'https://www.ebay.com/sch/i.html?_nkw=' + encodeURIComponent(q) + '&LH_Sold=1&LH_Complete=1'; }
  function pcLink(q) { return 'https://www.pricecharting.com/search-products?type=prices&q=' + encodeURIComponent(q); }

  // Search words for one card: "Pikachu 173/165 japanese SV2a"
  function jpQuery(enName, jp) {
    const num = jp.official ? jp.localId + '/' + jp.official : jp.localId;
    return [enName || '', num, 'japanese', jp.setId].filter(Boolean).join(' ');
  }
  function enQuery(en) {
    const num = en.official ? en.localId + '/' + en.official : en.localId;
    return [en.name, num, en.setName].filter(Boolean).join(' ');
  }

  // "Venusaur ex" from English plus "フシギバナex" -> keep the ex/V/GX ending the Japanese card has.
  function englishName(baseName, jpName) {
    if (!baseName) return '';
    const base = baseName.replace(/\s+(ex|EX|GX|V|VMAX|VSTAR|V-UNION|BREAK|LV\.X|δ)$/,'').replace(/^(Mega|M)\s+/,'');
    const m = String(jpName || '').match(/(ex|EX|GX|VMAX|VSTAR|V|BREAK)$/);
    const mega = /^(メガ|M)/.test(String(jpName || ''));
    return (mega ? 'Mega ' : '') + base + (m ? ' ' + m[1] : '');
  }

  // Is the shop's ¥ price a good deal? refs: [{usd, label}] in order of trust; the first with a price is used.
  function dealCheck(yen, yenPerUsd, refs) {
    const y = Number(String(yen == null ? '' : yen).replace(/[^0-9.]/g, ''));
    const rate = Number(yenPerUsd) || 150;
    const tagUsd = y > 0 ? y / rate : null;
    const ref = (refs || []).find(r => r && r.usd > 0) || null;
    if (!tagUsd || !ref) return { tagUsd, ref, ratio: null, level: 'none' };
    const ratio = tagUsd / ref.usd;
    return { tagUsd, ref, ratio, level: ratio <= 0.8 ? 'good' : ratio <= 1.1 ? 'fair' : 'high' };
  }
  function yen(v) { const n = Number(String(v == null ? '' : v).replace(/[^0-9.]/g, '')); return n ? '¥' + Math.round(n).toLocaleString('en-US') : '—'; }
  // Best deals first; cards with no price at the end.
  function caseOrder(items) {
    return items.slice().sort((a, b) => (a.deal && a.deal.ratio != null ? a.deal.ratio : 99) - (b.deal && b.deal.ratio != null ? b.deal.ratio : 99));
  }

  // English names for the old Japanese sets (their codes aren't printed on the cards)
  const OLD_SETS = { PMCG1: 'Expansion Pack', PMCG2: 'Jungle', PMCG3: 'Mystery of the Fossils', PMCG4: 'Rocket Gang', PMCG5: "Leaders' Stadium", PMCG6: 'Challenge from the Darkness',
    neo1: 'Neo 1', neo2: 'Neo 2', neo3: 'Neo 3', neo4: 'Neo 4', VS1: 'VS', web1: 'Web', E1: 'e-Card 1', E2: 'e-Card 2', E3: 'e-Card 3', E4: 'e-Card 4', E5: 'e-Card 5' };
  // "PMCG6-035" -> "Gym Challenge 035", "SV2a-173" -> "SV2a 173"
  function cardLabel(id) {
    const i = String(id).lastIndexOf('-'), set = String(id).slice(0, i), num = String(id).slice(i + 1);
    return (OLD_SETS[set] || set) + ' ' + num;
  }
  // Keep the tiles whose set, number or name has what was typed
  function filterCards(cards, q) {
    const w = String(q || '').trim().toLowerCase();
    if (!w) return cards;
    return cards.filter(c => (c.id + ' ' + cardLabel(c.id) + ' ' + (c.name || '')).toLowerCase().includes(w));
  }

  // Claude's auto-scan reply -> {cards, unreadable}. Reads the last ```json block. null when it can't.
  function parseScan(text) {
    const blocks = String(text || '').match(/```(?:json)?\s*([\s\S]*?)```/g);
    const raw = blocks ? blocks[blocks.length - 1].replace(/^```(?:json)?\s*/, '').replace(/```$/, '') : String(text || '');
    let o; try { o = JSON.parse(raw.trim()); } catch (e) { return null; }
    if (!o || !Array.isArray(o.cards)) return null;
    const num = v => { const n = Number(String(v == null ? '' : v).replace(/[^0-9.]/g, '')); return n > 0 ? n : null; };
    const str = v => typeof v === 'string' ? v.trim().slice(0, 200) : typeof v === 'number' ? String(v) : '';
    const cards = o.cards.filter(c => c && typeof c === 'object' && !Array.isArray(c)).slice(0, 60).map(c => ({
      name: str(c.name), set: str(c.set), number: str(c.number), variant: str(c.variant), tag_yen: num(c.tag_yen),
      condition: str(c.condition), where: str(c.where), count: Math.min(50, Math.max(1, Math.round(num(c.count) || 1))),
      // Only a real true counts. Missing, "yes", 1 and anything else mean not sure.
      sure: c.sure === true, tag_sure: c.tag_sure === true, box: cleanBox(c.box),
      guide_usd: num(c.guide_usd != null ? c.guide_usd : c.usd), source: str(c.source), url: str(c.url), note: str(c.note),
      comps: Array.isArray(c.comps) ? c.comps.slice(0, 20).filter(x => x && typeof x === 'object').map(x => ({
        usd: typeof x.usd === 'number' ? x.usd : Number(x.usd), currency: str(x.currency).toUpperCase(), date: str(x.date), url: str(x.url), grade: str(x.grade), title: str(x.title),
        ok: false, // only the owner, in the app, can mark a sale as checked
      })) : [],
      // Nothing the model writes can stand for the owner's own checks: those live in "owner", set only by the app.
      owner: {},
    }));
    return { cards, unreadable: Math.max(0, Math.round(Number(o.unreadable) || 0)) };
  }
  // Deal check for each auto-scan card, best deals first, no price last
  function rankScan(cards, rate) {
    return caseOrder((cards || []).map(card => ({ card, deal: dealCheck(card.tag_yen, rate, card.guide_usd || card.usd ? [{ usd: card.guide_usd || card.usd, label: 'Japanese card' }] : []) })));
  }

  // [left, top, width, height] as parts of the photo (0 to 1). null when missing or nonsense.
  function cleanBox(b) {
    if (!Array.isArray(b) || b.length !== 4) return null;
    let [x, y, w, h] = b.map(Number);
    if (![x, y, w, h].every(isFinite)) return null;
    if (Math.max(x, y, w, h) > 1.5) return null; // pixels, not parts
    x = Math.min(Math.max(x, 0), 1); y = Math.min(Math.max(y, 0), 1);
    w = Math.min(w, 1 - x); h = Math.min(h, 1 - y);
    return w > 0.005 && h > 0.005 ? [x, y, w, h] : null;
  }

  // ---------- Is it a real buy? Fails closed: anything unproven is "Check it", never a guess. ----------
  const FLIP_DEFAULT = { feePct: 15, shipUsd: 1, marginPct: 25 };
  const DAY = 864e5, COMP_DAYS = 90, RATE_DAYS = 3, HIGH_USD = 300;
  // "PSA 10", "BGS 9.5" or "raw"
  // "PSA 10", "BGS 9.5", "raw", or "bad" for a grade that can't exist (PSA 99, CGC 11, PSA 9.5, BGS 9.3...)
  function gradeOf(s) {
    const t = String(s || '');
    const m = t.match(/\b(PSA|BGS|CGC|SGC|ARS|TAG)\s*-?\s*(\d+(?:\.\d+)?)/i);
    if (!m) return /\b(PSA|BGS|CGC|SGC|ARS|TAG)\b/i.test(t) ? 'bad' : 'raw';
    const co = m[1].toUpperCase(), g = Number(m[2]);
    const half = Math.round(g * 2) === g * 2;
    const ok = g >= 1 && g <= 10 && half && !(co === 'PSA' && g > 8.5 && g % 1) && !(co === 'ARS' && g % 1);
    return ok ? co + ' ' + g : 'bad';
  }
  // The card's condition in a standard form, or null when it isn't a real condition ("unknown", "?", blank...).
  // Slabs: "PSA 10". Raw: "raw A" (near mint: 状態S/A, S, A, NM, Mint), "raw B" (状態B, LP, EX), "raw C" (状態C/D, MP, HP, played, damaged).
  function condClass(s) {
    const t = String(s || '').trim();
    const g = gradeOf(t); if (g === 'bad') return null; if (g !== 'raw') return g;
    if (/状態\s*[SＳ]|状態\s*[AＡ]|^\s*(S|A\+?|NM|NM\/M|M|Mint|Near Mint)\s*$/i.test(t)) return 'raw A';
    if (/状態\s*[BＢ]|^\s*(B|LP|EX|Excellent|Light(ly)? Played)\s*$/i.test(t)) return 'raw B';
    if (/状態\s*[CＣDＤ]|^\s*(C|D|MP|HP|Played|Moderately Played|Heavily Played|Damaged|DMG)\s*$/i.test(t)) return 'raw C';
    return null;
  }
  function dayOf(s) {
    const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return NaN;
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3]), d = new Date(t);
    return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? t : NaN;
  }
  // Today's calendar date on the phone, as a day number comparable with dayOf. No dates after it are allowed.
  function todayOf(today) {
    const d = new Date(Number(today) || Date.now());
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  }
  // An eBay item page: https://www.ebay.com/itm/<optional-title>/<12-digit item number>
  function ebayItem(url) {
    const m = String(url || '').match(/^https:\/\/(?:www\.)?ebay\.com\/itm\/(?:[^/?#\s]+\/)?(\d{12})(?:[/?#]|$)/i);
    return m ? m[1] : null;
  }
  // Sales that could stand as proof. A sale counts only when it passes these checks AND the owner opened it
  // and confirmed it (sold, same card, same condition, this price and date): the app can't open eBay itself,
  // so what the model reports is never proof on its own. Value: lower middle after dropping outliers.
  function compsCheck(card, today) {
    const day = todayOf(today), seen = {}, kept = [], dropped = [];
    const want = gradeOf(card.condition); // a missing condition blocks green elsewhere; here it just means raw sales
    const num = String(card.number || '').replace(/^0+/, '');
    let unchecked = 0; const pending = [];
    (card.comps || []).forEach(x => {
      const id = ebayItem(x.url), t = dayOf(x.date), title = String(x.title || '');
      const why = !(x.usd > 0 && isFinite(x.usd)) ? 'no price' : x.currency !== 'USD' ? 'not in US dollars' : !id ? 'no eBay item link'
        : !isFinite(t) ? 'no sale date' : t > day ? 'date after today' : day - t > COMP_DAYS * DAY ? 'older than ' + COMP_DAYS + ' days'
        : gradeOf(x.grade || 'raw') === 'bad' ? 'impossible grade' : gradeOf(x.grade || 'raw') !== want ? 'different grade' : seen[id] ? 'listed twice'
        : /english|\beng\b|\ben\b/i.test(title) ? 'title says English'
        : /not sold|unsold/i.test(title) ? 'title says not sold'
        : num && title && !new RegExp('(^|\\D)0*' + num.replace(/[^0-9a-z]/gi, '') + '(\\D|$)', 'i').test(title) ? 'title lacks this card number' : '';
      if (why) { dropped.push(why); return; }
      seen[id] = 1;
      if (x.ok === true) kept.push(x); else { unchecked++; pending.push(x.usd); }
    });
    const sorted = kept.map(x => x.usd).sort((a, b) => a - b);
    const mid = v => v.length ? v[Math.floor((v.length - 1) / 2)] : null;
    const m = mid(sorted), used = m == null ? [] : sorted.filter(v => v >= m / 2 && v <= m * 2);
    return { pending: pending.concat(kept.map(x => x.usd)).sort((a, b) => a - b), value: mid(used), n: used.length, unchecked, outliers: sorted.length - used.length, dropped };
  }
  // rateInfo: {rate, date (YYYY-MM-DD)}. Valid = a positive number; fresh = dated within 3 days, not in the future.
  function rateCheck(rateInfo, today) {
    const r = Number(rateInfo && rateInfo.rate), t = dayOf(rateInfo && rateInfo.date), day = todayOf(today);
    const valid = isFinite(r) && r > 1 && r < 10000;
    return { rate: valid ? r : null, valid, date: isFinite(t) ? rateInfo.date : '', fresh: valid && isFinite(t) && t <= day && day - t <= RATE_DAYS * DAY };
  }
  function money2(o, value, tagUsd, r) {
    const net = value * (1 - o.feePct / 100) - o.shipUsd;
    return { net, maxYen: net > 0 && r ? Math.floor(net / (1 + o.marginPct / 100) * r / 10) * 10 : 0, profit: tagUsd != null ? net - tagUsd : null };
  }
  function flipCheck(card, rateInfo, opts, today) {
    const o = Object.assign({}, FLIP_DEFAULT, opts || {}), own = card.owner || {}, why = [];
    const rc = rateCheck(rateInfo, today), y = Number(card.tag_yen) || 0;
    const tagUsd = y > 0 && rc.valid ? y / rc.rate : null;
    // What the card is: exact print (set, number, version) from the model AND it says sure, or the owner checked it
    // The exact print must be written down either way; the owner's tick confirms it, it can't stand in for it
    const printOk = !!card.set && !!card.number && !!card.variant;
    const idOk = printOk && (own.card === true || card.sure === true);
    if (!printOk) why.push('Exact print (set, number, version) not given');
    else if (!idOk) why.push('Not sure which card');
    const tagOk = own.tag === true || (card.tag_sure === true && !!card.box);
    if (!tagOk) why.push('Tag pairing not confirmed');
    // A real condition is needed; the owner's tick confirms it but can't replace it
    const condOk = !!condClass(card.condition);
    if (!condOk) why.push('Condition unknown');
    if (!rc.valid) why.push('No valid yen rate');
    else if (!rc.fresh) why.push('Yen rate not checked in the last ' + RATE_DAYS + ' days');
    if (!y) why.push('Tag price not read');
    const cc = compsCheck(card, today);
    const proven = cc.n >= 3;
    if (!proven) why.push(cc.unchecked && cc.n + cc.unchecked >= 3 ? 'Open and confirm ' + (3 - cc.n) + ' more of its ' + (cc.n + cc.unchecked) + ' eBay sales'
      : cc.n + cc.unchecked ? 'Only ' + (cc.n + cc.unchecked) + ' usable eBay sale' + (cc.n + cc.unchecked === 1 ? '' : 's') + ' in ' + COMP_DAYS + ' days' : 'No usable eBay sales in ' + COMP_DAYS + ' days');
    // Without proof we can still show a number, but only as a hint
    const mine = Number(own.myPrice) > 0 ? Number(own.myPrice) : null;
    // Unconfirmed sales still give a hint: their lower middle
    const unconf = cc.pending.length ? cc.pending[Math.floor((cc.pending.length - 1) / 2)] : null;
    const basis = proven ? 'sold' : mine ? 'yours' : unconf ? 'unconfirmed' : card.guide_usd ? 'guide' : null;
    const value = proven ? cc.value : mine || unconf || card.guide_usd || null;
    const base = { tagUsd, value, basis, comps: cc, rate: rc, net: null, profit: null, maxYen: null };
    if (!value || !rc.valid) return Object.assign(base, { level: 'none', why });
    const m = money2(o, value, tagUsd, rc.rate);
    Object.assign(base, m);
    // Would a few more points of fees or a pricier shipment wipe out the profit?
    const worse = money2(Object.assign({}, o, { feePct: o.feePct + 5, shipUsd: o.shipUsd + 2 }), value, tagUsd, rc.rate);
    base.worseProfit = worse.profit;
    const high = m.net > HIGH_USD || (tagUsd || 0) > HIGH_USD;
    const allOwner = idOk && tagOk && condOk && own.card === true && own.tag === true && own.cond === true;
    if (high && !allOwner) why.push('Over $' + HIGH_USD + ': check card, tag and condition yourself');
    const proofOk = idOk && tagOk && condOk && rc.fresh && y > 0 && proven && (!high || allOwner);
    if (proofOk && m.profit != null && m.profit < 0) return Object.assign(base, { level: 'red', why });
    if (proofOk && y <= m.maxYen && worse.profit >= 0) return Object.assign(base, { level: 'green', why: [] });
    if (proofOk && y > m.maxYen) why.push('Over your max price');
    else if (proofOk && worse.profit < 0) why.push('Profit gone if fees or shipping run higher');
    return Object.assign(base, { level: 'yellow', hint: m.profit == null ? '' : m.profit < 0 ? 'looks high' : y <= m.maxYen ? 'looks cheap' : '', why });
  }
  // Shortlist order: good buys first, then by profit
  const LEVEL_ORDER = { green: 0, yellow: 1, red: 2, none: 3 };
  function rankFlip(cards, rateInfo, opts, today) {
    return (cards || []).map((card, i) => ({ card, i, flip: flipCheck(card, rateInfo, opts, today) }))
      .sort((a, b) => LEVEL_ORDER[a.flip.level] - LEVEL_ORDER[b.flip.level] || (a.flip.hint === 'looks cheap' ? 0 : 1) - (b.flip.hint === 'looks cheap' ? 0 : 1) || (b.flip.profit == null ? -1e9 : b.flip.profit) - (a.flip.profit == null ? -1e9 : a.flip.profit));
  }

  // Which few cards are worth checking by hand first. These are hints from unverified numbers, never verdicts:
  // a card makes the list when its tag looks under the max price on some price we have, best estimated margin first.
  function triage(cards, rateInfo, opts, today, n) {
    return rankFlip(cards, rateInfo, opts, today)
      .filter(r => r.flip.level === 'yellow' && r.flip.hint === 'looks cheap' && r.flip.tagUsd > 0 && r.flip.profit > 0)
      .sort((a, b) => b.flip.profit / b.flip.tagUsd - a.flip.profit / a.flip.tagUsd)
      .slice(0, n || 5);
  }
  // Highest possible cost of one scan with these limits (no retries, no fallback, one request).
  // Each tool use is one more pass over everything so far, so input grows with every result read.
  function worstCaseUsd(price, lim) {
    const passes = lim.searches + lim.fetches + 1;
    const results = lim.searches * lim.searchTok + lim.fetches * lim.fetchTok;
    const inTok = passes * lim.baseTok + results * (passes - 1);
    return inTok / 1e6 * price.inUsd + lim.maxTokens / 1e6 * price.outUsd + lim.searches * 0.01;
  }
  // Yen rate from a free rate site's reply (frankfurter.dev or open.er-api.com). null if not there.
  // A provider's reply -> {rate, date, source}, or null when the rate or its date can't be trusted:
  // no date, a malformed date, or a date after today (today = the later of the phone's date and the UTC date,
  // since providers date in UTC). Null makes the app try the next provider; it never stamps today on an undated rate.
  function readRate(j, source, today) {
    const v = j && j.rates && Number(j.rates.JPY);
    if (!(v > 1 && v < 1000)) return null;
    let date = '';
    if (typeof j.date === 'string') date = j.date;
    else if (j.time_last_update_utc) { const t = new Date(j.time_last_update_utc); if (!isNaN(t)) date = t.toISOString().slice(0, 10); }
    const t = dayOf(date), now = new Date(Number(today) || Date.now());
    const latest = Math.max(todayOf(today), Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    if (!isFinite(t) || t > latest) return null;
    return { rate: Math.round(v * 100) / 100, date, source: source || '' };
  }

  const api = { findSetId, cleanNumber, findLocalId, seriesPrefix, rankMatches, usdMarket, eurTrend, money, soldLink, pcLink, jpQuery, enQuery, englishName, dealCheck, yen, caseOrder, cardLabel, filterCards, parseScan, rankScan, cleanBox, flipCheck, rankFlip, readRate, FLIP_DEFAULT, gradeOf, dayOf, ebayItem, compsCheck, rateCheck, worstCaseUsd, condClass, todayOf, triage };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.JPLogic = api;
})(this);
