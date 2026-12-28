// Auto scan: send a case photo to Claude, which finds every card and ¥ tag and looks up the
// Japanese card's US price on PriceCharting / eBay sold / Collectr. Uses Brian's own Claude
// API key, saved only on this phone. Uses globals from app.js and scan.js.
const KEY_KEY = 'jp-claude-key', MODEL_KEY = 'jp-claude-model', AUTO_KEY = 'jp-auto';
const SDK_URL = 'https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.6.0/+esm';
const MODELS = {
  'claude-sonnet-5-5': { label: 'Cheaper (Sonnet)', inUsd: 2, outUsd: 10 },
  'claude-opus-5-5': { label: 'Best reading (Opus)', inUsd: 4, outUsd: 20 },
};
// Hard limits for one scan: one request, no retries, no fallback model, few lookups.
// Search result size is the one number the app can't force; 6,000 tokens each is a generous guess.
const LIMITS = { searches: 3, fetches: 1, searchTok: 6000, fetchTok: 3000, baseTok: 4000, maxTokens: 8000 };
const CAP_USD = 0.5; // Brian's most for one scan
// Paid in-app scans stay switched off until there is a cap Claude itself enforces, or Brian approves a test budget.
// The free route is "Paste Claude's reply": the same prompt in the Claude app on his plan, pasted back here.
const AUTO_SCAN_ENABLED = false;
const BUDGET_KEY = 'jp-budget';
function worstCase(model) { return L.worstCaseUsd(MODELS[model], LIMITS); }
function budget() { const b = Number(load(BUDGET_KEY, 0)); return b > 0 ? Math.min(b, CAP_USD) : 0; }
const PRICE_SITES = ['pricecharting.com', 'ebay.com', 'getcollectr.com'];
const SEARCH_USD = 0.01; // web search is $10 per 1,000 searches
const PIN_KEY = 'jp-pin', FLIP_KEY = 'jp-flip', LIST_KEY = 'jp-list';
let flipOpts = Object.assign({}, L.FLIP_DEFAULT, load(FLIP_KEY, {}));
let shopList = load(LIST_KEY, []);
let autoRuns = load(AUTO_KEY, []);
// Scans saved by older versions: keep them, but nothing in them counts as proof or as the owner's own check
function normCard(c) {
  if (!c.owner || typeof c.owner !== 'object') c.owner = {};
  if (!Array.isArray(c.comps)) c.comps = [];
  if (c.guide_usd == null && c.usd) c.guide_usd = c.usd;
  c.sure = c.sure === true && !!c.variant; c.tag_sure = c.tag_sure === true;
  if (!c.owner.at) c.comps.forEach(x => { x.ok = false; }); // never trust a check the owner didn't make in this app
  return c;
}
autoRuns.forEach(r => (r.cards || []).forEach(normCard));
let pinOk = false; // unlocked until the app is closed
const auto = { busy: false, run: null, err: '', step: '', open: -1 };

const AUTO_SYSTEM = 'You help a US card reseller spot deals in Japanese Pokémon card shop display cases. ' +
  'You read photos carefully and only report what you can actually see. Prices and sales you report come from pages you looked at, never from memory. ' +
  'When you are not certain, say so with the fields provided instead of guessing.';
