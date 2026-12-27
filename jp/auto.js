// Auto scan: send a case photo to Claude, which finds every card and ¥ tag and looks up the
// Japanese card's US price on PriceCharting / eBay sold / Collectr. Uses Brian's own Claude
// API key, saved only on this phone. Uses globals from app.js and scan.js.
const KEY_KEY = 'jp-claude-key', MODEL_KEY = 'jp-claude-model', AUTO_KEY = 'jp-auto';
const SDK_URL = 'https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.6.0/+esm';
const MODELS = {
  'claude-opus-5-5': { label: 'Best reading (Opus)', inUsd: 4, outUsd: 20 },
  'claude-sonnet-5-5': { label: 'Cheaper (Sonnet)', inUsd: 2, outUsd: 10 },
};
const PRICE_SITES = ['pricecharting.com', 'ebay.com', 'getcollectr.com'];
const SEARCH_USD = 0.01; // web search is $10 per 1,000 searches
const PIN_KEY = 'jp-pin', FLIP_KEY = 'jp-flip', LIST_KEY = 'jp-list';
let flipOpts = Object.assign({}, L.FLIP_DEFAULT, load(FLIP_KEY, {}));
let shopList = load(LIST_KEY, []);
let autoRuns = load(AUTO_KEY, []);
let pinOk = false; // unlocked until the app is closed
const auto = { busy: false, run: null, err: '', step: '', open: -1 };

const AUTO_SYSTEM = 'You help a US card reseller spot deals in Japanese Pokémon card shop display cases. ' +
  'You read photos carefully and only report what you can actually see. Prices you report come from the sites you looked at, never from memory.';
const AUTO_PROMPT = rate => 'This is a photo of a Japanese card shop display case.\n' +
  '1. Find every card whose ¥ price tag you can read. For each one give: the card name in English, the Japanese set and card number if you can tell, ' +
  'the ¥ price on its tag (a number), the shop condition mark if shown (状態A, 状態B and so on; graded slabs: the grade), and where it is (like "row 2, 3rd from left"). ' +
  'Put identical cards with the same tag price on one line with a count.\n' +
  'Also give "box": where the card is in the photo as [left, top, width, height], each a part of the whole photo from 0 to 1 (so [0.5,0,0.25,0.3] starts halfway across at the top). ' +
  'Give "tag_sure": true only when it is clear this tag belongs to this card; false when glare, overlapping tags, or the layout make it unclear. Never guess a pairing.\n'+
  '2. Look up what the Japanese version sells for in the US: PriceCharting first (the ungraded price, or the matching grade for a slab), then eBay sold listings or Collectr when PriceCharting has nothing or looks off. ' +
  'Never use the English version\'s price: old Japanese cards often sell for a fraction of it. If you can\'t find a Japanese price, use null.\n' +
  'For the price say where it came from: "comp_kind" is "sold" for recent sales (PriceCharting prices and eBay sold count as sold), "listing" for asking prices, "guide" for anything else; ' +
  '"comp_count" is how many sales the price is based on if the page shows it (else null); "comp_date" is the date of the latest sale or of the price as YYYY-MM-DD (else ""). Do not make these up.\n' +
  '3. Mark sure=false when you are not certain which card it is.\n' +
  'The rate is ' + rate + ' yen to $1. Keep notes to a few plain words.\n' +
  'End your reply with one ```json code block, exactly this shape:\n' +
  '{"cards":[{"name":"","set":"","number":"","tag_yen":0,"condition":"","where":"","count":1,"box":[0,0,0,0],"tag_sure":true,"usd":null,"source":"","url":"","comp_kind":"sold","comp_count":null,"comp_date":"","sure":true,"note":""}],"unreadable":0}\n' +
  '"unreadable" is how many tags you could see but not read.';

// The PIN is saved only on this phone, as a hash
async function pinHash(pin) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('jp-card-pin:' + pin));
  return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('');
}
function pinSet() { return !!load(PIN_KEY, ''); }
function locked() { return pinSet() && !pinOk; }
function pinForm(why) {
  return '<div class="quick"><label>' + why + '</label><input class="pinin" type="password" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="PIN">' +
    '<button class="big unlock" type="button">Unlock</button></div>';
}
function autoKey() { return load(KEY_KEY, ''); }
function autoModel() { const m = load(MODEL_KEY, 'claude-opus-5-5'); return MODELS[m] ? m : 'claude-opus-5-5'; }

