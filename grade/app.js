// Grade or Not: screens and saving (phone only, localStorage). Math lives in logic.js.
(function () {
  const $ = s => document.querySelector(s), esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KEY = 'grade-or-not-v1', store = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
  store.costs = store.costs || {}; store.list = store.list || [];
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch {} };
  const q = new URLSearchParams(location.search);
  let card = { name: q.get('name') || '', raw: q.get('raw') || '', v10: q.get('v10') || '', v9: q.get('v9') || '', v8: '', look: 'clean', ...GON.LOOKS.clean };
  const pct = n => Math.round((Number(n) || 0) * 100);
  const sign = n => `<span class="${n >= 0 ? 'pos' : 'neg'}">${n >= 0 ? '+' : ''}${GON.money(n)}</span>`;

  function form() {
    const c = { ...GON.DEFAULTS, ...store.costs };
    return `<div class="card">
  <label for="nm">Card (optional)</label><input id="nm" value="${esc(card.name)}" placeholder="Charizard ex 199/165">
  <div class="two"><div><label for="raw">Sells raw for</label><input id="raw" inputmode="decimal" value="${esc(card.raw)}" placeholder="$"></div>
  <div><label for="v10">PSA 10 sells for</label><input id="v10" inputmode="decimal" value="${esc(card.v10)}" placeholder="$"></div></div>
  <div class="two"><div><label for="v9">PSA 9 (optional)</label><input id="v9" inputmode="decimal" value="${esc(card.v9)}" placeholder="guess"></div>
  <div><label for="v8">PSA 8 (optional)</label><input id="v8" inputmode="decimal" value="${esc(card.v8)}" placeholder="guess"></div></div>
  <p class="hint">Use recent sold prices (eBay sold, PriceCharting). Blank 9 and 8 get a safe guess.</p>
  <label>How does it look?</label>
  ${Object.entries(GON.LOOKS).map(([k, l]) => `<button class="look${card.look === k ? ' on' : ''}" data-look="${k}">${esc(l.label)}<br><small class="hint">10: ${pct(l.p10)}% · 9: ${pct(l.p9)}% · 8: ${pct(l.p8)}%</small></button>`).join('')}
  <details style="margin-top:10px"><summary>My own odds</summary><div class="three">
    <div><label for="p10">PSA 10 %</label><input id="p10" inputmode="numeric" value="${pct(card.p10)}"></div>
    <div><label for="p9">PSA 9 %</label><input id="p9" inputmode="numeric" value="${pct(card.p9)}"></div>
    <div><label for="p8">PSA 8 %</label><input id="p8" inputmode="numeric" value="${pct(card.p8)}"></div></div></details>
  <details style="margin-top:6px"><summary>My costs (saved)</summary><div class="two">
    <div><label for="fee">Grading fee per card</label><input id="fee" inputmode="decimal" value="${esc(c.fee)}"></div>
    <div><label for="ship">Shipping + insurance per card</label><input id="ship" inputmode="decimal" value="${esc(c.ship)}"></div>
    <div><label for="sell">Selling fees %</label><input id="sell" inputmode="decimal" value="${esc(c.sellPct)}"></div>
    <div><label for="min">Worth it if I gain at least</label><input id="min" inputmode="decimal" value="${esc(c.minGain)}"></div></div>
    <p class="hint">Selling fees default to about eBay's cut. Fees change: check PSA's current price list.</p></details>
</div><div id="out"></div><div id="list"></div>`;
  }

  function read() {
    const v = id => $('#' + id).value;
    card = { ...card, name: v('nm'), raw: v('raw'), v10: v('v10'), v9: v('v9'), v8: v('v8'), p10: (GON.num(v('p10')) || 0) / 100, p9: (GON.num(v('p9')) || 0) / 100, p8: (GON.num(v('p8')) || 0) / 100 };
    store.costs = { fee: v('fee'), ship: v('ship'), sellPct: v('sell'), minGain: v('min') }; save();
  }

  function result() {
    const r = GON.evaluate(card, store.costs), out = $('#out');
    if (!r.ok) { out.innerHTML = `<div class="card hint">${esc(r.why)}</div>`; return; }
    const head = { grade: 'Grade it', maybe: 'Close call', sell: 'Sell it raw' }[r.verdict];
    const why = r.verdict === 'grade' ? `On average you end up ${GON.money(r.gain)} ahead after fees.` : r.verdict === 'maybe' ? `Only ${GON.money(r.gain)} ahead on average. Grade it if you're sure about the corners.` : `On average grading loses ${GON.money(-r.gain)} after fees.`;
    out.innerHTML = `<div class="verdict ${r.verdict}"><h2>${head}</h2><div>${why}</div>
  ${r.breakEven10 == null ? '' : r.breakEven10 <= 0 ? `<div class="hint" style="color:#e5e7eb">Even a 9 or 8 beats selling it raw.</div>` : r.breakEven10 >= 1 ? `<div class="hint" style="color:#e5e7eb">Even a sure PSA 10 doesn't beat selling it raw.</div>` : `<div class="hint" style="color:#e5e7eb">It pays off if the PSA 10 chance is at least ${pct(r.breakEven10)}% (you said ${pct(r.used.p10)}%).</div>`}</div>
<div class="card rows"><div><span>If it gets a 10</span>${sign(r.if10)}</div><div><span>If it gets a 9${card.v9 ? '' : ` (guessed ${GON.money(r.used.v9)})`}</span>${sign(r.if9)}</div><div><span>If it gets an 8${card.v8 ? '' : ` (guessed ${GON.money(r.used.v8)})`}</span>${sign(r.if8)}</div>
<div><span>Raw sale, after fees</span><span>${GON.money(r.rawNet)}</span></div></div>
<button class="big ghost" id="add">Save to my list</button>`;
    $('#add').onclick = () => { store.list.unshift({ name: card.name || 'Card', raw: card.raw, v10: card.v10, v9: card.v9, v8: card.v8, p10: card.p10, p9: card.p9, p8: card.p8, at: Date.now() }); save(); list(); };
  }

  function list() {
    const el = $('#list'); if (!store.list.length) { el.innerHTML = ''; return; }
    const rows = store.list.map((c, i) => ({ c, i, r: GON.evaluate(c, store.costs) })).filter(x => x.r.ok).sort((a, b) => b.r.gain - a.r.gain);
    el.innerHTML = `<div class="card"><b>My list</b> <span class="hint">best to grade first</span>${rows.map(({ c, i, r }) => `<div class="item"><div><b>${esc(c.name)}</b><small>Raw ${GON.money(GON.num(c.raw))} · PSA 10 ${GON.money(GON.num(c.v10))} · ${{ grade: 'Grade it', maybe: 'Close call', sell: 'Sell raw' }[r.verdict]}</small></div><div>${sign(r.gain)} <button data-del="${i}" aria-label="Remove">✕</button></div></div>`).join('')}
<button class="big ghost" id="csv">Save list as a spreadsheet</button></div>`;
    el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { store.list.splice(Number(b.dataset.del), 1); save(); list(); });
    $('#csv').onclick = () => {
      const lines = [['card', 'raw', 'psa10', 'psa9', 'psa8', 'chance10', 'avg_gain', 'verdict'].join(',')].concat(rows.map(({ c, r }) => [`"${String(c.name).replace(/"/g, '""')}"`, c.raw, c.v10, r.used.v9, r.used.v8, pct(r.used.p10) + '%', r.gain, r.verdict].join(',')));
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' })); a.download = 'grade-or-not.csv'; a.click();
    };
  }

  function render() {
    $('#main').innerHTML = form();
    $('#main').addEventListener('input', () => { read(); result(); });
    $('#main').addEventListener('click', e => {
      const b = e.target.closest('[data-look]'); if (!b) return;
      read(); card = { ...card, look: b.dataset.look, ...GON.LOOKS[b.dataset.look] };
      document.querySelectorAll('.look').forEach(x => x.classList.toggle('on', x === b));
      ['p10', 'p9', 'p8'].forEach(k => { $('#' + k).value = pct(card[k]); }); result();
    });
    result(); list();
  }
  render();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