const AUTO_PROMPT = () => 'This is a photo of a Japanese card shop display case.\n' +
  '1. Find every card whose ¥ price tag you can read. For each one give:\n' +
  '- name (English), set (Japanese set name or code), number (card number as printed), variant (the exact version: 1st Edition or not, holo or not, promo stamp; "standard" if the card has only one version);\n' +
  '- tag_yen (number), condition (the shop mark like 状態A, or the slab grade like "PSA 10"; "" if none shown), where (like "row 2, 3rd from left"), count (identical cards at the same price);\n' +
  '- box: where the card is in the photo as [left, top, width, height], each a part of the whole photo from 0 to 1;\n' +
  '- sure: true only if you are certain of name, set, number AND variant; otherwise false;\n' +
  '- tag_sure: true only if it is clear this tag belongs to this card; false when glare, overlapping tags or the layout make it unclear. Never guess a pairing.\n' +
  '2. Prices. You have only ' + LIMITS.searches + ' web searches and ' + LIMITS.fetches + ' page fetches in total, so spend them on the cards that look most underpriced and leave the rest empty.\n' +
  '- comps: up to 4 individual eBay SOLD sales of this exact Japanese card, same variant, same grade (ungraded sales for a raw card), each ' +
  '{"usd": number, "currency": "USD", "date": "YYYY-MM-DD" (the sale date), "url": "https://www.ebay.com/itm/<item number>", "grade": "ungraded" or the grade, "title": the listing title}. ' +
  'Only sales you actually saw with their price and date. No asking prices, no English cards, no price guides.\n' +
  '- guide_usd: the PriceCharting price for the Japanese card (ungraded, or the matching grade), with source and url of that page; null if not looked up.\n' +
  'Keep notes to a few plain words. End your reply with one ```json code block, exactly this shape:\n' +
  '{"cards":[{"name":"","set":"","number":"","variant":"","tag_yen":0,"condition":"","where":"","count":1,"box":[0,0,0,0],"sure":false,"tag_sure":false,' +
  '"comps":[{"usd":0,"currency":"USD","date":"","url":"","grade":"ungraded","title":""}],"guide_usd":null,"source":"","url":"","note":""}],"unreadable":0}\n' +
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
function autoModel() { const m = load(MODEL_KEY, 'claude-sonnet-5-5'); return MODELS[m] ? m : 'claude-sonnet-5-5'; }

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
  if (!AUTO_SCAN_ENABLED) { auto.err = 'Paid auto scan is switched off in this version. Use "Paste Claude\'s reply" instead: no extra cost on your Claude plan.'; return render(); }
  if (locked()) return render();
  const key = autoKey(), model = autoModel(), worst = worstCase(model);
  if (!key) { auto.err = 'Add your Claude key first (below).'; return render(); }
  if (!navigator.onLine) { auto.err = 'No signal. Use the check-by-hand list below, and scan when you have signal.'; return render(); }
  if (worst > CAP_USD) { auto.err = MODELS[model].label + ' can cost more than ' + L.money(CAP_USD) + ' a scan, so it is not allowed. Pick Cheaper below.'; return render(); }
  if (!(budget() >= worst)) { auto.err = 'Auto scan is off. One scan can cost up to about ' + L.money(worst) + '. Set a limit of at least that (up to ' + L.money(CAP_USD) + ') below to turn it on.'; return render(); }
  auto.busy = true; auto.err = ''; auto.step = 'Reading the case and checking prices… (up to a few minutes)'; render();
  try {
    const { default: Anthropic } = await import(SDK_URL);
    const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true, maxRetries: 0, timeout: 6 * 60 * 1000 });
    const data = photoData(1568);
    // One request only: no retries, no fallback model, no second turn. Worst case is shown before it runs.
    const msg = await client.messages.stream({
      model, max_tokens: LIMITS.maxTokens,
      output_config: { effort: 'medium' },
      system: AUTO_SYSTEM,
      tools: [
        { type: 'web_search_20260209', name: 'web_search', max_uses: LIMITS.searches, allowed_domains: PRICE_SITES },
        { type: 'web_fetch_20260209', name: 'web_fetch', max_uses: LIMITS.fetches, max_content_tokens: LIMITS.fetchTok, allowed_domains: PRICE_SITES },
      ],
      messages: [{ role: 'user', content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: data.split(',')[1] } },
        { type: 'text', text: AUTO_PROMPT() },
      ] }],
    }).finalMessage();
    const u = msg.usage || {}, p = MODELS[model];
    const inTok = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
    const cost = inTok / 1e6 * p.inUsd + (u.output_tokens || 0) / 1e6 * p.outUsd + ((u.server_tool_use && u.server_tool_use.web_search_requests) || 0) * SEARCH_USD;
    if (msg.stop_reason === 'refusal') throw new Error('Claude declined to read this photo. Try another one.');
    const text = (msg.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n');
    const parsed = L.parseScan(text);
    if (!parsed) throw new Error(msg.stop_reason === 'pause_turn' || msg.stop_reason === 'max_tokens'
      ? 'The scan hit its limit before finishing (cost about ' + L.money(cost) + '). Try a photo of one shelf.' : 'Claude answered, but not in the expected shape (cost about ' + L.money(cost) + ').');
    parsed.cards.forEach(c => { c.crop = c.box ? cropData(c.box, 150) : ''; });
    // New scans go on top; older scans and the shopping list are kept
    auto.run = { at: new Date().toISOString(), photoId: scan.photoId, thumb: photoData(480), cards: parsed.cards, unreadable: parsed.unreadable, cost, model, partial: msg.stop_reason !== 'end_turn' };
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
    auto.busy = false; auto.step = ''; render();
  }
}

