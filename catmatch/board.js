'use strict';
// ============================================================
// The match-3 board. Every column runs on its own, so you can keep
// matching while other pieces are still falling.
// Piece: { id, kind:'cat'|'power'|'crate'|'fish', k (cat id), sp (power), hp, bubble,
//          ox, oy (offset from its square, in squares), v (fall speed), pop (seconds left), swap }
// ============================================================
const N = 7;
const POWER_COL = { yarn: '#ff5689', nip: '#a6e84a', paw: '#ffd34d' };
const POP = .17;                     // seconds a tile takes to squeeze and burst
const POWER_IMG = { yarn: 'fx_yarn', nip: 'nip', paw: 'tf_paw' };
const MAX_JUNK = 14;                 // thrown trash never fills the board past this
let uid = 1;

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const shuffled = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; } return a; };

function piece(kind, o) { return Object.assign({ id: uid++, kind, k: null, sp: null, hp: 1, bubble: false, ox: 0, oy: 0, v: 0, pop: 0, swap: null, born: 0, squash: 0 }, o); }
const newCat = () => piece('cat', { k: pick(S.team) });
const still = p => p && !p.ox && !p.oy && !p.pop && !p.swap;
const open = (x, y) => x >= 0 && y >= 0 && x < N && y < N && !S.hole[y][x];
const canSwap = p => still(p) && p.kind !== 'crate' && !p.bubble && !p.lock;
function eachPiece(fn) { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const p = S.grid[y][x]; if (p) fn(p, x, y); } }
function locate(id) { let r = null; eachPiece((p, x, y) => { if (p.id === id) r = { p, x, y }; }); return r; }
function countKind(kind) { let n = 0; eachPiece(p => { if (p.kind === kind && !p.pop) n++; }); return n; }

function setupBoard(lv) {
  const shape = SHAPES[lv.shape || 'full'];
  S.hole = shape.map(r => [...r].map(c => c === '#'));
  S.mud = Array.from({ length: N }, () => Array(N).fill(0));
  S.grid = Array.from({ length: N }, () => Array(N).fill(null));
  S.swaps = []; S.later = []; S.combo = 0; S.calm = 0; S.idleT = 0; S.hint = null; S.sel = null; S.fishMade = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (S.hole[y][x]) continue;
    let p, tries = 0;
    do p = newCat(); while (tries++ < 40 && ((x > 1 && sameCat(p, S.grid[y][x - 1]) && sameCat(p, S.grid[y][x - 2])) || (y > 1 && sameCat(p, S.grid[y - 1][x]) && sameCat(p, S.grid[y - 2][x]))));
    S.grid[y][x] = p;
  }
  // mirrored spots look designed, not random
  const spots = (rows) => {
    const out = [];
    for (const [x, y] of shuffled(rows.flatMap(y => [0, 1, 2, 3].map(x => [x, y])))) { if (open(x, y)) out.push([x, y]); if (x !== 3 && open(6 - x, y)) out.push([6 - x, y]); }
    return out;
  };
  for (const [x, y] of spots([4, 5, 6, 3]).slice(0, lv.crates || 0)) S.grid[y][x] = piece('crate', { hp: lv.strong ? 2 : 1, img: 'crate' });
  for (const [x, y] of spots([1, 2, 3, 4, 5]).slice(0, lv.puddles || 0)) S.mud[y][x] = 1;
  let b = lv.bubbles || 0;
  for (const [x, y] of spots([1, 2, 3, 4, 5, 6])) if (b > 0 && S.grid[y][x].kind === 'cat') { S.grid[y][x].bubble = true; b--; }
  if (lv.goal.fish) for (const x of shuffled([1, 2, 3, 4, 5]).slice(0, Math.min(2, lv.goal.fish))) if (open(x, 0)) { S.grid[0][x] = piece('fish'); S.fishMade++; }
  const gifts = { yarn: ['yarn'], nip: ['nip'], paw: ['paw'], combo: ['yarn', 'nip'] }[lv.gift] || [];
  gifts.forEach((sp, i) => { S.grid[3][2 + i + (gifts.length === 1 ? 1 : 0)] = piece('power', { sp }); });
  S.trick = null; S.moves = 0; S.relay = []; S.tip = null;
  if (!findMove()) mixBoard();
}
const sameCat = (a, b) => a && b && a.kind === 'cat' && b.kind === 'cat' && a.k === b.k;

