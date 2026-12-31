// House Upkeep screens. Saved on the phone only (localStorage). Rules in logic.js.
(function () {
  const $ = s => document.querySelector(s), esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KEY = 'house-upkeep-v1', today = () => UK.ymd(new Date());
  let tasks = (() => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } })() || UK.STARTER.map(t => ({ ...t, last: null }));
  let open = null, adding = false;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(tasks)); } catch {} };
  const when = s => s.state === 'new' ? 'Not done yet' : s.daysLeft < 0 ? `${-s.daysLeft} day${s.daysLeft === -1 ? '' : 's'} late` : s.daysLeft === 0 ? 'Due today' : `Due in ${s.daysLeft} day${s.daysLeft === 1 ? '' : 's'}`;
  const every = d => d % 365 === 0 ? (d === 365 ? 'every year' : `every ${d / 365} years`) : d % 30 === 0 ? (d === 30 ? 'every month' : `every ${d / 30} months`) : d === 182 ? 'twice a year' : d % 7 === 0 ? `every ${d / 7} weeks` : `every ${d} days`;
  function draw() {
    const t0 = today(), list = UK.sorted(tasks, t0), late = list.filter(x => x.s.state === 'late').length, soon = list.filter(x => x.s.state === 'soon').length;
    $('#main').innerHTML = `<div class="tots"><div><b class="${late ? 'bad' : ''}">${late}</b><span>late</span></div><div><b>${soon}</b><span>due this week</span></div><div><b>${tasks.length}</b><span>jobs</span></div></div>
${list.map(({ t, s }) => `<div class="task ${s.state}" data-open="${esc(t.id)}"><div class="nm"><b>${esc(t.name)}</b><small>${esc(t.area || '')} · ${every(t.days)}</small></div><div class="w">${when(s)}</div>
${open === t.id ? `<div class="more"><p class="dim">${esc(t.tip || '')}</p>${t.history && t.history.length ? `<p class="dim">Done: ${t.history.slice(0, 5).map(esc).join(', ')}</p>` : ''}
<div class="two"><button class="big" data-done="${esc(t.id)}">Done today</button><label class="dim">How often (days)<input inputmode="numeric" data-days="${esc(t.id)}" value="${t.days}"></label></div>
<button class="link" data-del="${esc(t.id)}">Remove this job</button></div>` : `<button class="tick" data-done="${esc(t.id)}" aria-label="Done today">✓</button>`}</div>`).join('')}
${adding ? `<div class="card"><label>Job<input id="nn" placeholder="Clean the grill"></label><label>Every how many days<input id="nd" inputmode="numeric" value="90"></label><button class="big" id="addok">Add job</button></div>` : `<button class="big ghost" id="add">+ Add a job</button>`}
<button class="big ghost" id="cal">Add all to my phone calendar</button><p class="dim center">Makes a calendar file with each job's next date, repeating.</p>`;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-done],[data-del],[data-open],#add,#addok,#cal'); if (!b) return;
    if (b.dataset.done) { e.stopPropagation(); tasks = tasks.map(t => t.id === b.dataset.done ? UK.done(t, today()) : t); save(); open = null; draw(); return; }
    if (b.dataset.del) { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to remove'; return; } tasks = tasks.filter(t => t.id !== b.dataset.del); save(); open = null; draw(); return; }
    if (b.dataset.open) { if (e.target.closest('input,label')) return; open = open === b.dataset.open ? null : b.dataset.open; draw(); return; }
    if (b.id === 'add') { adding = true; draw(); $('#nn').focus(); return; }
    if (b.id === 'addok') { const n = $('#nn').value.trim(), d = parseInt($('#nd').value, 10); if (!n || !(d > 0)) return; tasks.push({ id: 'c' + Date.now().toString(36), name: n, days: d, area: 'Mine', tip: '', last: null }); adding = false; save(); draw(); return; }
    if (b.id === 'cal') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([UK.ics(tasks, today())], { type: 'text/calendar' })); a.download = 'house-upkeep.ics'; a.click(); }
  });
  document.addEventListener('change', e => { const id = e.target.dataset.days; if (!id) return; const d = parseInt(e.target.value, 10); if (d > 0) { tasks = tasks.map(t => t.id === id ? { ...t, days: d } : t); save(); draw(); } });
  draw();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