const CHECKLIST = '<ol class="hint check"><li>Set code and number on the card match (bottom corner).</li><li>Version: 1st Edition mark, holo pattern, promo stamp.</li>' +
  '<li>The tag is this card\'s, not the one beside it.</li><li>Condition: corners, edges, surface, whitening. Slabs: the grade on the label.</li>' +
  '<li>No signal? Photo the card and its tag, and check eBay sold later.</li></ol>';

const FLIP_BADGE = { green: ['ok', 'Good buy'], yellow: ['maybe', 'Check it'], red: ['no', 'Skip'], none: ['maybe', 'No sold price'] };
const SITE_RE = /^https:\/\/([a-z0-9-]+\.)*(pricecharting\.com|ebay\.com|getcollectr\.com)\//i;
function rateInfo() { return { rate: yenRate, date: rateDate }; }
function valueText(c, f) {
  if (f.basis === 'sold') return 'Sold ' + L.money(f.value) + ' (lower middle of ' + f.comps.n + ' eBay sales you confirmed, last 90 days)';
  if (f.basis === 'unconfirmed') return 'Unverified hint ' + L.money(f.value) + ' (eBay sales Claude reported; not checked by anyone)';
  if (f.basis === 'yours') return 'Your estimate ' + L.money(f.value) + ' (not proof)';
  if (f.basis === 'guide') {
    const url = SITE_RE.test(c.url || '') ? c.url : '';
    return 'Guide ' + L.money(f.value) + ' from ' + (url ? '<a target="_blank" rel="noopener" href="' + esc(url) + '">' + esc(c.source || 'source') + '</a>' : esc(c.source || 'unknown source')) + ' (a hint, not sales)';
  }
  return 'No price';
}
function autoHtml(run) {
  const rows = L.rankFlip(run.cards, rateInfo(), flipOpts);
  const n = { green: 0, yellow: 0 }; rows.forEach(r => { if (n[r.flip.level] != null) n[r.flip.level]++; });
  let h = '<div class="quick"><h3 style="margin-top:0">' + rows.length + ' card' + (rows.length === 1 ? '' : 's') + ' found: ' + n.green + ' good buy' + (n.green === 1 ? '' : 's') + ', ' + n.yellow + ' to check</h3>' +
    '<p class="hint">' + (run.partial ? '<b>This scan stopped at its limit, so some cards may be missing.</b> ' : '') + (run.unreadable ? run.unreadable + ' tag' + (run.unreadable === 1 ? '' : 's') + ' too blurry to read. ' : '') +
    'Good buy only when the exact card, its tag, a real condition, today\'s rate and 3+ eBay sales from the last 90 days that you opened and confirmed all check out, with room to spare on fees. Anything less is Check it. "Looks cheap" cards are listed first: tap one to check its sales.' +
    (run.cost != null ? ' This scan cost about ' + L.money(run.cost) + '.' : run.model === 'pasted' ? ' Read with the Claude app (no extra cost).' : '') + '</p>';
  const top = L.triage(run.cards, rateInfo(), flipOpts, undefined, 5);
  if (top.length) h += '<div class="triage"><b>Check these first (' + top.length + ')</b><p class="hint">Their tags look under your max price on numbers nobody has checked yet: Claude\'s reading and sales it found, or a price guide. Not a buy signal. Tap one, open its sales, tick what\'s real.</p>' +
    top.map((r, k) => '<div class="tri" data-aopen="' + r.i + '">' + (k + 1) + '. ' + esc(r.card.name || '?') + ' · ' + L.yen(r.card.tag_yen) + ' · est. profit ' + L.money(r.flip.profit) + '</div>').join('') + '</div>';
  h += rows.map(r => {
    const b = FLIP_BADGE[r.flip.level], c = r.card, f = r.flip, open = auto.open === r.i;
    let row = '<div class="arow' + (open ? ' open' : '') + '" data-aopen="' + r.i + '">' + (c.crop ? '<img class="acrop" src="' + c.crop + '" alt="">' : '') +
      '<div class="info"><div class="nm">' + esc(c.name || '?') + (c.count > 1 ? ' ×' + esc(c.count) : '') + '</div>' +
      '<div class="sub">' + ((c.owner || {}).card ? 'You checked: ' : 'Claude read (unverified): ') + esc([c.set, c.number, c.variant].filter(Boolean).join(' · ') || 'print unknown') + (c.condition ? ' · ' + esc(c.condition) : '') + (c.where ? ' · ' + esc(c.where) : '') + '</div>' +
      '<div class="sub">Tag ' + L.yen(c.tag_yen) + (f.tagUsd ? ' (' + L.money(f.tagUsd) + ')' : '') + ' · ' + valueText(c, f) + '</div>' +
      (f.net != null ? '<div class="sub">After fees ' + L.money(f.net) + ' · pay up to <b>' + L.yen(f.maxYen) + '</b>' + (f.profit != null ? ' · profit ' + (f.profit < 0 ? '−' : '') + L.money(Math.abs(f.profit)) : '') + (f.basis !== 'sold' ? ' (estimate)' : '') + '</div>' : '') +
      (f.why.length ? '<div class="sub warn">' + esc(f.why.join(' · ')) + '</div>' : '') + (c.note ? '<div class="sub">' + esc(c.note) + '</div>' : '') +
      '</div><div class="val"><span class="tag ' + b[0] + '">' + b[1] + '</span>' + (f.hint ? '<div class="sub">' + esc(f.hint) + '</div>' : '') + '</div></div>';
    if (open) {
      const big = run.photoId && run.photoId === scan.photoId && c.box ? cropData(c.box, 900) : c.crop;
      const q = [c.name, c.number, 'japanese'].filter(Boolean).join(' '), own = c.owner || {};
      const sales = (c.comps || []).map((x, k) => L.ebayItem(x.url) ? '<label class="tick"><input type="checkbox" data-sale="' + k + '"' + (x.ok ? ' checked' : '') + '><span><a target="_blank" rel="noopener" href="https://www.ebay.com/itm/' + L.ebayItem(x.url) + '">' +
        esc(x.date) + ' · ' + L.money(Number(x.usd)) + (x.grade && L.gradeOf(x.grade) !== 'raw' ? ' · ' + esc(L.gradeOf(x.grade)) : '') + '</a> ' + esc(x.title || '') + '</span></label>' : '').join('');
      const salesBox = sales ? '<p class="hint"><b>Open each sale.</b> Tick it only if it says Sold, it\'s this exact card and version, in the same or worse condition, at this price and date.</p>' + sales : '';
      const drop = f.comps.dropped.length ? '<p class="hint">Sales not counted: ' + esc(f.comps.dropped.join(', ')) + (f.comps.outliers ? ', ' + f.comps.outliers + ' far from the rest' : '') + '.</p>' : '';
      row += '<div class="afix">' + (big ? '<div class="crop"><img src="' + big + '" alt="Close-up of this card"></div>' : '<p class="hint">No close-up for this card.</p>') + salesBox + drop +
        '<label>Card</label><input id="fxname" value="' + esc(c.name) + '">' +
        '<div class="stack"><div><label>Set</label><input id="fxset" value="' + esc(c.set) + '"></div><div><label>Number</label><input id="fxnum" value="' + esc(c.number) + '"></div></div>' +
        '<div class="stack"><div><label>Version</label><input id="fxvar" value="' + esc(c.variant) + '" placeholder="1st Edition holo"></div><div><label>Condition</label><input id="fxcond" value="' + esc(c.condition) + '" placeholder="状態A or PSA 10"></div></div>' +
        '<div class="stack"><div><label>Tag (¥)</label><input id="fxyen" inputmode="numeric" value="' + esc(c.tag_yen || '') + '"></div><div><label>Your estimate ($)</label><input id="fxmine" inputmode="decimal" value="' + esc(own.myPrice || '') + '"></div></div>' +
        '<label class="tick"><input type="checkbox" id="okcard"' + (own.card ? ' checked' : '') + '> I checked the exact card: the set, number and version above are right</label>' +
        '<label class="tick"><input type="checkbox" id="oktag"' + (own.tag ? ' checked' : '') + '> I checked this tag belongs to this card</label>' +
        '<label class="tick"><input type="checkbox" id="okcond"' + (own.cond ? ' checked' : '') + '> I checked the condition above is right</label>' +
        '<p class="hint">Condition: 状態A/B/C, NM/LP/MP/HP, or a grade like PSA 10. Your estimate is shown but never makes a Good buy. Only eBay sales you confirmed do.</p>' +
        '<button class="big" type="button" id="fxsave" data-i="' + r.i + '">Save</button>' +
        '<div class="stack"><a class="big ghost" target="_blank" rel="noopener" href="' + esc(L.pcLink(q)) + '">PriceCharting</a><a class="big ghost" target="_blank" rel="noopener" href="' + esc(L.soldLink(q)) + '">eBay sold</a></div>' +
        '<button class="big ghost" type="button" id="fxlist" data-i="' + r.i + '">Add to shopping list</button>' + CHECKLIST + '</div>';
    }
    return row;
  }).join('');
  return h + '<p class="hint">Claude finds the sales; the app doesn\'t open them itself. Tap a few before you buy.</p></div>';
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
    '<div class="sub">' + L.yen(x.tag_yen) + ' · ' + (x.usd ? (x.basis === 'sold' ? 'sold ' : 'estimate ') + L.money(x.usd) : 'no price') + (x.where ? ' · ' + esc(x.where) : '') + '</div></div>' +
    '<div class="val"><button class="xdel" data-ldel="' + i + '">✕</button></div></div>').join('');
}

