'use strict';
// ============================================================
// Where the board and the tower touch: Tower Relay, The Wobble
// and the five boss tricks (ideas worked out together with ChatGPT)
// ============================================================

// ---------- Tower Relay: match 3 different cats in a row, they attack together ----------
function relayMatch(k) {
  if (S.over) return;
  if (S.relay.includes(k)) S.relay = [k]; else S.relay.push(k);
  if (S.relay.length < 3) return;
  const three = S.relay; S.relay = []; S.relayDone = three; S.relayT = 1;
  for (let v = 0; v < 2; v++) S.later.push({ t: .4 + v * .28, fn: () => {
    if (S.over) return;
    if (!v) { float(0, 0, 'Tower Relay!', '#ffd84a', 1.3); sfx('giant'); S.shake = Math.max(S.shake, .15); }
    S.tower.forEach((c, i) => { if (three.includes(c.k)) { fire(c, i, 2); c.bump = .4; c.en = 1; } });
  } });
}

// ---------- The Wobble: a pest hit tips the tower, a match on the glowing side pushes it back ----------
const tipHalf = x => S.tip.from > 0 ? x >= 4 : x <= 2;
function tipMatch(gp) {
  if (!S.tip || S.tip.t < .25 || !gp.cells.some(([x]) => tipHalf(x))) return;
  const side = S.tip.from; S.tip = null; S.shake = .2; sfx('giant');
  float(0, 0, 'Counterattack!', '#ffd84a', 1.1);
  S.fx.push({ type: 'swipe', side, t: 0, life: .3 }, { type: 'puff', x: side * 90, y: 20, t: 0, life: .35, big: 1 });
  for (const p of alive()) if (p.side === side) { hurt(p, 170 * powMul(), 1); push(p, 70); }
}
function stepTip(dt) {
  const T = S.tip; T.t += dt; const back = T.moves >= 2 || T.t > 8;
  T.a += ((back ? 0 : -T.from) - T.a) * Math.min(1, dt * 6);
  if (back && Math.abs(T.a) < .04) S.tip = null;       // it always steadies itself, no extra damage
}

// ---------- boss tricks ----------
// each one warns you first, starts on your next move, and ends after a few moves or when you counter it
const TRICKS = {
  loot:   { moves: 2, warn: 'Match by a bag to save your cats!',    won: 'Loot saved!' },
  jaw:    { moves: 2, warn: 'Match by an end of the row!',          won: 'He let go!' },
  magnet: { moves: 2, warn: 'Match across both magnets!',           won: 'Short circuit!' },
  suck:   { moves: 3, warn: 'Match in the windy part to clog it!',  won: 'Clogged!' },
  spook:  { moves: 2, warn: '',                                     won: 'Cucumber got spooked!' },
};
const magnetOn = x => !!(S.trick && S.trick.on && S.trick.type === 'magnet' && S.trick.cols.includes(x));
const locked = () => { const out = []; eachPiece((p, x, y) => { if (S.trick && S.trick.ids && S.trick.ids.includes(p.id)) out.push({ p, x, y }); }); return out; };

function startTrick(type) {
  const T = { type, on: false, moves: 0, t: 0, shifts: 0 }, cats = [];
  eachPiece((p, x, y) => { if (p.kind === 'cat' && still(p) && !p.bubble) cats.push({ p, x, y }); });
  if (type === 'loot') T.ids = shuffled(cats.filter(c => c.y > 0 && c.y < N - 1)).slice(0, 3).map(c => c.p.id);
  if (type === 'jaw') { const y = pick([2, 3, 4]); T.ids = cats.filter(c => c.y === y).map(c => c.p.id); }
  if (type === 'magnet') { const x = pick([1, 2, 3, 4]); T.cols = [x, x + 1]; }
  if (type === 'suck') { T.side = pick([-1, 1]); T.rows = [2, 3, 4]; }
  if (type === 'spook') T.k = pick(S.team);
  if (T.ids && T.ids.length < 2) return;
  S.trick = T; sfx('wave');
  float(0, 0, TRICKS[type].warn || 'Match ' + CATS[T.k].name + ' to scare it off!', '#ffe08a', 2.4);
}
function trickMove() {                       // called on each of the player's moves
  const T = S.trick;
  if (!T.on) {
    T.on = true; T.t = 0; sfx('slam');
    if (T.ids) for (const l of locked()) if (!l.p.pop) l.p.lock = T.type;
    if (T.type === 'spook') for (const c of S.tower) if (c.k === T.k) c.en = 0;
    return;
  }
  T.moves++;
  if (T.type === 'suck') T.shift = true;
  else if (T.moves >= TRICKS[T.type].moves) endTrick(false);
}
function trickMatch(gp) {                    // did this match counter the trick?
  const T = S.trick; if (!T) return;
  let won = false;
  if (T.ids) {
    let ls = locked(); if (T.type === 'jaw') { ls.sort((a, b) => a.x - b.x); ls = [ls[0], ls[ls.length - 1]].filter(Boolean); }
    won = gp.cells.some(([x, y]) => ls.some(l => Math.abs(l.x - x) + Math.abs(l.y - y) <= 1));
  } else if (T.type === 'magnet') won = T.cols.every(c => gp.cells.some(([x]) => x === c));
  else if (T.type === 'suck') won = gp.cells.some(([x, y]) => inCone(x, y));
  else won = gp.k === T.k;
  if (won) endTrick(true);
}
const inCone = (x, y) => S.trick.rows.includes(y) && (S.trick.side > 0 ? x >= 4 : x <= 2);
function endTrick(won) {
  const T = S.trick; if (!T) return; S.trick = null;
  eachPiece(p => { if (p.lock) { p.lock = null; p.squash = .2; } });
  if (!won) return;
  float(0, 0, TRICKS[T.type].won, '#a6e84a', 1.3); sfx('gain');
  if (S.boss) { hurt(S.boss, 260 * powMul(), 1); if (S.boss) { S.boss.stun = 1.6; S.boss.flash = .2; } }   // the boss pays for it
}
function stepTrick(dt) {
  const T = S.trick; if (!T) return;
  T.t += dt;
  if (T.on && T.shift && !S.swaps.length && !S.later.length && T.rows.every(y => S.grid[y].every((p, x) => S.hole[y][x] || still(p)))) {
    T.shift = false; T.shifts++; S.combo = 0; sfx('wave');
    for (const y of T.rows) {
      const xs = []; for (let x = 0; x < N; x++) if (!S.hole[y][x]) xs.push(x);
      const old = xs.map(x => S.grid[y][x]), n = xs.length;
      xs.forEach((x, i) => { const p = old[(i - T.side + n) % n]; S.grid[y][x] = p; p.ox = -T.side; });
    }
    if (T.shifts >= TRICKS.suck.moves) { endTrick(false); return; }
  }
  if (T.t > (T.on ? 16 : 9)) { if (T.on) endTrick(false); else trickMove(); }     // never hangs around if you stop to think
}