// A smaller JPEG of the photo for Claude (it doesn't use more than about 1,600 pixels a side)
function photoData(maxSide) {
  const im = scan.photo, s = Math.min(1, maxSide / Math.max(im.naturalWidth, im.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}

// One card's part of the photo (box = parts of the photo, 0 to 1), as a small JPEG
function cropData(box, maxSide, src) {
  const im = src || scan.photo; if (!im || !box) return '';
  const W = im.naturalWidth || im.width, H = im.naturalHeight || im.height;
  const pad = 0.04, x = Math.max(0, box[0] - pad) * W, y = Math.max(0, box[1] - pad) * H;
  const w = Math.min(1, box[0] + box[2] + pad) * W - x, h = Math.min(1, box[1] + box[3] + pad) * H - y;
  if (!(w > 2 && h > 2)) return '';
  const s = Math.min(1, maxSide / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.round(w * s); c.height = Math.round(h * s);
  c.getContext('2d').drawImage(im, x, y, w, h, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.75);
}
function saveRuns() {
  store(AUTO_KEY, autoRuns);
  if (localStorage.getItem(AUTO_KEY) == null || JSON.stringify(load(AUTO_KEY, [])).length < 10) { autoRuns = autoRuns.slice(0, 3); store(AUTO_KEY, autoRuns); } // phone storage full
}

async function autoScan() {
  if (locked()) return render();
  const key = autoKey(), model = autoModel();
  if (!key) { auto.err = 'Add your Claude key first (below).'; return render(); }
  auto.busy = true; auto.err = ''; auto.run = null; auto.step = 'Reading the case…'; render();
  const timer = setTimeout(() => { if (auto.busy) { auto.step = 'Checking prices on PriceCharting, eBay and Collectr… (this can take a few minutes)'; render(); } }, 25000);
  try {
    const { default: Anthropic } = await import(SDK_URL);
    const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });
    const data = photoData(1568);
    let messages = [{ role: 'user', content: [
      { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: data.split(',')[1] } },
      { type: 'text', text: AUTO_PROMPT(yenRate) },
    ] }];
    const use = { inTok: 0, outTok: 0, searches: 0 };
    let msg;
    for (let i = 0; i < 5; i++) {
      msg = await client.beta.messages.stream({
        model, max_tokens: 32000,
        betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
        output_config: { effort: 'medium' },
        system: AUTO_SYSTEM,
        tools: [
          { type: 'web_search_20260209', name: 'web_search', max_uses: 15, allowed_domains: PRICE_SITES },
          { type: 'web_fetch_20260209', name: 'web_fetch', max_uses: 10, allowed_domains: PRICE_SITES },
        ],
        messages,
      }).finalMessage();
      const u = msg.usage || {};
      use.inTok += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
      use.outTok += u.output_tokens || 0;
      use.searches += (u.server_tool_use && u.server_tool_use.web_search_requests) || 0;
      if (msg.stop_reason !== 'pause_turn') break;
      messages = messages.concat([{ role: 'assistant', content: msg.content }]); // let the server carry on
    }
    if (msg.stop_reason === 'refusal') throw new Error('Claude declined to read this photo. Try another one.');
    const text = msg.content.filter(b => b.type === 'text').map(b => b.text).join('\n');
    const parsed = L.parseScan(text);
    if (!parsed) throw new Error('Claude answered, but not in the expected shape. Try again.');
    const p = MODELS[model];
    const cost = use.inTok / 1e6 * p.inUsd + use.outTok / 1e6 * p.outUsd + use.searches * SEARCH_USD;
    parsed.cards.forEach(c => { c.crop = c.box ? cropData(c.box, 150) : ''; });
    auto.run = { at: new Date().toISOString(), photoId: scan.photoId, thumb: photoData(480), cards: parsed.cards, unreadable: parsed.unreadable, cost, model };
    auto.open = -1;
    autoRuns = [auto.run].concat(autoRuns).slice(0, 10); saveRuns();
  } catch (e) {
    const s = e && e.status;
    auto.err = s === 401 ? 'Claude didn\'t accept the key. Check it below.'
      : s === 400 && /credit/i.test(String(e.message)) ? 'Your Claude account is out of credit.'
      : s === 429 || s === 529 ? 'Claude is busy right now. Try again in a minute.'
      : !navigator.onLine ? 'No signal. Try again when you have signal.'
      : (e && e.message) || 'Something went wrong. Try again.';
  } finally {
    clearTimeout(timer); auto.busy = false; auto.step = ''; render();
  }
}