// ---------- finding matches ----------
function findGroups() {
  const ok = (x, y) => { const p = S.grid[y][x]; return p && p.kind === 'cat' && !p.lock && still(p); };
  const runs = [];
  const scan = (at) => {
    for (let i = 0; i < N; i++) for (let j = 0; j < N;) {
      const [x, y] = at(i, j); let n = 1;
      if (ok(x, y)) while (j + n < N) { const [a, b] = at(i, j + n); if (!ok(a, b) || S.grid[b][a].k !== S.grid[y][x].k) break; n++; }
      if (n >= 3) runs.push({ k: S.grid[y][x].k, dir: at === row ? 'h' : 'v', cells: Array.from({ length: n }, (_, q) => at(i, j + q)) });
      j += n;
    }
  };
  const row = (i, j) => [j, i], col = (i, j) => [i, j];
  scan(row); scan(col);
  const groups = [];
  for (const r of runs) {
    const gp = { k: r.k, set: new Set(r.cells.map(String)), len: r.cells.length, dirs: new Set([r.dir]) };
    for (const h of groups.filter(q => [...gp.set].some(k => q.set.has(k)))) {
      h.set.forEach(k => gp.set.add(k)); gp.len = Math.max(gp.len, h.len); h.dirs.forEach(d => gp.dirs.add(d));
      groups.splice(groups.indexOf(h), 1);
    }
    groups.push(gp);
  }
  for (const gp of groups) {
    gp.cells = [...gp.set].map(k => k.split(',').map(Number));
    gp.power = gp.len >= 5 ? 'paw' : gp.dirs.size > 1 ? 'nip' : gp.len === 4 ? 'yarn' : null;
  }
  return groups;
}
function allMoves() {
  const out = [];
  eachPiece((p, x, y) => {
    if (!canSwap(p)) return;
    if (p.sp) out.push({ a: [x, y], tap: true, score: 7 });
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const x2 = x + dx, y2 = y + dy; if (!open(x2, y2)) continue;
      const q = S.grid[y2][x2]; if (!canSwap(q)) continue;
      if (p.sp && q.sp) { out.push({ a: [x, y], b: [x2, y2], score: 30 }); continue; }
      if (p.sp || q.sp || (p.kind === 'cat' && q.kind === 'cat' && p.k === q.k)) continue;
      S.grid[y][x] = q; S.grid[y2][x2] = p;
      let score = 0;
      for (const gp of findGroups()) if (gp.set.has(x + ',' + y) || gp.set.has(x2 + ',' + y2)) score += gp.cells.length + (gp.power ? 4 : 0) + goalScore(gp);
      S.grid[y][x] = p; S.grid[y2][x2] = q;
      if (score) out.push({ a: [x, y], b: [x2, y2], score });
    }
  });
  return out;
}
function goalScore(gp) {                 // used by the hint and the test bot
  let s = 0; const g = S.need;
  if (g.cats > 0 && gp.k === S.goalCat) s += 4;
  for (const [x, y] of gp.cells) {
    if (g.puddles > 0 && S.mud[y][x]) s += 2;
    if (g.crates > 0) for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (open(a, b) && S.grid[b][a] && S.grid[b][a].kind === 'crate') s += 2;
    if (g.fish > 0) for (let b = y - 1; b >= 0; b--) if (S.grid[b][x] && S.grid[b][x].kind === 'fish') s += 2;
  }
  return s;
}
const findMove = () => allMoves().sort((a, b) => b.score - a.score)[0] || null;