function keyHtml() {
  if (!AUTO_SCAN_ENABLED) return ''; // key, model, limit and PIN only matter for paid scans
  const has = !!autoKey(), m = autoModel();
  if (locked()) return '<details class="quick"><summary>Claude key saved, locked</summary>' + pinForm('Type your PIN to change the key') + '</details>';
  return '<details class="quick"' + (has && pinSet() ? '' : ' open') + '><summary>' + (has ? 'Claude key saved' : 'Set up auto scan (Claude key)') + '</summary>' +
    '<p class="hint">Auto scan uses your own Claude account. Make a key at <a href="https://platform.claude.com/" target="_blank" rel="noopener">platform.claude.com</a> (API keys). ' +
    'The key is saved only on this phone. Each scan shows what it cost, usually well under $1.</p>' +
    '<label for="ckey">Claude key</label><input id="ckey" type="password" autocomplete="off" placeholder="' + (has ? 'Saved. Paste a new one to change it' : 'sk-ant-…') + '">' +
    '<label for="cbudget">Most one scan may cost ($, up to ' + L.money(CAP_USD) + ')</label><input id="cbudget" inputmode="decimal" value="' + (budget() || '') + '" placeholder="Off">' +
    '<p class="hint">Auto scan stays off until this is set. One request per scan, no retries. Highest it can cost: ' + Object.keys(MODELS).map(k => MODELS[k].label + ' ' + (worstCase(k) <= CAP_USD ? 'about ' + L.money(worstCase(k)) : 'over ' + L.money(CAP_USD) + ', so not allowed')).join('; ') +
    ' (an estimate: Claude can\'t be told a dollar limit). For a cap Claude enforces, also set a monthly spend limit on the key at platform.claude.com.</p>' +
    '<label for="cmodel">Reading</label><select id="cmodel">' + Object.keys(MODELS).map(k => '<option value="' + k + '"' + (k === m ? ' selected' : '') + '>' + MODELS[k].label + '</option>').join('') + '</select>' +
    '<label for="cpin">' + (pinSet() ? 'New PIN (leave empty to keep it)' : 'PIN to lock auto scan (4 to 8 numbers)') + '</label><input id="cpin" type="password" inputmode="numeric" autocomplete="off" maxlength="8">' +
    '<button class="big ghost" type="button" id="savekey">Save</button>' + (has ? '<button class="big ghost" type="button" id="delkey">Remove the key from this phone</button>' : '') + '</details>';
}