const FLIP_BADGE = { green: ['ok', 'Good buy'], yellow: ['maybe', 'Check it'], red: ['no', 'Skip'], none: ['maybe', 'No sold price'] };
const SITE_RE = /^https:\/\/([a-z0-9-]+\.)*(pricecharting\.com|ebay\.com|getcollectr\.com)\//i;
function compText(c) {
  if (!c.usd) return 'Sells for —';
  if (c.comp_kind === 'you') return 'Sells for ' + L.money(c.usd) + ' (your number)';
  const url = SITE_RE.test(c.url || '') ? c.url : '';
  const src = url ? '<a target="_blank" rel="noopener" href="' + esc(url) + '">' + esc(c.source || 'source') + '</a>' : esc(c.source || 'source unknown');
  const bits = [c.comp_kind === 'sold' ? 'sold' : c.comp_kind === 'listing' ? 'listings' : c.comp_kind === 'guide' ? 'guide' : '',
    c.comp_count ? c.comp_count + ' sale' + (c.comp_count === 1 ? '' : 's') : '', c.comp_date].filter(Boolean).join(', ');
  return 'Sells for ' + L.money(c.usd) + ' · ' + src + (bits ? ' (' + esc(bits) + ')' : '');
}
function autoHtml(run) {
  const rows = L.rankFlip(run.cards, yenRate, flipOpts);
  const n = { green: 0, yellow: 0 }; rows.forEach(r => { if (n[r.flip.level] != null) n[r.flip.level]++; });
  let h = '<div class="quick"><h3 style="margin-top:0">' + rows.length + ' card' + (rows.length === 1 ? '' : 's') + ' found: ' + n.green + ' good buy' + (n.green === 1 ? '' : 's') + ', ' + n.yellow + ' to check</h3>' +
    '<p class="hint">' + (run.unreadable ? run.unreadable + ' tag' + (run.unreadable === 1 ? '' : 's') + ' too blurry to read. ' : '') +
    'Good buy = tag is at or under your max price, and the card, its tag and its US sold price are all solid. Tap a card to zoom in or fix it. This scan cost about ' + L.money(run.cost) + '.</p>';
  h += rows.map(r => {
    const b = FLIP_BADGE[r.flip.level], c = r.card, f = r.flip, open = auto.open === r.i;
    let row = '<div class="arow' + (open ? ' open' : '') + '" data-aopen="' + r.i + '">' + (c.crop ? '<img class="acrop" src="' + c.crop + '" alt="">' : '') +
      '<div class="info"><div class="nm">' + esc(c.name || '?') + (c.count > 1 ? ' ×' + esc(c.count) : '') + '</div>' +
      '<div class="sub">' + esc([c.set, c.number].filter(Boolean).join(' ')) + (c.condition ? ' · ' + esc(c.condition) : '') + (c.where ? ' · ' + esc(c.where) : '') + '</div>' +
      '<div class="sub">Tag ' + L.yen(c.tag_yen) + (f.tagUsd ? ' (' + L.money(f.tagUsd) + ')' : '') + ' · ' + compText(c) + '</div>' +
      (f.net != null ? '<div class="sub">After fees ' + L.money(f.net) + ' · pay up to <b>' + L.yen(f.maxYen) + '</b>' + (f.profit != null ? ' · profit ' + (f.profit < 0 ? '−' : '') + L.money(Math.abs(f.profit)) : '') + '</div>' : '') +
      (f.why.length && r.flip.level !== 'green' ? '<div class="sub warn">' + esc(f.why.join(' · ')) + '</div>' : '') + (c.note ? '<div class="sub">' + esc(c.note) + '</div>' : '') +
      '</div><div class="val"><span class="tag ' + b[0] + '">' + b[1] + '</span></div></div>';
    if (open) {
      const big = run.photoId && run.photoId === scan.photoId && c.box ? cropData(c.box, 900) : c.crop;
      const q = [c.name, c.number, 'japanese'].filter(Boolean).join(' ');
      row += '<div class="afix">' + (big ? '<div class="crop"><img src="' + big + '" alt="Close-up of this card"></div>' : '<p class="hint">No close-up for this card.</p>') +
        '<label>Card</label><input id="fxname" value="' + esc(c.name) + '">' +
        '<div class="stack"><div><label>Tag (¥)</label><input id="fxyen" inputmode="numeric" value="' + esc(c.tag_yen || '') + '"></div>' +
        '<div><label>Sells for ($)</label><input id="fxusd" inputmode="decimal" value="' + esc(c.usd || '') + '"></div></div>' +
        '<p class="hint">Fix anything that\'s wrong and tap Save. Saving means you checked the card, its tag and the price yourself.</p>' +
        '<button class="big" type="button" id="fxsave" data-i="' + r.i + '">Save</button>' +
        '<div class="stack"><a class="big ghost" target="_blank" rel="noopener" href="' + esc(L.pcLink(q)) + '">PriceCharting</a><a class="big ghost" target="_blank" rel="noopener" href="' + esc(L.soldLink(q)) + '">eBay sold</a></div>' +
        '<button class="big ghost" type="button" id="fxlist" data-i="' + r.i + '">Add to shopping list</button></div>';
    }
    return row;
  }).join('');
  return h + '<p class="hint">Prices are what the Japanese card sells for in the US. Check condition before you buy: shop copies are often nicer than the average sale.</p></div>';
}

