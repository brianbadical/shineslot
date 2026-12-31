// Hustle Ledger screens. Saved on the phone only (localStorage). Rules in logic.js.
(function () {
  const $ = s => document.querySelector(s), esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KEY = 'hustle-ledger-v1';
  const st = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
  st.entries = st.entries || []; st.lanes = st.lanes || HL.LANES.slice(); st.pct = st.pct ?? 25; st.kind = st.kind || 'in';
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };
  const pad = n => String(n).padStart(2, '0'), d0 = new Date(), today = `${d0.getFullYear()}-${pad(d0.getMonth() + 1)}-${pad(d0.getDate())}`;
  let view = HL.month(today);
  const money = n => (n < 0 ? '-$' : '$') + Math.abs(n).toFixed(2);
  const mname = m => new Date(m + '-15').toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const shift = (m, k) => { const [y, mo] = m.split('-').map(Number), d = new Date(y, mo - 1 + k, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
  function draw() {
    const s = HL.summary(st.entries, view), trend = HL.months(st.entries, view, 6), top = Math.max(1, ...trend.map(t => Math.abs(t.net)));
    const list = st.entries.filter(e => HL.month(e.date) === view).sort((a, b) => b.date.localeCompare(a.date));
    $('#main').innerHTML = `
<div class="card add"><div class="seg"><button data-kind="in" class="${st.kind === 'in' ? 'on in' : ''}">Money in</button><button data-kind="out" class="${st.kind === 'out' ? 'on out' : ''}">Money out</button></div>
<div class="two"><label>Amount<input id="amt" inputmode="decimal" placeholder="$"></label><label>Lane<select id="lane">${st.lanes.map(l => `<option${l === st.lastLane ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label></div>
<div class="two"><label>Date<input id="dt" type="date" value="${today}"></label><label>Note<input id="nt" placeholder="optional"></label></div>
<button class="big ${st.kind}" id="save">Save</button></div>
<div class="mrow"><button data-m="-1">‹</button><b>${mname(view)}</b><button data-m="1">›</button></div>
<div class="tots"><div><b class="${s.net >= 0 ? 'in' : 'out'}">${money(s.net)}</b><span>net</span></div><div><b>${money(s.in)}</b><span>in</span></div><div><b>${money(s.out)}</b><span>out</span></div></div>
${s.best ? `<p class="dim">Best lane: <b>${esc(s.best.lane)}</b> (${money(s.best.net)}). Set aside ${st.pct}% for taxes: <b>${money(HL.setAside(s.net, st.pct))}</b>.</p>` : ''}
<div class="card">${s.rows.map(r => `<div class="ln"><span>${esc(r.lane)}<small>in ${money(r.in)} · out ${money(r.out)}</small></span><b class="${r.net >= 0 ? 'in' : 'out'}">${money(r.net)}</b></div>`).join('') || '<p class="dim">Nothing this month yet.</p>'}</div>
<div class="card"><b>Last 6 months</b><div class="bars">${trend.map(t => `<div><i class="${t.net >= 0 ? 'in' : 'out'}" style="height:${Math.round(Math.abs(t.net) / top * 70) + 2}px"></i><small>${t.month.slice(5)}</small></div>`).join('')}</div></div>
<div class="card">${list.map(e => `<div class="ln"><span>${esc(e.lane)}${e.note ? ` · ${esc(e.note)}` : ''}<small>${esc(e.date)}</small></span><span><b class="${e.kind}">${e.kind === 'out' ? '-' : ''}${money(e.amount)}</b> <button class="x" data-del="${esc(e.id)}" aria-label="Remove">✕</button></span></div>`).join('') || '<p class="dim">Entries for this month show here.</p>'}</div>
<details class="card"><summary>Settings</summary><label>Lanes (one per line)<textarea id="lanes">${esc(st.lanes.join('\n'))}</textarea></label><label>Set aside for taxes (%)<input id="pct" inputmode="decimal" value="${esc(st.pct)}"></label>
<p class="dim">A rough set-aside only, not tax advice.</p><button class="big ghost" id="csv">Save everything as a spreadsheet</button></details>`;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-kind],[data-m],[data-del],#save,#csv'); if (!b) return;
    if (b.dataset.kind) { st.kind = b.dataset.kind; save(); draw(); return; }
    if (b.dataset.m) { view = shift(view, Number(b.dataset.m)); draw(); return; }
    if (b.dataset.del) { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Remove?'; return; } st.entries = st.entries.filter(x => x.id !== b.dataset.del); save(); draw(); return; }
    if (b.id === 'save') { const a = parseFloat(String($('#amt').value).replace(/[$,\s]/g, '')); if (!(a > 0)) return; const dt = $('#dt').value || today;
      st.lastLane = $('#lane').value; st.entries.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), date: dt, lane: st.lastLane, kind: st.kind, amount: Math.round(a * 100) / 100, note: $('#nt').value.trim() }); view = HL.month(dt); save(); draw(); return; }
    if (b.id === 'csv') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([HL.csv(st.entries)], { type: 'text/csv' })); a.download = 'hustle-ledger.csv'; a.click(); }
  });
  document.addEventListener('change', e => {
    if (e.target.id === 'lanes') { const l = e.target.value.split('\n').map(x => x.trim()).filter(Boolean); if (l.length) { st.lanes = l; save(); draw(); } }
    if (e.target.id === 'pct') { const p = parseFloat(e.target.value); if (p >= 0 && p <= 60) { st.pct = p; save(); draw(); } }
  });
  draw();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