function mixBoard() {                    // only moves the cats; crates, fish and powers stay
  const at = []; eachPiece((p, x, y) => { if (p.kind === 'cat') at.push([x, y]); });
  for (let t = 0; t < 80; t++) {
    const ps = shuffled(at.map(([x, y]) => S.grid[y][x]));
    if (t > 40) for (const p of ps) { p.k = pick(S.team); p.bubble = false; }   // stuck board: deal new cats
    at.forEach(([x, y], i) => { S.grid[y][x] = ps[i]; });
    if (!findGroups().length && findMove()) break;
  }
  eachPiece(p => { p.born = .25; });
}

// ---------- your moves ----------
function trySwap(x, y, x2, y2) {
  S.sel = null;
  if (S.over || !open(x, y) || !open(x2, y2)) return false;
  const a = S.grid[y][x], b = S.grid[y2][x2];
  if (!canSwap(a) || !canSwap(b)) { const c = canSwap(a) ? b : a; if (c && still(c)) { c.squash = .2; sfx('tap'); } return false; }
  S.hint = null; S.idleT = 0;
  startSwap(a, b, x, y, x2, y2, false); sfx('tap');
  return true;
}
function startSwap(a, b, x, y, x2, y2, back) {
  S.grid[y][x] = b; S.grid[y2][x2] = a;
  b.ox = x2 - x; b.oy = y2 - y; a.ox = x - x2; a.oy = y - y2;
  const sw = { a, b, ax: x2, ay: y2, bx: x, by: y, back };
  a.swap = b.swap = sw; S.swaps.push(sw);
}
function endSwap(sw) {
  const { a, b, ax, ay, bx, by } = sw;
  a.swap = b.swap = null;
  if (sw.back) return;
  if (a.sp || b.sp) madeMove();
  if (a.sp && b.sp) { comboPower(a, b, ax, ay, bx, by); return; }
  if (a.sp) { usePower(ax, ay, b.kind === 'cat' ? b.k : null); return; }
  if (b.sp) { usePower(bx, by, a.kind === 'cat' ? a.k : null); return; }
  const hit = findGroups().filter(gp => gp.set.has(ax + ',' + ay) || gp.set.has(bx + ',' + by));
  if (!hit.length) { startSwap(b, a, bx, by, ax, ay, true); return; }   // no match: slide back
  S.combo = 0; madeMove();
  for (const gp of hit) { popGroup(gp, gp.set.has(ax + ',' + ay) ? [ax, ay] : [bx, by]); relayMatch(gp.k); }
}
function madeMove() { S.moves++; if (S.tip) S.tip.moves++; if (S.trick) trickMove(); }
function tapPower(x, y) { if (S.over || !canSwap(S.grid[y][x])) return; S.sel = null; S.hint = null; S.idleT = 0; S.combo = 0; madeMove(); usePower(x, y, null); }
function useClaw(x, y) {
  const p = S.grid[y] && S.grid[y][x];
  if (S.claws <= 0 || !still(p) || p.kind === 'fish') return false;
  S.claws--; S.clawMode = false; S.idleT = 0; S.hint = null;
  if (p.kind === 'crate') p.hp = 1;
  hitCell(x, y, 0); sfx('slam'); const c = cellPos(x, y); spark(c.x, c.y, '#fff', 10);
  return true;
}
function useShuffle() { if (S.shuffles <= 0 || S.over || !calmBoard()) return false; S.shuffles--; mixBoard(); sfx('reroll'); S.hint = null; S.idleT = 0; return true; }

