// Wrestler Finder rules (no screen code here, so node can test it).
(function (root) {
  // Make text easy to compare: lower case, no accents, no punctuation, single spaces.
  function norm(s) {
    return String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '')
      .toLowerCase().replace(/[“”"'’‘`]/g, '').replace(/[^a-z0-9&]+/g, ' ').trim();
  }

  // Does this text name the wrestler? Whole words only, so "Ace" does not match "Space".
  function mentions(text, name) {
    const n = norm(name); if (!n) return false;
    return (' ' + norm(text) + ' ').includes(' ' + n + ' ');
  }

  const VS = /\s+(?:vs\.?|v\.?|versus)\s+/i;
  const PROMO = /\b(promo|interview|speaks|sit[- ]?down|message|backstage|press conference|q ?& ?a|podcast|vlog|post[- ]match comments|addresses|calls out|responds)\b/i;
  const MATCH = /\b(match|battle royal|rumble|ladder|cage|scramble|tag team|title|championship|full match|street fight|no dq|deathmatch|gauntlet|tournament)\b/i;

  // Sort one video into match, promo or other.
  function kind(v) {
    const t = v.title || '';
    if (PROMO.test(t)) return 'promo';
    if (VS.test(' ' + t + ' ') || MATCH.test(t)) return 'match';
    const d = (v.description || '').slice(0, 300);
    if (PROMO.test(d) && !VS.test(' ' + d + ' ')) return 'promo';
    return 'other';
  }

  // From "A & B vs C vs D" pull out everyone the wrestler faced.
  function opponents(title, name) {
    let t = String(title || '');
    // Cut show names off the ends: "XYZ Wrestling: A vs B | Full Match" -> "A vs B"
    t = t.replace(/\(.*?\)|\[.*?\]/g, ' ');
    const parts = t.split(VS);
    if (parts.length < 2) return [];
    parts[0] = parts[0].split(/[:|–—]| - /).pop();
    parts[parts.length - 1] = parts[parts.length - 1].split(/[:|–—!]| - |\b(?:full match|rematch|highlights|match|part \d+|for the|in|at|live)\b/i)[0];
    const mine = parts.findIndex(p => mentions(p, name));
    if (mine < 0) return [];
    const out = [];
    parts.forEach((p, i) => {
      if (i === mine) return;
      p.split(/\s*(?:&|,|\band\b|\bw\/)\s*/i).forEach(x => {
        const c = x.replace(/[^\p{L}\p{N} .'\-]/gu, '').replace(/\s+/g, ' ').trim();
        if (c && c.length <= 40 && !mentions(c, name)) out.push(c);
      });
    });
    return out;
  }

  // Turn raw YouTube items into the wrestler's record. hidden = ids the user said are not them.
  function build(name, videos, hidden) {
    const hide = new Set(hidden || []);
    const seen = new Set();
    const list = [];
    for (const v of videos || []) {
      if (!v || !v.id || seen.has(v.id) || hide.has(v.id)) continue;
      if (!mentions(v.title, name) && !mentions(v.description, name)) continue;
      seen.add(v.id);
      list.push({ ...v, kind: kind(v) });
    }
    list.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    // Same match filmed or posted more than once (other camera angles, re-uploads):
    // same opponents and posted within 7 days, or no opponents found and posted the same day.
    const DAY = 864e5, mains = [];
    for (const v of list.slice().sort((a, b) => String(a.date).localeCompare(String(b.date)))) {
      if (v.kind !== 'match') continue;
      const opp = opponents(v.title, name).map(norm).sort().join('|');
      const t = Date.parse(v.date) || 0;
      const twin = mains.find(m => m._opp === opp && (opp ? Math.abs(m._t - t) <= 7 * DAY : m.date === v.date && !!v.date));
      if (twin) { v.dupOf = twin.id; twin.angles.push(v.id); }
      else { v._opp = opp; v._t = t; v.angles = []; mains.push(v); }
    }
    list.forEach(v => { delete v._opp; delete v._t; });
    const count = k => list.filter(v => v.kind === k && !v.dupOf).length;
    const tally = (arr) => {
      const m = new Map();
      arr.forEach(x => { const k = norm(x); if (!k) return; const e = m.get(k) || { name: x, n: 0 }; e.n++; m.set(k, e); });
      return [...m.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
    };
    const matches = list.filter(v => v.kind === 'match' && !v.dupOf);
    const years = {};
    matches.forEach(v => { const y = String(v.date || '').slice(0, 4); if (y) years[y] = (years[y] || 0) + 1; });
    const dates = list.map(v => v.date).filter(Boolean).sort();
    return {
      name, videos: list,
      matches: count('match'), promos: count('promo'), other: count('other'),
      views: list.reduce((s, v) => s + (Number(v.views) || 0), 0),
      opponents: tally(matches.flatMap(v => opponents(v.title, name))),
      channels: tally(list.map(v => v.channel || '')),
      years: Object.keys(years).sort().map(y => ({ year: y, n: years[y] })),
      first: dates[0] || '', last: dates[dates.length - 1] || '',
    };
  }

  // What we ask YouTube. Each search costs 100 of the 10,000 free daily points.
  function queries(name) {
    const q = '"' + String(name).trim() + '"';
    return [q + ' wrestling match', q + ' promo', q + ' wrestling'];
  }

  // Links to places that list matches but cannot be read from a phone app.
  function elsewhere(name) {
    const e = encodeURIComponent(String(name).trim());
    const q = s => 'https://www.google.com/search?q=' + encodeURIComponent(s);
    return [
      { label: 'Cagematch (match database)', url: 'https://www.cagematch.net/?id=2&view=workers&search=' + e },
      { label: 'Cagematch on Google', url: q('site:cagematch.net "' + name + '"') },
      { label: 'All match results on Google', url: q('"' + name + '" wrestling results') },
      { label: 'YouTube search', url: 'https://www.youtube.com/results?search_query=' + encodeURIComponent('"' + name + '" wrestling') },
      { label: 'Instagram', url: q('site:instagram.com "' + name + '" wrestler') },
      { label: 'X / Twitter', url: q('site:x.com "' + name + '" wrestling') },
    ];
  }

  // YouTube durations look like PT1H2M3S.
  function seconds(iso) {
    const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(iso || '');
    return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0;
  }
  function clock(s) {
    if (!s) return '';
    const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0');
    return h ? h + ':' + String(m).padStart(2, '0') + ':' + x : m + ':' + x;
  }
  function short(n) {
    n = Number(n) || 0;
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e4 ? 0 : 1) + 'K';
    return String(n);
  }

  const api = { norm, mentions, kind, opponents, build, queries, elsewhere, seconds, clock, short };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.WF = api;
})(typeof window !== 'undefined' ? window : globalThis);
