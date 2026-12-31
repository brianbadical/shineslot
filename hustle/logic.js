// Hustle Ledger: rules (no screen code). Every side income in one place, monthly totals. 2026-12-31, App Idea Lab.
(function (root) {
  const LANES = ['eBay', 'Etsy', 'Card shows', 'Freelance', 'YouTube / Twitch', 'Other'];
  const month = d => String(d).slice(0, 7);
  // entries: { id, date 'YYYY-MM-DD', lane, kind 'in' | 'out', amount, note }
  function summary(entries, m) {
    const mine = entries.filter(e => !m || month(e.date) === m), lanes = {};
    for (const e of mine) { const l = lanes[e.lane] || (lanes[e.lane] = { lane: e.lane, in: 0, out: 0 }); l[e.kind === 'out' ? 'out' : 'in'] += Number(e.amount) || 0; }
    const rows = Object.values(lanes).map(l => ({ ...l, net: round(l.in - l.out) })).sort((a, b) => b.net - a.net);
    const tin = round(rows.reduce((t, r) => t + r.in, 0)), tout = round(rows.reduce((t, r) => t + r.out, 0));
    return { rows, in: tin, out: tout, net: round(tin - tout), best: rows.find(r => r.net > 0) || null, count: mine.length };
  }
  // Net by month, oldest first, for the last n months up to `to` ('YYYY-MM').
  function months(entries, to, n = 6) {
    const [y, m] = to.split('-').map(Number), out = [];
    for (let i = n - 1; i >= 0; i--) { const d = new Date(y, m - 1 - i, 1), k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); out.push({ month: k, net: summary(entries, k).net }); }
    return out;
  }
  const setAside = (net, pct) => net > 0 ? round(net * (Number(pct) || 0) / 100) : 0;
  const round = n => Math.round(n * 100) / 100;
  function csv(entries) {
    const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    return [['Date', 'Lane', 'Type', 'Amount', 'Note'].join(',')].concat(entries.slice().sort((a, b) => a.date.localeCompare(b.date)).map(e => [e.date, q(e.lane), e.kind === 'out' ? 'Expense' : 'Income', (e.kind === 'out' ? -1 : 1) * e.amount, q(e.note)].join(','))).join('\n');
  }
  const api = { LANES, month, summary, months, setAside, csv };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HL = api;
})(this);