// Free route: copy the prompt, send it with the photo in the Claude app, paste the reply back here
function pasteHtml() {
  return '<details class="quick"' + (AUTO_SCAN_ENABLED ? '' : ' open') + '><summary>Read the case with the Claude app (free on your plan)</summary>' +
    '<ol class="hint check"><li>Tap <b>Copy prompt</b>.</li><li>In the Claude app, start a chat, attach this same photo, paste the prompt, send.</li><li>When it answers, copy its whole reply and paste it below.</li></ol>' +
    '<button class="big ghost" type="button" id="copyprompt">Copy prompt</button>' +
    '<label for="pastebox">Claude\'s reply</label><textarea id="pastebox" rows="4" placeholder="Paste the whole reply here"></textarea>' +
    '<button class="big" type="button" id="pasteok">Make the shortlist</button></details>';
}
function importReply(text) {
  const parsed = L.parseScan(text);
  if (!parsed) return 'That reply doesn\'t have the card list in it. Copy the whole reply, including the part in ``` marks.';
  if (!parsed.cards.length) return 'The reply lists no cards.';
  parsed.cards.forEach(c => { c.crop = c.box && scan.photo ? cropData(c.box, 150) : ''; });
  auto.run = { at: new Date().toISOString(), photoId: scan.photoId, thumb: scan.photo ? photoData(480) : '', cards: parsed.cards, unreadable: parsed.unreadable, cost: null, model: 'pasted' };
  auto.open = -1; auto.err = '';
  autoRuns = [auto.run].concat(autoRuns).slice(0, 10); saveRuns();
  return '';
}