function flipHtml() {
  return '<details class="quick"><summary>Profit settings: ' + flipOpts.feePct + '% fees, $' + flipOpts.shipUsd + ' shipping, ' + flipOpts.marginPct + '% profit</summary>' +
    '<div class="stack"><div><label for="ffee">Selling fees (%)</label><input id="ffee" inputmode="decimal" value="' + esc(flipOpts.feePct) + '"></div>' +
    '<div><label for="fship">Shipping ($)</label><input id="fship" inputmode="decimal" value="' + esc(flipOpts.shipUsd) + '"></div></div>' +
    '<label for="fmargin">Profit you want (% of what you pay)</label><input id="fmargin" inputmode="decimal" value="' + esc(flipOpts.marginPct) + '">' +
    '<p class="hint">Max price = what it sells for, minus fees and shipping, leaving this much profit.</p>' +
    '<button class="big ghost" type="button" id="fsave">Save</button></details>';
}

function listHtml() {
  if (!shopList.length) return '';
  const total = shopList.reduce((t, x) => t + (Number(x.tag_yen) || 0) * (x.count || 1), 0);
  return '<h3>Shopping list (' + shopList.length + ') · ' + L.yen(total) + '</h3>' + shopList.map((x, i) =>
    '<div class="arow">' + (x.crop ? '<img class="acrop" src="' + x.crop + '" alt="">' : '') + '<div class="info"><div class="nm">' + esc(x.name) + (x.count > 1 ? ' ×' + esc(x.count) : '') + '</div>' +
    '<div class="sub">' + L.yen(x.tag_yen) + ' · sells ' + (x.usd ? L.money(x.usd) : '—') + (x.where ? ' · ' + esc(x.where) : '') + '</div></div>' +
    '<div class="val"><button class="xdel" data-ldel="' + i + '">✕</button></div></div>').join('');
}

function keyHtml() {
  const has = !!autoKey(), m = autoModel();
  if (locked()) return '<details class="quick"><summary>Claude key saved, locked</summary>' + pinForm('Type your PIN to change the key') + '</details>';
  return '<details class="quick"' + (has && pinSet() ? '' : ' open') + '><summary>' + (has ? 'Claude key saved' : 'Set up auto scan (Claude key)') + '</summary>' +
    '<p class="hint">Auto scan uses your own Claude account. Make a key at <a href="https://platform.claude.com/" target="_blank" rel="noopener">platform.claude.com</a> (API keys). ' +
    'The key is saved only on this phone. Each scan shows what it cost, usually well under $1.</p>' +
    '<label for="ckey">Claude key</label><input id="ckey" type="password" autocomplete="off" placeholder="' + (has ? 'Saved. Paste a new one to change it' : 'sk-ant-…') + '">' +
    '<label for="cmodel">Reading</label><select id="cmodel">' + Object.keys(MODELS).map(k => '<option value="' + k + '"' + (k === m ? ' selected' : '') + '>' + MODELS[k].label + '</option>').join('') + '</select>' +
    '<label for="cpin">' + (pinSet() ? 'New PIN (leave empty to keep it)' : 'PIN to lock auto scan (4 to 8 numbers)') + '</label><input id="cpin" type="password" inputmode="numeric" autocomplete="off" maxlength="8">' +
    '<button class="big ghost" type="button" id="savekey">Save</button>' + (has ? '<button class="big ghost" type="button" id="delkey">Remove the key from this phone</button>' : '') + '</details>';
}

function autoBlock() {
  if (auto.busy) return '<div class="quick empty"><div class="spin"></div>' + esc(auto.step) + '</div>';
  let h = '';
  if (auto.err) h += '<div class="verdict no">' + esc(auto.err) + '</div>';
  if (scan.photo) h += locked() ? pinForm('Type your PIN to use auto scan') : '<button class="big" id="autoscan">Find every card and price it</button>';
  if (auto.run) h += autoHtml(auto.run);
  return h;
}

