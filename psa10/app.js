// PSA 10 Values: paste or upload a card list (Collectr export or plain lines), get each card's PSA 10 value.
// Auto pricing uses Brian's own Claude key, the same one the Japanese Card Converter saved on this phone.
const L = window.P10;
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function load(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
function store(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('This phone is out of space for the list'); } }
function toast(t) { const el = $('#toast'); el.textContent = t; el.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => el.style.display = 'none', 2600); }

const LIST_KEY = 'psa10-list', SORT_KEY = 'psa10-sort';
// Shared with the Japanese Card Converter (same site), so one key and one PIN work in both apps
const KEY_KEY = 'jp-claude-key', MODEL_KEY = 'psa10-model', PIN_KEY = 'jp-pin';
const SDK_URL = 'https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.6.0/+esm';
const MODELS = {
  'claude-sonnet-5-5': { label: 'Cheaper (Sonnet)', inUsd: 2, outUsd: 10, perCard: 0.06 },
  'claude-opus-5-5': { label: 'Most careful (Opus)', inUsd: 4, outUsd: 20, perCard: 0.12 },
};
const SITES = ['pricecharting.com', 'ebay.com', 'psacard.com', 'getcollectr.com'];
const SEARCH_USD = 0.01, BATCH = 5;
const SYSTEM = 'You look up graded Pokémon and other trading card prices for a US card seller. Prices you report come from the pages you looked at, never from memory. Japanese and English cards are priced separately.';

// Friends get a link like …/psa10/?friend=CODE: their prices go through Brian's relay, which holds his key.
const FRIEND_KEY = 'psa10-friend';
const RELAY = 'https://ndjuxkuwgxvgrkxgblni.supabase.co/functions/v1/psa10-price';
const RELAY_PUBLIC_KEY = 'sb_publishable_btWNzQJywjlfNeUF5PLF-g_8JJ-eFDj'; // public key, safe in a web page
(function () { const f = new URLSearchParams(location.search).get('friend'); if (f) { store(FRIEND_KEY, f.trim()); history.replaceState(null, '', location.pathname); } })();
const friendCode = () => claudeKey() ? '' : load(FRIEND_KEY, '');
let list = load(LIST_KEY, null); // {made, cards:[...]}
let sortBy = load(SORT_KEY, 'value');
let minVal = load('psa10-min', 0), topN = load('psa10-top', 0);
const chosen = () => L.pick(list.cards, minVal, topN);
let open = null; // id of the card shown open
let pinOk = false;
const run = { busy: false, stop: false, done: 0, total: 0, cost: 0, err: '', msg: '' };
const uid = () => Math.random().toString(36).slice(2, 10);
const save = () => store(LIST_KEY, list);