// ---------- popping ----------
function popGroup(gp, spot) {
  S.combo++; S.bestCombo = Math.max(S.bestCombo, S.combo);
  const crates = new Set();
  for (const [x, y] of gp.cells) for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (open(a, b) && S.grid[b][a] && S.grid[b][a].kind === 'crate') crates.add(a + ',' + b);
  for (const [x, y] of gp.cells) hitCell(x, y, 0);
  for (const c of crates) { const [x, y] = c.split(',').map(Number); hitCell(x, y, 0); }
  const c = cellPos(spot[0], spot[1]);
  if (gp.power) {
    S.grid[spot[1]][spot[0]].replace = piece('power', { sp: gp.power, born: .21 }); sfx('merge');
    S.rings.push({ x: spot[0], y: spot[1], r: 1.6, t: 0, col: POWER_COL[gp.power] });
    for (const [x, y] of gp.cells) { const q = cellPos(x, y); S.motes.push({ x: q.x, y: q.y, tx: c.x, ty: c.y, col: POWER_COL[gp.power], t: 0 }); }   // pieces get pulled into the new power
    if (gp.power === 'yarn') crownCat(gp.k);
  }
  trickMatch(gp); tipMatch(gp);
  S.flyers.push({ k: gp.k, x: c.x, y: c.y, t: 0, big: gp.cells.length });
  sfx(['pick', 'pick2', 'pick3'][Math.min(2, gp.cells.length - 3)], 1 + Math.min(8, S.combo - 1) * .07);
  if (S.combo >= 4) praise();
}
function hitCell(x, y, delay) {            // one hit on a square, from a match or a power
  const p = S.grid[y] && S.grid[y][x];
  if (!p || p.pop || p.kind === 'fish') return;
  if (p.kind === 'power') { usePower(x, y, null); return; }
  const c = cellPos(x, y);
  if (p.kind === 'crate') {
    if (--p.hp > 0) { p.squash = .25; sfx('thud'); return; }
    if (p.img === 'crate') count('crates', 1);
    spark(c.x, c.y, '#c98a4a', 8); sfx('thud');
  } else {
    if (p.k === S.goalCat) count('cats', 1);
    if (p.bubble) sfx('bubble');
    spark(c.x, c.y, '#fff3ca', 6);
    fillTuna(1);
  }
  p.pop = POP + (delay || 0); p.lock = null;
  if (S.mud[y][x]) { S.mud[y][x]--; count('puddles', 1); spark(c.x, c.y, '#58b7f5', 7); sfx('splash'); }
}
const dist = (x, y, a, b) => Math.hypot(x - a, y - b) * .035;
function usePower(x, y, cat) {
  const p = S.grid[y][x]; if (!p || p.pop) return;
  p.pop = .2; S.combo++; fillTuna(4);
  boom(p.sp, x, y, cat, 1);
}
function boom(sp, x, y, cat, mul) {
  const c = cellPos(x, y);
  if (S.mud[y][x]) { S.mud[y][x]--; count('puddles', 1); }
  if (sp === 'yarn') {
    for (let i = 0; i < N; i++) { hitCell(i, y, dist(x, y, i, y)); hitCell(x, i, dist(x, y, x, i)); }
    S.beams.push({ x, y, t: 0, w: 1 }); powerYarn(mul); if (mul === 1) float(c.x, c.y, 'Yarn Ball!', '#ff8fb8');
  } else if (sp === 'nip') {
    for (let b = y - 1; b <= y + 1; b++) for (let a = x - 1; a <= x + 1; a++) if (open(a, b)) hitCell(a, b, dist(x, y, a, b));
    S.rings.push({ x, y, r: 1.9, t: 0, col: '#9be36b' }); powerStampede(6, mul); if (mul === 1) float(c.x, c.y, 'Stampede!', '#9be36b');
  } else {
    const k = cat || commonCat();
    eachPiece((q, a, b) => { if (q.kind === 'cat' && q.k === k) hitCell(a, b, dist(x, y, a, b)); });
    S.rings.push({ x, y, r: 6, t: 0, col: '#ffd84a' }); powerPaw(mul); if (mul === 1) float(c.x, c.y, 'Sky Paw!', '#ffd84a');
  }
}
function commonCat() { const n = {}; eachPiece(p => { if (p.kind === 'cat' && !p.pop) n[p.k] = (n[p.k] || 0) + 1; }); return Object.keys(n).sort((a, b) => n[b] - n[a])[0]; }