function wireAuto() {
  const a = $('#autoscan'); if (a) a.onclick = () => autoScan();
  const sk = $('#savekey'); if (sk) sk.onclick = async () => {
    const v = $('#ckey').value.trim(), pin = $('#cpin').value.trim();
    if (pin && !/^\d{4,8}$/.test(pin)) return toast('The PIN must be 4 to 8 numbers');
    if (v) store(KEY_KEY, v);
    store(MODEL_KEY, $('#cmodel').value);
    if (pin) { store(PIN_KEY, await pinHash(pin)); pinOk = true; }
    auto.err = ''; toast(pin ? 'Saved. Auto scan now needs your PIN' : v ? 'Key saved on this phone' : 'Saved'); render();
  };
  document.querySelectorAll('.unlock').forEach(b => b.onclick = async () => {
    const inp = b.parentNode.querySelector('.pinin');
    if (await pinHash(inp.value.trim()) === load(PIN_KEY, '')) { pinOk = true; render(); }
    else { inp.value = ''; toast('Wrong PIN'); }
  });
  document.querySelectorAll('.pinin').forEach(i => i.onkeydown = e => { if (e.key === 'Enter') i.parentNode.querySelector('.unlock').click(); });
  const dk = $('#delkey'); if (dk) dk.onclick = () => { try { localStorage.removeItem(KEY_KEY); } catch (e) { } toast('Key removed'); render(); };
  document.querySelectorAll('[data-run]').forEach(el => el.onclick = () => { auto.run = autoRuns[+el.dataset.run]; auto.open = -1; render(); window.scrollTo(0, 0); });
  document.querySelectorAll('[data-aopen]').forEach(el => el.onclick = ev => {
    if (ev.target.closest('a')) return;
    const i = +el.dataset.aopen; auto.open = auto.open === i ? -1 : i; render();
    const o = document.querySelector('.arow.open'); if (o) o.scrollIntoView({ block: 'start' });
  });
  const fs = $('#fxsave'); if (fs) fs.onclick = () => {
    const c = auto.run.cards[+fs.dataset.i], y = Number($('#fxyen').value.replace(/[^0-9.]/g, '')), u = Number($('#fxusd').value.replace(/[^0-9.]/g, ''));
    c.name = $('#fxname').value.trim() || c.name; c.tag_yen = y > 0 ? y : null;
    if (u > 0 && u !== c.usd) { c.usd = u; c.source = 'You'; c.url = ''; }
    if (u > 0) c.comp_kind = 'you'; else c.usd = null;
    c.sure = true; c.tag_sure = true;
    saveRuns(); auto.open = -1; toast('Saved'); render();
  };
  const fl = $('#fxlist'); if (fl) fl.onclick = () => {
    const c = auto.run.cards[+fl.dataset.i];
    shopList.push({ name: c.name, tag_yen: c.tag_yen, usd: c.usd, count: c.count, where: c.where, crop: c.crop, at: Date.now() });
    store(LIST_KEY, shopList); toast('Added to your shopping list'); render();
  };
  document.querySelectorAll('[data-ldel]').forEach(el => el.onclick = () => { shopList.splice(+el.dataset.ldel, 1); store(LIST_KEY, shopList); render(); });
  const fsv = $('#fsave'); if (fsv) fsv.onclick = () => {
    const num = id => Number(String($(id).value).replace(/[^0-9.]/g, ''));
    const o = { feePct: num('#ffee'), shipUsd: num('#fship'), marginPct: num('#fmargin') };
    if (!(o.feePct >= 0 && o.feePct < 60) || !(o.shipUsd >= 0) || !(o.marginPct >= 0 && o.marginPct < 500)) return toast('Check the numbers');
    flipOpts = o; store(FLIP_KEY, o); toast('Saved'); render();
  };
}

function pastRunsHtml() {
  if (!autoRuns.length) return '';
  return '<h3>Past auto scans</h3>' + autoRuns.map((r, i) => {
    const look = L.rankFlip(r.cards, yenRate, flipOpts).filter(x => x.flip.level === 'green').length;
    return '<div class="row" data-run="' + i + '"><img src="' + r.thumb + '" alt="" style="object-fit:cover"><div class="info"><div class="nm">' + r.cards.length + ' cards, ' + look + ' good buy' + (look === 1 ? '' : 's') + '</div>' +
      '<div class="sub">' + esc(new Date(r.at).toLocaleString()) + ' · ' + L.money(r.cost) + '</div></div></div>';
  }).join('');
}