// ---------- drawing on the board ----------
function drawTricks() {
  const cs = L.cell, pulse = .5 + Math.sin(S.t * 7) * .25;
  if (S.tip && S.tip.moves < 2) {            // glow on the side that steadies the tower
    const w = cs * 3, x = S.tip.from > 0 ? L.bx + cs * 4 : L.bx;
    g.globalAlpha = pulse + .2; g.lineWidth = 6; g.strokeStyle = '#ffd84a'; g.beginPath(); g.roundRect(x + 1, L.by + 1, w - 2, cs * N - 2, 12); g.stroke(); g.globalAlpha = 1;
  }
  const T = S.trick; if (!T) return;
  const edge = (x, y, w, h, col) => { g.globalAlpha = T.on ? .95 : pulse; g.lineWidth = 4; g.strokeStyle = col; g.beginPath(); g.roundRect(x, y, w, h, 12); g.stroke(); g.globalAlpha = 1; };
  if (T.ids) {
    const ls = locked();
    for (const { p, x, y } of ls) {
      const cx = L.bx + (x + p.ox + .5) * cs, cy = L.by + (y + p.oy + .5) * cs;
      if (p.lock) { g.globalAlpha = .55; box(cx - cs * .46, cy - cs * .46, cs * .92, cs * .92, cs * .26, '#1b2d47'); g.globalAlpha = 1; }
      if (T.type === 'loot') { g.globalAlpha = p.lock ? 1 : pulse + .2; sprC('p_trash', cx + (p.lock ? 0 : cs * .22), cy + (p.lock ? 0 : cs * .2), cs * (p.lock ? .8 : .5)); g.globalAlpha = 1; }
      else edge(cx - cs * .45, cy - cs * .45, cs * .9, cs * .9, '#ff605b');
    }
    if (T.type === 'jaw' && ls.length) { ls.sort((a, b) => a.x - b.x); for (const l of [ls[0], ls[ls.length - 1]]) { const c = cellPos(l.x, l.y + l.p.oy); sprC('warn', c.x, c.y, cs * (.42 + pulse * .12)); } }
  } else if (T.type === 'magnet') {
    edge(L.bx + T.cols[0] * cs, L.by, cs * 2, cs * N, '#ff605b');
    for (const x of T.cols) for (let i = 0; i < 4; i++) { const y = L.by + cs * N - ((S.t * (T.on ? 90 : 30) + i * cs * N / 4) % (cs * N)), c = L.bx + (x + .5) * cs; g.globalAlpha = .6; g.fillStyle = '#fff'; g.beginPath(); g.moveTo(c, y - 8); g.lineTo(c + 9, y + 5); g.lineTo(c - 9, y + 5); g.fill(); g.globalAlpha = 1; }
  } else if (T.type === 'suck') {
    const x = T.side > 0 ? L.bx + cs * 4 : L.bx; edge(x, L.by + cs * 2, cs * 3, cs * 3, '#8fe0ff');
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineCap = 'round';
    for (let i = 0; i < 6; i++) { const q = (S.t * (T.on ? 1.5 : .6) + i / 6) % 1, lx = T.side > 0 ? x + q * cs * 3 : x + (1 - q) * cs * 3, ly = L.by + cs * (2.3 + i * .48); g.globalAlpha = Math.sin(q * Math.PI) * .7; g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx - T.side * 20, ly); g.stroke(); }
    g.globalAlpha = 1;
  }
}
