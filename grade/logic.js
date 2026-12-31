// Grade or Not: is a raw card worth sending to PSA? Plain math, no network. (2026-12-31, App Idea Lab top pick)
(function (root) {
  // Chance of each grade for how the card looks. Rough guides, the user can change them.
  const LOOKS = {
    perfect: { label: 'Looks perfect (centered, sharp corners, clean back)', p10: 0.55, p9: 0.35, p8: 0.10 },
    clean: { label: 'Clean, tiny flaws only', p10: 0.25, p9: 0.50, p8: 0.25 },
    soso: { label: 'Some whitening or off-center', p10: 0.05, p9: 0.35, p8: 0.60 },
  };
  const DEFAULTS = { fee: 25, ship: 4, sellPct: 13.25, minGain: 15 };
  const num = v => { if (v === '' || v == null) return null; const n = Number(String(v).replace(/[$,\s]/g, '')); return Number.isFinite(n) && n >= 0 ? n : null; };
  const round = n => Math.round(n * 100) / 100;
  const money = n => (n < 0 ? '-$' : '$') + Math.abs(n).toFixed(2);

  // card: { raw, v10, v9, v8, p10, p9, p8 }, costs: { fee, ship, sellPct, minGain }
  function evaluate(card, costs = {}) {
    const c = { ...DEFAULTS };
    for (const [k, v] of Object.entries(costs || {})) if (num(v) != null) c[k] = num(v);
    const raw = num(card.raw), v10 = num(card.v10);
    if (raw == null || v10 == null) return { ok: false, why: 'Need the raw price and the PSA 10 price.' };
    const v9 = num(card.v9) ?? Math.max(raw, v10 * 0.4), v8 = num(card.v8) ?? Math.max(raw * 0.9, v10 * 0.2);
    let p10 = num(card.p10) ?? 0, p9 = num(card.p9) ?? 0, p8 = num(card.p8) ?? 0;
    const sum = p10 + p9 + p8; if (sum <= 0) return { ok: false, why: 'Pick how the card looks.' };
    p10 /= sum; p9 /= sum; p8 /= sum;
    const keep = 1 - c.sellPct / 100, cost = c.fee + c.ship;
    const net = v => v * keep - cost, rawNet = raw * keep;
    const ev = p10 * net(v10) + p9 * net(v9) + p8 * net(v8), gain = ev - rawNet;
    // PSA 10 chance where grading breaks even (the rest split 9/8 in the same ratio as now).
    const rest = p9 + p8 || 1, lowNet = (p9 / rest) * net(v9) + (p8 / rest) * net(v8);
    const be = net(v10) === lowNet ? null : (rawNet - lowNet) / (net(v10) - lowNet);
    const verdict = gain >= c.minGain ? 'grade' : gain > 0 ? 'maybe' : 'sell';
    return { ok: true, verdict, gain: round(gain), ev: round(ev), rawNet: round(rawNet), if10: round(net(v10) - rawNet), if9: round(net(v9) - rawNet), if8: round(net(v8) - rawNet),
      breakEven10: be == null ? null : Math.max(0, Math.min(1, be)), used: { v9: round(v9), v8: round(v8), p10, p9, p8 }, costs: c };
  }
  const api = { evaluate, LOOKS, DEFAULTS, money, num };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GON = api;
})(this);