async function pinHash(pin) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('jp-card-pin:' + pin));
  return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('');
}
const pinSet = () => !!load(PIN_KEY, '');
const locked = () => pinSet() && !pinOk;
// A friend opens …/psa10/#k=KEY (made by "Share with a friend" on Brian's phone). The part after # never reaches any server.
const GUEST_KEY = 'psa10-guest-key';
(function () { const m = location.hash.match(/[#&]k=([^&]+)/); if (m) { store(GUEST_KEY, decodeURIComponent(m[1])); history.replaceState(null, '', location.pathname + location.search); } })();
const guest = () => !load(KEY_KEY, '') && !!load(GUEST_KEY, '');
const claudeKey = () => load(KEY_KEY, '') || load(GUEST_KEY, '');
const model = () => { const m = load(MODEL_KEY, 'claude-sonnet-5-5'); return MODELS[m] ? m : 'claude-sonnet-5-5'; };

// ---------- screens ----------
function render() {
  const m = $('#main');
  m.innerHTML = list && list.cards.length ? listHtml() : startHtml();
}

function startHtml() {
  return '<div class="quick"><h2 style="margin:4px 0 6px">Your card list</h2>' +
    '<p class="hint">Upload your Collectr export (the CSV file Collectr makes of your portfolio) or paste any list. ' +
    'One card per line also works: <b>name, set, number</b>. Example:<br>Charizard ex, Obsidian Flames, 223/197<br>Pikachu, Japanese Promo, 001/SV-P</p>' +
    '<label class="big ghost" for="file" style="margin-top:10px">Upload a file (CSV or text)</label><input id="file" type="file" accept=".csv,.txt,.tsv,text/*" hidden>' +
    '<label for="paste">Or paste it here</label><textarea id="paste" placeholder="Charizard ex, Obsidian Flames, 223/197"></textarea>' +
    '<button class="big" id="useList">Use this list</button></div>' + keyHtml();
}

const TAG = { ok: 'Good match', check: 'Check this', none: 'No price yet', sealed: 'Sealed' };
function listHtml() {
  const shown = chosen(), hidden = list.cards.length - shown.length;
  const t = L.totals(shown), cards = L.sortCards(shown, sortBy);
  const todo = shown.filter(c => !c.sealed && !c.v).length;
  let h = '<div class="totals"><div class="tot"><b>' + L.money(t.value) + '</b><span>PSA 10 total</span></div>' +
    '<div class="tot"><b>' + t.priced + '/' + t.lines + '</b><span>cards priced</span></div>' +
    '<div class="tot"><b>' + t.check + '</b><span>to check</span></div></div>';
  if (run.err) h += '<div class="verdict no">' + esc(run.err) + '</div>';
  if (run.msg && !run.busy) h += '<div class="verdict ok">' + esc(run.msg) + '</div>';
  if (run.busy) {
    h += '<div class="quick"><b>Finding PSA 10 prices… ' + run.done + ' of ' + run.total + '</b><div class="bar"><i style="width:' + Math.round(run.done / Math.max(1, run.total) * 100) + '%"></i></div>' +
      '<p class="hint">About a minute per 5 cards. Keep this screen open.' + (friendCode() || guest() ? '' : ' Cost so far ' + L.money(run.cost) + '.') + '</p>' +
      '<button class="big stop" id="stop">' + (run.stop ? 'Stopping after this batch…' : 'Stop') + '</button></div>';
  } else if (todo) {
    const m = MODELS[model()];
    h += locked() ? pinForm('Type your PIN to find prices')
      : friendCode() ? '<button class="big" id="go">Find PSA 10 values for ' + todo + ' card' + (todo === 1 ? '' : 's') + '</button><p class="hint">Free for you: Brian covers the price checks. Or tap a card to look it up yourself.</p>'
      : guest() ? '<button class="big" id="go">Find PSA 10 values for ' + todo + ' card' + (todo === 1 ? '' : 's') + '</button><p class="hint">Free for you: Brian covers the price checks. Or tap a card to look it up yourself.</p>'
      : claudeKey() ? '<button class="big" id="go">Find PSA 10 values for ' + todo + ' card' + (todo === 1 ? '' : 's') + '</button><p class="hint">Uses your Claude account, about ' + L.money(todo * m.perCard) + ' for these (' + m.label + '). Or tap a card to look it up yourself.</p>'
      : '<p class="hint">Add your Claude key below to price the whole list at once, or tap a card to look it up yourself.</p>';
  }
  h += '<div class="sortrow"><label for="sort">Show</label><select id="sort">' +
    [['value', 'Highest value first'], ['check', 'Cards to check first'], ['list', 'Same order as my list']].map(o => '<option value="' + o[0] + '"' + (o[0] === sortBy ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></div>';
  h += '<div class="sortrow"><label for="minval">Only cards worth $</label><input id="minval" inputmode="decimal" placeholder="any" value="' + (minVal || '') + '" style="font-size:16px;padding:8px"><label>or more</label></div>' +
    '<div class="sortrow"><label for="topn">How many</label><select id="topn">' + [[0, 'All cards'], [25, 'Top 25 by value'], [50, 'Top 50 by value'], [100, 'Top 100 by value'], [250, 'Top 250 by value']].map(o => '<option value="' + o[0] + '"' + (o[0] === topN ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></div>' +
    (hidden ? '<p class="hint">' + hidden + ' card' + (hidden === 1 ? '' : 's') + ' hidden and not priced. Value = the price in your list (Collectr price, or the slab\'s price at its grade).</p>' : '');
  h += cards.map(rowHtml).join('');
  h += '<button class="big ghost" id="csv">Save as a spreadsheet (CSV)</button>';
  if (list.cards.some(c => c.v && c.v.by === 'claude')) h += '<button class="big ghost" id="redo">Check every price again</button>';
  h += '<button class="big ghost" id="new">' + (newArmed ? 'Tap again to clear this list' : 'Start a new list') + '</button>';
  return h + keyHtml();
}
let newArmed = false;

function rowHtml(c) {
  const f = L.confidence(c), v = c.v || {};
  const bits = [];
  if (v.psa10 != null) bits.push((v.source || 'Source?') + (v.comps != null ? ', ' + v.comps + ' sold' : ''));
  const raw = c.raw != null ? c.raw : v.raw;
  if (c.gradedPrice != null && !(c.v && c.v.by === 'file' && c.v.psa10 === c.gradedPrice)) bits.push('Your ' + c.grade + ' ' + L.money(c.gradedPrice));
  if (raw != null) bits.push('Raw ' + L.money(raw) + (v.psa10 ? ' (PSA 10 is ' + (v.psa10 / raw).toFixed(1) + '×)' : ''));
  let h = '<div class="row" data-id="' + c.id + '"><div class="top"><div class="info"><div class="nm">' + esc(c.name) + (c.jp ? '<span class="jp">JP</span>' : '') + '</div>' +
    '<div class="sub">' + esc([c.set, c.number ? '#' + c.number : '', c.variant].filter(Boolean).join(' · ')) + (c.qty > 1 ? ' · ×' + c.qty : '') + (c.grade && !/^(ungraded|raw|near mint|nm)$/i.test(c.grade) ? ' · ' + esc(c.grade) : '') + '</div>' +
    (bits.length ? '<div class="sub">' + esc(bits.join(' · ')) + '</div>' : '') +
    (v.note ? '<div class="sub">' + esc(v.note) + '</div>' : '') +
    '</div><div class="val"><b>' + (v.psa10 != null ? L.money(v.psa10) : '—') + '</b><span class="tag ' + f + '">' + TAG[f] + '</span></div></div>';
  if (open === c.id) {
    h += '<div class="more">' + (v.url ? '<p class="hint">Price from <a target="_blank" rel="noopener" href="' + esc(v.url) + '">' + esc(v.source || 'this page') + '</a>' + (v.at ? ', checked ' + esc(String(v.at).slice(0, 10)) : '') + '</p>' : '') +
      (f === 'check' ? '<p class="hint">' + (v.sure === false ? 'Not sure it found the exact card or version.' : 'Only ' + v.comps + ' recent sale' + (v.comps === 1 ? '' : 's') + ', so the price could be off.') + ' Check it with the links below.</p>' : '') +
      '<div class="links">' + L.links(c).map(l => '<a target="_blank" rel="noopener" href="' + esc(l.href) + '">' + esc(l.label) + '</a>').join('') + '</div>' +
      (v.psa10 != null && raw != null ? '<a class="big ghost" style="font-size:15px;padding:10px" href="../grade/?name=' + encodeURIComponent(c.name) + '&raw=' + raw + '&v10=' + v.psa10 + '">Worth grading? Check in Grade or Not</a>' : '') +
      '<label for="mine-' + c.id + '">Your PSA 10 value</label><div class="mine"><input id="mine-' + c.id + '" inputmode="decimal" placeholder="$" value="' + (v.by === 'you' ? v.psa10 : '') + '"><button data-mine="' + c.id + '">Save</button></div>' +
      (c.v ? '<button class="big ghost" data-clear="' + c.id + '" style="font-size:15px;padding:10px">Clear this price</button>' : '') + '</div>';
  }
  return h + '</div>';
}

function pinForm(why) {
  return '<div class="quick"><label>' + why + '</label><input class="pinin" type="password" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="PIN">' +
    '<button class="big unlock" type="button">Unlock</button></div>';
}
function keyHtml() {
  if (friendCode() || guest()) return '';
  const has = !!claudeKey(), m = model();
  if (locked()) return '<details class="quick"><summary>Claude key saved, locked</summary>' + pinForm('Type your PIN to change the key') + '</details>';
  return '<details class="quick"' + (has ? '' : ' open') + '><summary>' + (has ? 'Claude key saved' : 'Set up auto pricing (Claude key)') + '</summary>' +
    '<p class="hint">Auto pricing uses your own Claude account and checks PriceCharting, eBay sold, PSA and Collectr for each card. ' +
    (has ? 'It uses the same key and PIN as the Japanese Card Converter. ' : 'Make a key at <a href="https://platform.claude.com/" target="_blank" rel="noopener">platform.claude.com</a> (API keys). ') +
    'The key is saved only on this phone.</p>' +
    '<label for="ckey">Claude key</label><input id="ckey" type="password" autocomplete="off" placeholder="' + (has ? 'Saved. Paste a new one to change it' : 'sk-ant-…') + '">' +
    '<label for="cmodel">Checking</label><select id="cmodel">' + Object.keys(MODELS).map(k => '<option value="' + k + '"' + (k === m ? ' selected' : '') + '>' + MODELS[k].label + ', about ' + L.money(MODELS[k].perCard) + ' a card</option>').join('') + '</select>' +
    '<label for="cpin">' + (pinSet() ? 'New PIN (leave empty to keep it)' : 'PIN to lock auto pricing (4 to 8 numbers)') + '</label><input id="cpin" type="password" inputmode="numeric" autocomplete="off" maxlength="8">' +
    '<button class="big ghost" type="button" id="savekey">Save</button>' +
    (has ? '<button class="big ghost" type="button" id="share">Share with a friend (uses your key)</button><p class="hint">Makes a link with your key inside it. Anyone with that link can price cards on your account, so only send it to people you trust. ' +
      'Set a monthly limit at platform.claude.com (Limits). To cut everyone off, delete that key there and make a new one.</p>' : '') + '</details>';
}

// ---------- loading a list ----------
function useText(text) {
  const cards = L.parseList(text);
  if (!cards.length) return toast('No cards found in that list');
  for (const c of cards) { c.id = uid(); if (c.v) c.v.at = new Date().toISOString(); }
  list = { made: new Date().toISOString(), cards }; save();
  run.msg = cards.length + ' cards loaded' + (cards.filter(c => c.jp).length ? ', ' + cards.filter(c => c.jp).length + ' of them Japanese' : '') + (cards.filter(c => c.sealed).length ? '. Sealed product is skipped' : '') + '.';
  run.err = ''; render();
}

// ---------- auto pricing ----------
async function priceAll(again) {
  if (locked() || run.busy) return;
  const key = claudeKey(), md = model(), friend = friendCode();
  if (!key && !friend) { run.err = 'Add your Claude key first (bottom of the page).'; return render(); }
  if (!navigator.onLine) { run.err = 'No signal. Try again when you have signal.'; return render(); }
  const todo = chosen().filter(c => !c.sealed && (again ? (!c.v || c.v.by === 'claude') : !c.v));
  Object.assign(run, { busy: true, stop: false, done: 0, total: todo.length, cost: 0, err: '', msg: '' }); render();
  let found = 0;
  try {
    const client = friend ? null : new (await import(SDK_URL)).default({ apiKey: key, dangerouslyAllowBrowser: true });
    const p = MODELS[md];
    const step = friend ? 3 : BATCH; // the relay has a time limit, so friends go 3 at a time
    for (let s = 0; s < todo.length && !run.stop; s += step) {
      const batch = todo.slice(s, s + step);
      let text;
      if (friend) {
        const r = await fetch(RELAY, { method: 'POST', headers: { 'content-type': 'application/json', apikey: RELAY_PUBLIC_KEY },
          body: JSON.stringify({ code: friend, cards: batch.map(c => ({ name: c.name, set: c.set, number: c.number, variant: c.variant, jp: c.jp })) }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) { const e = new Error(d.error || 'The price checker is not set up yet.'); e.friend = true; throw e; }
        text = d.text;
      } else {
      let messages = [{ role: 'user', content: L.prompt(batch) }], msg;
      const use = { inTok: 0, outTok: 0, searches: 0 };
      for (let i = 0; i < 5; i++) {
        msg = await client.beta.messages.stream({
          model: md, max_tokens: 16000,
          betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
          output_config: { effort: 'low' },
          system: SYSTEM,
          tools: [
            { type: 'web_search_20260209', name: 'web_search', max_uses: 3 * batch.length, allowed_domains: SITES },
            { type: 'web_fetch_20260209', name: 'web_fetch', max_uses: 2 * batch.length, allowed_domains: SITES },
          ],
          messages,
        }).finalMessage();
        const u = msg.usage || {};
        use.inTok += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
        use.outTok += u.output_tokens || 0;
        use.searches += (u.server_tool_use && u.server_tool_use.web_search_requests) || 0;
        if (msg.stop_reason !== 'pause_turn') break;
        messages = messages.concat([{ role: 'assistant', content: msg.content }]);
      }
      run.cost += use.inTok / 1e6 * p.inUsd + use.outTok / 1e6 * p.outUsd + use.searches * SEARCH_USD;
      text = msg.content.filter(b => b.type === 'text').map(b => b.text).join('\n');
      }
      const got = L.parseReply(text) || [];
      const at = new Date().toISOString();
      for (const r of got) {
        const c = batch[r.i - 1]; if (!c) continue;
        const none = r.psa10 == null;
        c.v = { psa10: r.psa10, raw: r.raw, source: none ? '' : r.source, comps: none ? null : r.comps, url: r.url, sure: r.psa10 == null ? false : r.sure, note: r.note || (r.psa10 == null ? 'No PSA 10 sales found' : ''), at, by: 'claude' };
        if (r.psa10 != null) found++;
      }
      run.done = Math.min(todo.length, s + batch.length); save(); render();
    }
    run.msg = (run.stop ? 'Stopped. ' : 'Done. ') + found + ' of ' + run.done + ' cards got a PSA 10 price.' + (friend || guest() ? '' : ' This cost about ' + L.money(run.cost) + '.');
  } catch (e) {
    const s = e && e.status;
    run.err = e && e.friend ? e.message + ' Prices found so far are saved.'
      : s === 401 ? 'Claude didn\'t accept the key. Check it at the bottom of the page.'
      : s === 400 && /credit/i.test(String(e.message)) ? 'Your Claude account is out of credit.'
      : s === 429 || s === 529 ? 'Claude is busy right now. Prices found so far are saved. Try again in a minute.'
      : !navigator.onLine ? 'Lost signal. Prices found so far are saved.'
      : ((e && e.message) || 'Something went wrong.') + ' Prices found so far are saved.';
  } finally { run.busy = false; run.stop = false; save(); render(); }
}

function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ---------- taps ----------
document.addEventListener('click', async e => {
  const t = e.target;
  if (t.closest('a,input,select,textarea,details summary,label')) return;
  if (t.id === 'useList') return useText($('#paste').value);
  if (t.id === 'go') return priceAll(false);
  if (t.id === 'redo') return priceAll(true);
  if (t.id === 'stop') { run.stop = true; return render(); }
  if (t.id === 'csv') return download('psa10-values-' + new Date().toISOString().slice(0, 10) + '.csv', L.toCsv(L.sortCards(chosen(), sortBy)));
  if (t.id === 'new') { if (run.busy) return toast('Stop the pricing first'); if (!newArmed) { newArmed = true; render(); setTimeout(() => { newArmed = false; render(); }, 4000); return; } newArmed = false; list = null; run.msg = run.err = ''; save(); return render(); }
  if (t.dataset.mine) {
    const c = list.cards.find(x => x.id === t.dataset.mine), v = Number(String($('#mine-' + c.id).value).replace(/[^0-9.]/g, ''));
    if (!(v > 0)) return toast('Type a price first');
    c.v = { psa10: Math.round(v * 100) / 100, raw: c.v && c.v.raw, source: 'You', comps: null, url: '', sure: true, note: '', at: new Date().toISOString(), by: 'you' };
    save(); toast('Saved'); return render();
  }
  if (t.dataset.clear) { const c = list.cards.find(x => x.id === t.dataset.clear); delete c.v; save(); return render(); }
  if (t.id === 'share') {
    if (locked()) return;
    const link = location.origin + location.pathname + '#k=' + encodeURIComponent(load(KEY_KEY, ''));
    try { if (navigator.share) { await navigator.share({ title: 'PSA 10 Values', text: 'Load your Collectr list and tap Find PSA 10 values:', url: link }); return; } } catch (err) { if (err && err.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(link); toast('Link copied. Paste it in a text to your friend'); } catch (err) { prompt('Copy this link', link); }
    return;
  }
  if (t.id === 'savekey') {
    const v = $('#ckey').value.trim(), pin = $('#cpin').value.trim();
    if (pin && !/^\d{4,8}$/.test(pin)) return toast('The PIN must be 4 to 8 numbers');
    if (v) store(KEY_KEY, v);
    store(MODEL_KEY, $('#cmodel').value);
    if (pin) { store(PIN_KEY, await pinHash(pin)); pinOk = true; }
    run.err = ''; toast(v ? 'Key saved on this phone' : 'Saved'); return render();
  }
  if (t.classList.contains('unlock')) {
    const inp = t.parentNode.querySelector('.pinin');
    if (await pinHash(inp.value.trim()) === load(PIN_KEY, '')) { pinOk = true; render(); } else { inp.value = ''; toast('Wrong PIN'); }
    return;
  }
  const row = t.closest('.row');
  if (row && !t.closest('.more')) { open = open === row.dataset.id ? null : row.dataset.id; render(); }
});
document.addEventListener('change', e => {
  if (e.target.id === 'topn') { topN = Number(e.target.value) || 0; store('psa10-top', topN); return render(); }
  if (e.target.id === 'minval') { minVal = Number(String(e.target.value).replace(/[^0-9.]/g, '')) || 0; store('psa10-min', minVal); return render(); }
  if (e.target.id === 'sort') { sortBy = e.target.value; store(SORT_KEY, sortBy); render(); }
  if (e.target.id === 'file' && e.target.files[0]) { const r = new FileReader(); r.onload = () => useText(r.result); r.readAsText(e.target.files[0]); }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.classList.contains('pinin')) e.target.parentNode.querySelector('.unlock').click(); });
window.addEventListener('beforeunload', e => { if (run.busy) { e.preventDefault(); e.returnValue = ''; } });

render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
