// Card Show Pricer tools (2026-12-31, App Idea Lab top picks): price tags to print, a trade fairness check, and a show recap.
// Loads after app.js and adds a "Tools" tab. Uses app.js's cards, extras, value(), money(), esc(), num(), localDay(). All on the phone.
const TOOLS_KEY = 'pricer-tools-v1';
const TL = {
  // Tag price: value plus markup, rounded UP to a nice number (1, 5 or 0.5 steps). Unpriced cards (999999) get none.
  tagPrice(v, markupPct, step) {
    if (v == null || !isFinite(v) || v <= 0 || v >= 999999) return null;
    const s = Number(step) > 0 ? Number(step) : 1, p = v * (1 + (Number(markupPct) || 0) / 100);
    return Math.max(s, Math.ceil(p / s - 1e-9) * s);
  },
  // Trade check: fair when the sides are within 5% (or $5 on small trades).
  trade(mine, theirs) {
    const sum = l => l.reduce((t, x) => t + (Number(x.value) || 0), 0);
    const give = sum(mine), get = sum(theirs), diff = get - give, base = Math.max(give, get);
    const fair = base === 0 ? null : Math.abs(diff) <= Math.max(5, base * 0.05);
    return { give, get, diff, pct: base ? diff / base : 0, fair, verdict: base === 0 ? 'empty' : fair ? 'fair' : diff > 0 ? 'you win' : 'you lose' };
  },
  // Show recap for one day: card sales vs. what you paid and vs. market value, plus other sales and expenses.
  recap(cards, extras, day, dayOf, valueOf) {
    const sold = cards.filter(c => c.sold && dayOf(c.sold.at) === day).map(c => {
      const mkt = valueOf({ ...c, sold: null }); const m = mkt != null && mkt < 999999 ? mkt : null;
      return { c, price: c.sold.price, paid: c.paid ?? null, profit: c.paid != null ? c.sold.price - c.paid : null, vsMarket: m != null ? c.sold.price - m : null };
    });
    const xs = extras.filter(x => dayOf(x.at) === day);
    const other = xs.filter(x => x.kind !== 'expense').reduce((t, x) => t + x.amount, 0), spent = xs.filter(x => x.kind === 'expense').reduce((t, x) => t + x.amount, 0);
    const cardSales = sold.reduce((t, s) => t + s.price, 0), withCost = sold.filter(s => s.profit != null);
    const cost = withCost.reduce((t, s) => t + s.paid, 0), profit = withCost.reduce((t, s) => t + s.profit, 0);
    const withMkt = sold.filter(s => s.vsMarket != null);
    return { day, count: sold.length, cardSales, other, spent, takeHome: cardSales + other - spent, cost, profit,
      margin: withCost.length && withCost.reduce((t, s) => t + s.price, 0) ? profit / withCost.reduce((t, s) => t + s.price, 0) : null,
      vsMarket: withMkt.reduce((t, s) => t + s.vsMarket, 0), marketCounted: withMkt.length,
      best: withCost.filter(s => s.profit > 0).sort((a, b) => b.profit - a.profit).slice(0, 5), worst: withCost.filter(s => s.profit < 0).sort((a, b) => a.profit - b.profit).slice(0, 3) };
  },
};
if (typeof module !== 'undefined' && module.exports) module.exports = TL;