// two power pieces swapped together
function comboPower(a, b, x, y, x2, y2) {
  a.pop = b.pop = .2; S.combo++; S.shake = .3; S.hold = .065; S.rings.push({ x, y, r: 5, t: 0, col: '#fff2ab' }); fillTuna(8); sfx('giant');
  const pair = [a.sp, b.sp].sort().join('+'), c = cellPos(x, y);
  const say = (t, col) => float(c.x, c.y, t, col, 1.4);
  if (pair === 'yarn+yarn' || pair === 'nip+yarn') {
    const wide = pair === 'nip+yarn' ? 1 : 0;
    for (let d = -wide; d <= wide; d++) for (let i = 0; i < N; i++) { if (open(i, y + d)) hitCell(i, y + d, dist(x, y, i, y)); if (open(x + d, i)) hitCell(x + d, i, dist(x, y, x, i)); }
    if (!wide) for (let i = 0; i < N; i++) { if (open(i, i - x + y)) hitCell(i, i - x + y, dist(x, y, i, y)); if (open(i, x + y - i)) hitCell(i, x + y - i, dist(x, y, i, y)); }
    S.beams.push({ x, y, t: 0, w: wide ? 3 : 1, star: !wide });
    powerYarn(1.6); if (wide) { powerStampede(6, 1.2); say('Yarn Stampede!', '#9be36b'); } else say('Yarn Storm!', '#ff8fb8');
  } else if (pair === 'nip+nip') {
    for (let j = y - 2; j <= y + 2; j++) for (let i = x - 2; i <= x + 2; i++) if (open(i, j)) hitCell(i, j, dist(x, y, i, j));
    S.rings.push({ x, y, r: 3.4, t: 0, col: '#9be36b' }); powerStampede(12, 1.3); say('Mega Stampede!', '#9be36b');
  } else if (pair === 'paw+paw') {
    eachPiece((p, i, j) => { if (p.kind === 'crate') p.hp = 1; if (p.kind !== 'power') hitCell(i, j, dist(x, y, i, j)); });
    S.rings.push({ x, y, r: 9, t: 0, col: '#ffd84a' }); powerPaw(3); powerStampede(8, 1); sfx('catas'); say('CATASTROPHE!', '#ffd84a');
  } else {                                 // paw + yarn or nip: every cat of one kind turns into that power
    const sp = a.sp === 'paw' ? b.sp : a.sp, k = commonCat(), ids = [];
    eachPiece(p => { if (p.kind === 'cat' && p.k === k && !p.pop) ids.push(p); });
    const chosen = shuffled(ids).slice(0, 8);
    for (const p of chosen) { p.kind = 'power'; p.sp = sp; p.k = null; p.bubble = false; p.born = .3; p.auto = true; }
    chosen.forEach((p, i) => S.later.push({ t: .4 + i * .09, fn: () => { const l = locate(p.id); if (l && !l.p.pop) { l.p.pop = .2; boom(sp, l.x, l.y, null, .45); } } }));
    say(sp === 'yarn' ? 'Yarn Party!' : 'Catnip Party!', '#ffd84a');
  }
}

// ---------- things pests do to the board ----------
function throwJunk(n, img, fromX, fromY) {
  const cats = []; eachPiece((p, x, y) => { if (p.kind === 'cat' && still(p) && !p.bubble) cats.push([x, y]); });
  const room = MAX_JUNK - countKind('crate');
  for (const [x, y] of shuffled(cats).slice(0, Math.max(0, Math.min(n, room)))) S.junk.push({ img, x, y, fx: fromX, fy: fromY, t: 0 });
}
function landJunk(j) {
  const p = S.grid[j.y][j.x];
  if (!still(p) || p.kind !== 'cat') return;
  if (j.img === 'fx_bubble') { p.bubble = true; sfx('bubble'); return; }
  S.grid[j.y][j.x] = piece('crate', { img: j.img, born: .25 }); sfx('thud');
  if (S.need.crates > 0 && j.img === 'crate') S.need.crates++;
}