function autoBlock() {
  if (auto.busy) return '<div class="quick empty"><div class="spin"></div>' + esc(auto.step) + '</div>';
  let h = '';
  if (auto.err) h += '<div class="verdict no">' + esc(auto.err) + '</div>';
  if (!navigator.onLine) h += '<div class="quick"><b>No signal: check by hand</b>' + CHECKLIST + '</div>';
  if (scan.photo && AUTO_SCAN_ENABLED) h += locked() ? pinForm('Type your PIN to use auto scan') : '<button class="big" id="autoscan">Find every card and price it</button>';
  if (scan.photo) h += pasteHtml();
  if (auto.run) h += autoHtml(auto.run);
  return h;
}

function wireAuto() {
  const a = $('#autoscan'); if (a) a.onclick = () => autoScan();
  const cp = $('#copyprompt'); if (cp) cp.onclick = async () => {
    try { await navigator.clipboard.writeText(AUTO_PROMPT()); toast('Prompt copied'); }
    catch (e) { const t = $('#pastebox'); t.value = AUTO_PROMPT(); t.select(); toast('Copy the prompt from the box, then clear it'); }
  };
  const po = $('#pasteok'); if (po) po.onclick = () => { const err = importReply($('#pastebox').value); if (err) return toast(err); render(); const q = document.querySelector('.quick h3'); if (q) q.scrollIntoView(); };
  const sk = $('#savekey'); if (sk) sk.onclick = async () => {
    const v = $('#ckey').value.trim(), pin = $('#cpin').value.trim();
    if (pin && !/^\d{4,8}$/.test(pin)) return toast('The PIN must be 4 to 8 numbers');
    if (v) store(KEY_KEY, v);
    store(MODEL_KEY, $('#cmodel').value);
    const bv = $('#cbudget').value.trim(), bn = Number(bv.replace(/[^0-9.]/g, ''));
    if (bv && !(bn > 0 && bn <= CAP_USD)) return toast('Set a limit up to ' + L.money(CAP_USD) + ', or leave it empty to keep auto scan off');
    store(BUDGET_KEY, bv ? bn : 0);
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
    const c = auto.run.cards[+fs.dataset.i], v = id => $(id).value.trim();
    const y = Number(v('#fxyen').replace(/[^0-9.]/g, '')), mine = Number(v('#fxmine').replace(/[^0-9.]/g, ''));
    const okCard = $('#okcard').checked, okTag = $('#oktag').checked, okCond = $('#okcond').checked;
    const idChanged = ['name', 'set', 'number', 'variant'].some((k, i) => v(['#fxname', '#fxset', '#fxnum', '#fxvar'][i]) !== (c[k] || ''));
    if (idChanged) {
      c.name = v('#fxname'); c.set = v('#fxset'); c.number = v('#fxnum'); c.variant = v('#fxvar');
      // Claude's sales were for the card it thought this was
      c.sure = false; c.comps = []; c.guide_usd = null; c.source = ''; c.url = '';
    } else document.querySelectorAll('[data-sale]').forEach(b => { const x = c.comps[+b.dataset.sale]; if (x) x.ok = b.checked; });
    const newYen = y > 0 ? y : null;
    if (newYen !== c.tag_yen) { c.tag_yen = newYen; c.tag_sure = false; }
    if (v('#fxcond') !== (c.condition || '')) { c.condition = v('#fxcond'); c.comps.forEach(x => { x.ok = false; }); } // sales must be re-checked against the new condition
    c.owner = { card: okCard, tag: okTag, cond: okCond, myPrice: mine > 0 ? mine : null, at: Date.now() };
    saveRuns(); auto.open = -1; toast(idChanged ? 'Saved. Its sales were cleared because the card changed.' : 'Saved'); render();
  };
  const fl = $('#fxlist'); if (fl) fl.onclick = () => {
    const c = auto.run.cards[+fl.dataset.i];
    const f = L.flipCheck(c, rateInfo(), flipOpts);
    shopList.push({ name: c.name, tag_yen: c.tag_yen, usd: f.value, basis: f.basis, level: f.level, count: c.count, where: c.where, crop: c.crop, at: Date.now() });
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
    const look = L.rankFlip(r.cards, rateInfo(), flipOpts).filter(x => x.flip.level === 'green').length;
    return '<div class="row" data-run="' + i + '">' + (r.thumb ? '<img src="' + r.thumb + '" alt="" style="object-fit:cover">' : '') + '<div class="info"><div class="nm">' + r.cards.length + ' cards, ' + look + ' good buy' + (look === 1 ? '' : 's') + '</div>' +
      '<div class="sub">' + esc(new Date(r.at).toLocaleString()) + ' · ' + (r.model === 'pasted' ? 'Claude app' : L.money(r.cost)) + '</div></div></div>';
  }).join('');
}