if (typeof document !== 'undefined') (function () {
  const st = (() => { try { return JSON.parse(localStorage.getItem(TOOLS_KEY)) || {}; } catch { return {}; } })();
  st.tool = st.tool || 'tags'; st.markup = st.markup ?? 0; st.step = st.step ?? 1; st.mine = st.mine || []; st.theirs = st.theirs || []; st.tagFilter = st.tagFilter || '';
  const keep = () => { try { localStorage.setItem(TOOLS_KEY, JSON.stringify(st)); } catch {} };
  const css = document.createElement('style');
  css.textContent = `.seg2{display:flex;gap:6px;margin-bottom:12px}.seg2 button{flex:1;font:inherit;font-weight:700;font-size:15px;padding:10px 4px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--dim)}
.seg2 button.on{color:#14161c;background:var(--gold);border-color:var(--gold)}.tl{background:var(--card);border-radius:14px;padding:12px;margin-bottom:12px}
.tl .ln{display:flex;justify-content:space-between;gap:8px;padding:8px 0;border-bottom:1px solid var(--line)}.tl .ln:last-child{border:0}.tl .ln small{color:var(--dim)}
.tl .x{background:none;border:0;color:var(--dim);font:inherit}.verd{border-radius:12px;padding:12px;font-weight:700;font-size:18px;margin:8px 0}
.verd.fair{background:#1d3b2a;color:#c9f7d8}.verd.win{background:#1d2f3b;color:#cfe7ff}.verd.lose{background:#3b1d1d;color:#ffd0d0}
#tagsheet{display:none}@media print{html,body{background:#fff!important}body>*:not(#tagsheet){display:none!important}#tagsheet{display:grid!important;grid-template-columns:repeat(4,1fr);gap:4px;background:#fff;color:#000}
.ptag{border:1px dashed #555;padding:6px;font:12px/1.2 Arial,sans-serif;page-break-inside:avoid;height:1.1in}.ptag b{display:block;font-size:22px;margin-top:4px}.ptag i{font-style:normal;color:#444;font-size:10px}}`;
  document.head.appendChild(css);
  const nav = document.querySelector('nav'); if (nav && !nav.querySelector('[data-tab=tools]')) nav.insertAdjacentHTML('beforeend', '<button data-tab="tools">Tools</button>');
  document.body.insertAdjacentHTML('beforeend', '<div id="tagsheet"></div>');

  const tagMoney = n => Number.isInteger(n) ? '$' + n : money(n);
  const unsold = () => cards.filter(c => !c.sold);
  const label = c => [c.name, c.number ? '#' + c.number : '', c.grade || ''].filter(Boolean).join(' ');
  function tagsView() {
    const f = st.tagFilter.toLowerCase(), list = unsold().filter(c => !f || label(c).toLowerCase().includes(f) || (c.setName || '').toLowerCase().includes(f));
    const priced = list.filter(c => TL.tagPrice(value(c), st.markup, st.step) != null);
    return `<div class="tl"><div class="two"><div><label>Mark up %</label><input id="t-mk" inputmode="decimal" value="${esc(st.markup)}"></div>
  <div><label>Round up to</label><select id="t-step">${[[0.5, '50¢'], [1, '$1'], [5, '$5'], [10, '$10']].map(([v, l]) => `<option value="${v}"${Number(st.step) === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div></div>
  <label>Only cards matching (optional)</label><input id="t-f" value="${esc(st.tagFilter)}" placeholder="PSA, Charizard, a set…">
  <p class="hint">${priced.length} tags ready${list.length - priced.length ? `, ${list.length - priced.length} cards skipped (no price yet)` : ''}. Prints 4 across on plain paper; cut on the dashed lines.</p>
  <button class="big" id="t-print">Print price tags</button></div>
  <div class="tl">${priced.slice(0, 40).map(c => `<div class="ln"><span>${esc(label(c))}<br><small>worth ${money(value(c))}</small></span><b>${money(TL.tagPrice(value(c), st.markup, st.step))}</b></div>`).join('') || '<p class="hint">No priced cards yet.</p>'}${priced.length > 40 ? `<p class="hint">…and ${priced.length - 40} more on the printout.</p>` : ''}</div>`;
  }
  function tradeView() {
    const r = TL.trade(st.mine, st.theirs);
    const side = (who, l) => l.map((x, i) => `<div class="ln"><span>${esc(x.name)}</span><span>${money(x.value)} <button class="x" data-tdel="${who}:${i}" aria-label="Remove">✕</button></span></div>`).join('');
    const verd = r.verdict === 'empty' ? '' : `<div class="verd ${r.verdict === 'fair' ? 'fair' : r.verdict === 'you win' ? 'win' : 'lose'}">${r.verdict === 'fair' ? 'Fair trade' : r.verdict === 'you win' ? `You come out ${money(r.diff)} ahead` : `You give up ${money(-r.diff)} more`} <small style="font-weight:400">(${Math.round(Math.abs(r.pct) * 100)}% apart)</small></div>`;
    return `${verd}<div class="tl"><b>You give: ${money(r.give)}</b>${side('mine', st.mine)}
  <label>Add one of your cards</label><select id="t-pick"><option value="">Pick a card…</option>${unsold().map(c => `<option value="${esc(c.id)}">${esc(label(c))} · ${money(value(c))}</option>`).join('')}</select>
  <div class="two"><div><label>Or type a card</label><input id="t-mn" placeholder="Card"></div><div><label>Worth</label><input id="t-mv" inputmode="decimal" placeholder="$"></div></div><button class="big ghost" id="t-addm">Add to my side</button></div>
  <div class="tl"><b>You get: ${money(r.get)}</b>${side('theirs', st.theirs)}
  <div class="two"><div><label>Their card</label><input id="t-tn" placeholder="Card"></div><div><label>Worth</label><input id="t-tv" inputmode="decimal" placeholder="$"></div></div><button class="big ghost" id="t-addt">Add to their side</button>
  <p class="hint">Use the same price source for both sides (TCGplayer market or recent solds). Fair = within 5%.</p></div>
  <button class="big ghost" id="t-clear">Start a new trade</button>`;
  }
  function recapView() {
    const days = [...new Set(cards.filter(c => c.sold).map(c => localDay(c.sold.at)).concat(extras.map(x => localDay(x.at))))].sort().reverse();
    if (!days.length) return '<div class="tl hint">No sales yet. After a show, this shows what you made, your best and worst sales, and how your prices compared to market.</div>';
    const day = days.includes(st.day) ? st.day : days[0], r = TL.recap(cards, extras, day, localDay, value);
    const ln = s => `<div class="ln"><span>${esc(label(s.c))}<br><small>paid ${money(s.paid)} · sold ${money(s.price)}</small></span><b class="${s.profit >= 0 ? 'up' : 'down'}">${s.profit >= 0 ? '+' : ''}${money(s.profit)}</b></div>`;
    return `<div class="tl"><label>Show day</label><select id="t-day">${days.map(d => `<option${d === day ? ' selected' : ''}>${d}</option>`).join('')}</select></div>
  <div class="totals"><div class="tot"><b>${money(r.takeHome)}</b><span>take-home (sales minus expenses)</span></div><div class="tot"><b class="${r.profit >= 0 ? 'up' : 'down'}">${money(r.profit)}</b><span>profit on cards${r.margin != null ? ` (${Math.round(r.margin * 100)}% margin)` : ''}</span></div>
  <div class="tot"><b>${r.count}</b><span>cards sold for ${money(r.cardSales)}</span></div><div class="tot"><b class="${r.vsMarket >= 0 ? 'up' : 'down'}">${money(r.vsMarket)}</b><span>${r.vsMarket >= 0 ? 'over' : 'under'} market on ${r.marketCounted} cards</span></div></div>
  ${r.other || r.spent ? `<p class="hint">Other sales ${money(r.other)} · expenses ${money(-r.spent)}</p>` : ''}
  ${r.best.length ? `<div class="tl"><b>Best sales</b>${r.best.map(ln).join('')}</div>` : ''}${r.worst.length ? `<div class="tl"><b>Sold at a loss</b>${r.worst.map(ln).join('')}</div>` : ''}
  <p class="hint">"Over/under market" compares each sale to that card's price in the app now.</p>`;
  }
  function toolsView() {
    return `<div class="seg2">${[['tags', 'Price tags'], ['trade', 'Trade check'], ['recap', 'Show recap']].map(([k, l]) => `<button data-tool="${k}" class="${st.tool === k ? 'on' : ''}">${l}</button>`).join('')}</div>` +
      (st.tool === 'trade' ? tradeView() : st.tool === 'recap' ? recapView() : tagsView());
  }
  const baseRender = render;
  render = function () { if (tab !== 'tools') return baseRender(); document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === 'tools')); $('#main').innerHTML = toolsView(); };
  const again = () => { keep(); render(); };
  document.addEventListener('click', e => {
    if (tab !== 'tools') return;
    const t = e.target.closest('[data-tool],[data-tdel],#t-print,#t-addm,#t-addt,#t-clear'); if (!t) return;
    if (t.dataset.tool) { st.tool = t.dataset.tool; return again(); }
    if (t.dataset.tdel) { const [w, i] = t.dataset.tdel.split(':'); st[w].splice(+i, 1); return again(); }
    if (t.id === 't-addm' || t.id === 't-addt') { const m = t.id === 't-addm', n = $(m ? '#t-mn' : '#t-tn').value.trim(), v = num($(m ? '#t-mv' : '#t-tv').value); if (!n || v == null) return toast('Type the card and what it is worth'); st[m ? 'mine' : 'theirs'].push({ name: n, value: v }); return again(); }
    if (t.id === 't-clear') { st.mine = []; st.theirs = []; return again(); }
    if (t.id === 't-print') {
      const f = st.tagFilter.toLowerCase(), list = unsold().filter(c => !f || label(c).toLowerCase().includes(f) || (c.setName || '').toLowerCase().includes(f)).filter(c => TL.tagPrice(value(c), st.markup, st.step) != null);
      if (!list.length) return toast('No priced cards to print');
      $('#tagsheet').innerHTML = list.map(c => `<div class="ptag">${esc(c.name)}<br><i>${esc([c.setName, c.number].filter(Boolean).join(' '))}${c.grade ? ' · ' + esc(c.grade) : ''}</i><b>${tagMoney(TL.tagPrice(value(c), st.markup, st.step))}</b></div>`).join('');
      window.print();
    }
  });
  document.addEventListener('change', e => {
    if (tab !== 'tools') return;
    const id = e.target.id;
    if (id === 't-mk') { st.markup = num(e.target.value) ?? 0; again(); }
    if (id === 't-step') { st.step = Number(e.target.value); again(); }
    if (id === 't-f') { st.tagFilter = e.target.value; again(); }
    if (id === 't-day') { st.day = e.target.value; again(); }
    if (id === 't-pick' && e.target.value) { const c = cards.find(x => x.id === e.target.value); if (c) st.mine.push({ name: label(c), value: value(c) >= 999999 ? 0 : value(c) || 0 }); again(); }
  });
})();