// ---------- each frame ----------
const calmBoard = () => { if (S.swaps.length || S.later.length) return false; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!S.hole[y][x] && !still(S.grid[y][x])) return false; return true; };
function stepBoard(dt) {
  for (let i = S.later.length - 1; i >= 0; i--) { S.later[i].t -= dt; if (S.later[i].t <= 0) S.later.splice(i, 1)[0].fn(); }
  // move pieces
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const p = S.grid[y][x]; if (!p) continue;
    if (p.born > 0) p.born = Math.max(0, p.born - dt);
    if (p.squash > 0) p.squash = Math.max(0, p.squash - dt);
    if (p.pop > 0) { p.pop -= dt; if (p.pop <= 0) { p.pop = 0; S.grid[y][x] = p.replace || null; } continue; }
    if (p.swap) { const s = 8.5 * dt; p.ox = Math.abs(p.ox) <= s ? 0 : p.ox - Math.sign(p.ox) * s; p.oy = Math.abs(p.oy) <= s ? 0 : p.oy - Math.sign(p.oy) * s; continue; }
    if (p.ox) { const s = 7 * dt; p.ox = Math.abs(p.ox) <= s ? 0 : p.ox - Math.sign(p.ox) * s; }
    if (p.oy) { const d = -Math.sign(p.oy); p.v = Math.min(19, p.v + 60 * dt); p.oy += d * p.v * dt; if (p.oy * d >= 0) { p.oy = 0; p.v = 0; p.squash = .12; } }
  }
  for (const sw of S.swaps.filter(s => !s.a.ox && !s.a.oy && !s.b.ox && !s.b.oy)) { S.swaps.splice(S.swaps.indexOf(sw), 1); endSwap(sw); }
  for (const gp of findGroups()) popGroup(gp, gp.cells[Math.floor(gp.cells.length / 2)]);
  // gravity, one column at a time
  for (let x = 0; x < N; x++) {
    const ys = [], up = magnetOn(x); let busy = false;
    for (let y = N - 1; y >= 0; y--) if (!S.hole[y][x]) { ys.push(y); const p = S.grid[y][x]; if (p && (p.pop || p.swap)) busy = true; }
    const low = S.grid[ys[0]][x];
    if (!up && low && low.kind === 'fish' && still(low)) { low.pop = .2; count('fish', 1); const c = cellPos(x, ys[0]); float(c.x, c.y - 10, 'Yum!', '#8fe0ff'); spark(c.x, c.y, '#8fe0ff', 12); sfx('gain'); continue; }
    if (up) ys.reverse();
    if (busy || !ys.some(y => !S.grid[y][x])) continue;
    const have = ys.filter(y => S.grid[y][x]).map(y => ({ p: S.grid[y][x], y }));
    ys.forEach((y, i) => {
      if (have[i]) { const { p, y: from } = have[i]; S.grid[y][x] = p; p.oy += from - y; }
      else {
        const top = ys[ys.length - 1], o = up ? 1 : -1;
        const p = needFish(x) ? piece('fish') : newCat();
        const above = i > 0 ? S.grid[ys[i - 1]][x] : null;       // line up behind the piece in front
        const edge = top + o - y, line = above ? ys[i - 1] + above.oy + o - y : 0;
        p.oy = up ? Math.max(edge, line) : Math.min(edge, line); p.v = above ? above.v : 0;
        S.grid[y][x] = p;
      }
    });
  }
  stepTrick(dt);
  // settled board
  if (calmBoard()) {
    S.calm += dt; S.idleT += dt;
    if (S.calm > .15) S.combo = 0;
    if (S.calm > .3 && !S.checked) { S.checked = true; if (!findMove() && S.trick) endTrick(false); if (!findMove()) { mixBoard(); float(W / 2, L.by + L.cell * N / 2, 'Fresh cats!', '#fff'); sfx('reroll'); } }
    if (OPT.hint && S.idleT > 6 && !S.hint) S.hint = findMove();
  } else { S.calm = 0; S.checked = false; S.hint = null; }
}
function needFish(x) {
  if (!S.level.goal.fish || S.fishMade >= S.level.goal.fish || countKind('fish') >= 2 || x === 0 || x === N - 1) return false;
  S.fishMade++; return true;
}
