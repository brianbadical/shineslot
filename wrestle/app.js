// Wrestler Finder screens. Rules live in logic.js (window.WF).
(function () {
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem('wrestle-' + k)); return v == null ? d : v; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('wrestle-' + k, JSON.stringify(v)); } catch {} },
  };
  const DAY = 24 * 3600 * 1000;
  let rec = null, tab = 'match';

  function key() { return (store.get('key', '') || window.WRESTLE_YT_KEY || '').trim(); }

  async function yt(path, params) {
    const u = new URL('https://www.googleapis.com/youtube/v3/' + path);
    Object.entries({ ...params, key: key() }).forEach(([k, v]) => u.searchParams.set(k, v));
    const r = await fetch(u);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const why = (j.error && j.error.errors && j.error.errors[0] && j.error.errors[0].reason) || '';
      if (why === 'quotaExceeded' || why === 'dailyLimitExceeded') throw new Error('The free YouTube searches for today are used up. They come back after 3 AM Eastern.');
      if (r.status === 400 || r.status === 403) throw new Error('YouTube did not accept the key. Check it under Settings.');
      throw new Error('YouTube did not answer (' + r.status + '). Try again in a minute.');
    }
    return j;
  }

  async function lookUp(name) {
    const ids = [];
    for (const q of WF.queries(name)) {
      const j = await yt('search', { part: 'id', type: 'video', maxResults: 50, q });
      (j.items || []).forEach(i => i.id && i.id.videoId && !ids.includes(i.id.videoId) && ids.push(i.id.videoId));
    }
    const vids = [];
    for (let i = 0; i < ids.length; i += 50) {
      const j = await yt('videos', { part: 'snippet,statistics,contentDetails', id: ids.slice(i, i + 50).join(','), maxResults: 50 });
      (j.items || []).forEach(v => vids.push({
        id: v.id, title: v.snippet.title, description: v.snippet.description,
        channel: v.snippet.channelTitle, date: (v.snippet.publishedAt || '').slice(0, 10),
        thumb: (v.snippet.thumbnails && (v.snippet.thumbnails.medium || v.snippet.thumbnails.default) || {}).url || '',
        views: Number(v.statistics && v.statistics.viewCount) || 0, secs: WF.seconds(v.contentDetails && v.contentDetails.duration),
      }));
    }
    return vids;
  }

  function hiddenFor(name) { return store.get('hide', {})[WF.norm(name)] || []; }
  function setHidden(name, list) { const h = store.get('hide', {}); h[WF.norm(name)] = list; store.set('hide', h); }

  async function search(name, fresh) {
    name = String(name || '').trim();
    if (!name) return;
    history.replaceState(null, '', '?n=' + encodeURIComponent(name));
    const recent = store.get('recent', []).filter(x => WF.norm(x) !== WF.norm(name));
    store.set('recent', [name, ...recent].slice(0, 8));
    const cache = store.get('cache', {});
    const c = cache[WF.norm(name)];
    if (c && !fresh && Date.now() - c.at < DAY) { show(name, c.vids, c.at); return; }
    if (!key()) { noKey(name); return; }
    $('#main').innerHTML = '<div class="card center"><div class="spin"></div><p>Looking on YouTube for <b>' + esc(name) + '</b>…</p></div>';
    try {
      const vids = await lookUp(name);
      Object.keys(cache).forEach(k => { if (Date.now() - cache[k].at > DAY * 7) delete cache[k]; });
      cache[WF.norm(name)] = { at: Date.now(), vids };
      store.set('cache', cache);
      show(name, vids, Date.now());
    } catch (e) {
      $('#main').innerHTML = '<div class="card"><p class="bad">' + esc(e.message) + '</p></div>' + links(name);
    }
  }

  function links(name) {
    return '<div class="card"><h3>Find more online</h3><p class="dim">Match databases and socials can\'t be read by the app, so these open the search for you.</p>' +
      WF.elsewhere(name).map(l => '<a class="link" target="_blank" rel="noopener" href="' + esc(l.url) + '">' + esc(l.label) + ' ›</a>').join('') + '</div>';
  }

  function noKey(name) {
    $('#main').innerHTML = '<div class="card"><p>The YouTube search isn\'t switched on yet. Paste a free YouTube key under <b>Settings</b>, or use the links below.</p></div>' + links(name);
  }

  function show(name, vids, at) {
    rec = WF.build(name, vids, hiddenFor(name));
    render(at);
  }

  function render(at) {
    const r = rec;
    const yrs = r.first ? (r.first.slice(0, 4) === r.last.slice(0, 4) ? r.first.slice(0, 4) : r.first.slice(0, 4) + '–' + r.last.slice(0, 4)) : '–';
    const max = Math.max(1, ...r.years.map(y => y.n));
    const list = r.videos.filter(v => v.kind === tab && !v.dupOf);
    const byId = Object.fromEntries(r.videos.map(v => [v.id, v]));
    $('#main').innerHTML =
      '<div class="who"><h2>' + esc(r.name) + '</h2><button class="ghost sm" id="share">Share</button></div>' +
      '<div class="totals">' +
      '<div class="tot"><b>' + r.matches + '</b><span>Matches</span></div>' +
      '<div class="tot"><b>' + r.promos + '</b><span>Promos</span></div>' +
      '<div class="tot"><b>' + WF.short(r.views) + '</b><span>Total views</span></div>' +
      '<div class="tot"><b>' + yrs + '</b><span>On YouTube</span></div></div>' +
      (r.years.length ? '<div class="card"><h3>Matches by year</h3>' + r.years.map(y =>
        '<div class="yr"><span>' + y.year + '</span><i style="width:' + Math.round(y.n / max * 100) + '%"></i><b>' + y.n + '</b></div>').join('') + '</div>' : '') +
      (r.opponents.length ? '<div class="card"><h3>Faced most</h3>' + r.opponents.slice(0, 8).map(o =>
        '<div class="row"><span>' + esc(o.name) + '</span><b>' + o.n + '</b></div>').join('') + '</div>' : '') +
      (r.channels.length ? '<div class="card"><h3>Promotions and channels</h3>' + r.channels.slice(0, 8).map(o =>
        '<div class="row"><span>' + esc(o.name) + '</span><b>' + o.n + '</b></div>').join('') + '</div>' : '') +
      '<nav class="tabs">' + [['match', 'Matches', r.matches], ['promo', 'Promos', r.promos], ['other', 'Other', r.other]].map(([k, l, n]) =>
        '<button data-tab="' + k + '" class="' + (tab === k ? 'on' : '') + '">' + l + ' (' + n + ')</button>').join('') + '</nav>' +
      (list.length ? list.map(v =>
        '<div class="vid"><a href="https://www.youtube.com/watch?v=' + esc(v.id) + '" target="_blank" rel="noopener">' +
        (v.thumb ? '<span class="th"><img loading="lazy" src="' + esc(v.thumb) + '" alt="">' + (v.secs ? '<em>' + WF.clock(v.secs) + '</em>' : '') + '</span>' : '') +
        '<span class="vt"><b>' + esc(v.title) + '</b><span class="dim">' + esc(v.channel) + ' · ' + esc(v.date) + ' · ' + WF.short(v.views) + ' views</span></span></a>' +
        ((v.angles && v.angles.length) ? '<div class="angles"><span class="dim">Same match, other angles:</span>' + v.angles.map((id, i) =>
          '<a target="_blank" rel="noopener" href="https://www.youtube.com/watch?v=' + esc(id) + '">Angle ' + (i + 2) + (byId[id] ? ' · ' + esc(byId[id].channel) : '') + '</a>').join('') + '</div>' : '') +
        '<button class="notme" data-hide="' + esc(v.id) + '">Not me</button></div>').join('')
        : '<p class="dim center">Nothing here yet.</p>') +
      links(r.name) +
      '<p class="dim center">Checked ' + new Date(at).toLocaleString() + ' · <button class="txt" id="again">Check again</button>' +
      (hiddenFor(r.name).length ? ' · <button class="txt" id="unhide">Show ' + hiddenFor(r.name).length + ' hidden</button>' : '') + '</p>';
  }

  function home() {
    history.replaceState(null, '', location.pathname);
    const recent = store.get('recent', []);
    $('#main').innerHTML =
      '<div class="card"><p>Type a wrestling name. The app finds their matches and promos on YouTube, counts them up, and links to every one.</p>' +
      '<form id="f"><input id="name" autocomplete="off" autocapitalize="words" placeholder="Wrestling name" enterkeyhint="search">' +
      '<button class="big">Find</button></form></div>' +
      (recent.length ? '<div class="card"><h3>Looked up before</h3>' + recent.map(n =>
        '<button class="choice" data-name="' + esc(n) + '">' + esc(n) + '</button>').join('') + '</div>' : '');
  }

  function settings() {
    $('#main').innerHTML = '<div class="card"><h3>YouTube key</h3>' +
      '<p class="dim">' + (window.WRESTLE_YT_KEY ? 'This app already has a key. Only paste your own if searches say the free ones ran out.' :
        'Needed to search YouTube. Free: console.cloud.google.com, turn on "YouTube Data API v3", make an API key.') + '</p>' +
      '<input id="k" placeholder="Paste key" value="' + esc(store.get('key', '')) + '">' +
      '<button class="big" id="savek">Save</button><p class="dim">The key stays on this phone only. Each name costs about 300 of the 10,000 free daily points, so about 30 names a day.</p></div>' +
      '<div class="card"><button class="big ghost" id="clear">Forget looked-up names</button></div>';
  }

  document.addEventListener('submit', e => { e.preventDefault(); search($('#name').value); });
  document.addEventListener('click', e => {
    const t = e.target.closest('button, a'); if (!t) return;
    if (t.id === 'home') return home();
    if (t.id === 'set') return settings();
    if (t.dataset.name) return search(t.dataset.name);
    if (t.dataset.tab) { tab = t.dataset.tab; return render(store.get('cache', {})[WF.norm(rec.name)]?.at || Date.now()); }
    if (t.dataset.hide) {
      setHidden(rec.name, [...hiddenFor(rec.name), t.dataset.hide]);
      return show(rec.name, store.get('cache', {})[WF.norm(rec.name)].vids, store.get('cache', {})[WF.norm(rec.name)].at);
    }
    if (t.id === 'unhide') { setHidden(rec.name, []); const c = store.get('cache', {})[WF.norm(rec.name)]; return show(rec.name, c.vids, c.at); }
    if (t.id === 'again') return search(rec.name, true);
    if (t.id === 'share') {
      const url = location.origin + location.pathname + '?n=' + encodeURIComponent(rec.name);
      if (navigator.share) navigator.share({ title: rec.name + ' – Wrestler Finder', url }).catch(() => {});
      else navigator.clipboard && navigator.clipboard.writeText(url).then(() => { t.textContent = 'Link copied'; });
      return;
    }
    if (t.id === 'savek') { store.set('key', $('#k').value.trim()); t.textContent = 'Saved'; return; }
    if (t.id === 'clear') { store.set('cache', {}); store.set('recent', []); store.set('hide', {}); t.textContent = 'Done'; return; }
  });

  const n = new URLSearchParams(location.search).get('n');
  if (n) search(n); else home();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
