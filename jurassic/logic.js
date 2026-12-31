// Jurassic Snack Attack - board rules (test v1). No drawing here, so tests can run it in Node.
// Every rule that Brian has not confirmed is a setting in LEVEL or DINOS, so it can change without a rewrite.
(function (root) {
  'use strict';

  // A dinosaur is a picture cut into tiles. parts[i] = where tile i sits inside the skeleton.
  const DINOS = {
    compy: { name: 'Compsognathus', short: 'Compy', w: 3, h: 1, meat: 2, parts: [[0, 0], [1, 0], [2, 0]] },
    trike: { name: 'Triceratops', short: 'Trike', w: 3, h: 2, meat: 6, parts: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]] }
  };

  const LEVEL = {
    W: 6, H: 7,
    dig: [['trike', 1], ['compy', 2]], // what is buried in the board
    goal: 10,                          // meat needed to feed the family
    holes: 2,                          // open spaces in slide mode
    scramble: { slide: 60, rows: 12 }, // random moves used to bury the bones
    limit: { slide: [1.6, 12], rows: [2.5, 6] } // moves allowed = (moves the undo needs) x a + b
  };

  function rng(seed) {
    let s = (seed >>> 0) || 1;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }

  let nextId = 1;
  const dirt = () => ({ t: 'dirt', id: nextId++ });
  const hole = () => ({ t: 'hole', id: nextId++ });
  const at = (b, x, y) => b.cells[y * b.W + x];
  const put = (b, x, y, c) => { b.cells[y * b.W + x] = c; };
  const clone = (b) => JSON.parse(JSON.stringify(b));

  // ---- moves ---------------------------------------------------------------
  // slide: {k:'s', from:[x,y], to:[x,y]}  the tile at from moves into the hole at to
  // rows:  {k:'r', axis:'row'|'col', i, d:+1|-1}  the whole row or column shifts one step and wraps
  function legalMoves(b) {
    const out = [];
    if (b.mode === 'slide') {
      for (let y = 0; y < b.H; y++) for (let x = 0; x < b.W; x++) {
        if (at(b, x, y).t !== 'hole') continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const fx = x + dx, fy = y + dy;
          if (fx < 0 || fy < 0 || fx >= b.W || fy >= b.H) continue;
          if (at(b, fx, fy).t === 'hole') continue;
          out.push({ k: 's', from: [fx, fy], to: [x, y] });
        }
      }
    } else {
      for (let i = 0; i < b.H; i++) for (const d of [1, -1]) out.push({ k: 'r', axis: 'row', i, d });
      for (let i = 0; i < b.W; i++) for (const d of [1, -1]) out.push({ k: 'r', axis: 'col', i, d });
    }
    return out;
  }

  const inverse = (m) => m.k === 's' ? { k: 's', from: m.to.slice(), to: m.from.slice() } : { k: 'r', axis: m.axis, i: m.i, d: -m.d };
  const sameMove = (a, b) => a && b && JSON.stringify(a) === JSON.stringify(b);

  function isLegal(b, m) {
    if (m.k === 's') {
      if (b.mode !== 'slide') return false;
      const [fx, fy] = m.from, [tx, ty] = m.to;
      if (Math.abs(fx - tx) + Math.abs(fy - ty) !== 1) return false;
      if ([fx, tx].some((v) => v < 0 || v >= b.W) || [fy, ty].some((v) => v < 0 || v >= b.H)) return false;
      return at(b, tx, ty).t === 'hole' && at(b, fx, fy).t !== 'hole';
    }
    if (b.mode !== 'rows') return false;
    const n = m.axis === 'row' ? b.H : b.W;
    return m.i >= 0 && m.i < n && (m.d === 1 || m.d === -1);
  }

  // Applies a move. Returns tile motions [{id, from:[x,y], to:[x,y]}] for the animation.
  function applyMove(b, m) {
    const moved = [];
    if (m.k === 's') {
      const [fx, fy] = m.from, [tx, ty] = m.to;
      const c = at(b, fx, fy), h = at(b, tx, ty);
      put(b, tx, ty, c); put(b, fx, fy, h);
      moved.push({ id: c.id, from: [fx, fy], to: [tx, ty] });
    } else if (m.axis === 'row') {
      const y = m.i, row = [];
      for (let x = 0; x < b.W; x++) row.push(at(b, x, y));
      for (let x = 0; x < b.W; x++) {
        const nx = (x + m.d + b.W) % b.W;
        put(b, nx, y, row[x]);
        moved.push({ id: row[x].id, from: [nx - m.d, y], to: [nx, y] });
      }
    } else {
      const x = m.i, col = [];
      for (let y = 0; y < b.H; y++) col.push(at(b, x, y));
      for (let y = 0; y < b.H; y++) {
        const ny = (y + m.d + b.H) % b.H;
        put(b, x, ny, col[y]);
        moved.push({ id: col[y].id, from: [x, ny - m.d], to: [x, ny] });
      }
    }
    return moved;
  }

  // ---- skeletons -----------------------------------------------------------
  // A skeleton is complete when every part of one dinosaur sits in its place relative to the others.
  // Parts of two buried copies of the same dinosaur are interchangeable.
  function findMatches(b) {
    const used = new Set(), found = [];
    for (const key of Object.keys(DINOS)) {
      const d = DINOS[key];
      for (let y = 0; y + d.h <= b.H; y++) for (let x = 0; x + d.w <= b.W; x++) {
        const cells = d.parts.map(([px, py]) => [x + px, y + py]);
        const ok = cells.every(([cx, cy], i) => {
          const c = at(b, cx, cy);
          return c.t === 'bone' && c.dino === key && c.part === i && !used.has(cy * b.W + cx);
        });
        if (ok) { cells.forEach(([cx, cy]) => used.add(cy * b.W + cx)); found.push({ dino: key, x, y, cells, meat: d.meat }); }
      }
    }
    return found;
  }

  // Completed skeletons leave the board (their cells become dirt) and give their meat.
  function resolve(b) {
    const found = findMatches(b);
    for (const f of found) {
      for (const [x, y] of f.cells) put(b, x, y, dirt());
      b.meat += f.meat;
      b.built.push(f.dino);
    }
    return found;
  }

  function bonesLeft(b) { return b.cells.filter((c) => c.t === 'bone').length; }

  // ---- making a board -------------------------------------------------------
  // Bury the skeletons whole, then scramble with random legal moves. Undoing the scramble always
  // solves it, so every board is winnable; the check below replays that undo with the real rules.
  function newBoard(mode, seed, level) {
    const L = level || LEVEL, r = rng(seed);
    for (let attempt = 0; attempt < 200; attempt++) {
      const b = { W: L.W, H: L.H, mode, seed, cells: [], meat: 0, goal: L.goal, moves: 0, built: [] };
      for (let i = 0; i < L.W * L.H; i++) b.cells.push(dirt());
      const occupied = new Set();
      let placed = true;
      for (const [key, count] of L.dig) for (let n = 0; n < count && placed; n++) {
        const d = DINOS[key];
        let ok = false;
        for (let t = 0; t < 100 && !ok; t++) {
          const x = Math.floor(r() * (L.W - d.w + 1)), y = Math.floor(r() * (L.H - d.h + 1));
          const cells = d.parts.map(([px, py]) => (y + py) * L.W + x + px);
          if (cells.some((c) => occupied.has(c))) continue;
          cells.forEach((c, i) => { occupied.add(c); b.cells[c] = { t: 'bone', dino: key, part: i, id: nextId++ }; });
          ok = true;
        }
        placed = ok;
      }
      if (!placed) continue;
      if (mode === 'slide') {
        const free = b.cells.map((c, i) => c.t === 'dirt' ? i : -1).filter((i) => i >= 0);
        for (let h = 0; h < L.holes; h++) b.cells[free.splice(Math.floor(r() * free.length), 1)[0]] = hole();
      }
      const path = [];
      const target = L.scramble[mode];
      let guard = 0;
      while ((path.length < target || findMatches(b).length) && guard++ < target * 6) {
        const opts = legalMoves(b).filter((m) => !sameMove(m, path.length && inverse(path[path.length - 1])));
        const m = opts[Math.floor(r() * opts.length)];
        applyMove(b, m); path.push(m);
      }
      if (findMatches(b).length) continue;
      const [a, plus] = L.limit[mode];
      b.solution = path.slice().reverse().map(inverse);
      b.limit = 1e9;
      const need = replayWins(b);
      if (!need || need < target * 0.5 || need > target * 1.5) continue; // keep digs of a similar length
      b.limit = Math.ceil(need * a + plus);
      return b;
    }
    throw new Error('Could not make a board');
  }

  function replayWins(b) {
    const t = clone(b);
    for (const m of t.solution) {
      if (!isLegal(t, m)) return false;
      applyMove(t, m); t.moves++; resolve(t);
      if (t.meat >= t.goal) return t.moves <= t.limit ? t.moves : 0;
    }
    return false;
  }

  // One player move: checks it, applies it, clears finished skeletons, says how the game stands.
  function play(b, m) {
    if (b.over || !isLegal(b, m)) return null;
    const moved = applyMove(b, m);
    b.moves++;
    if (b.solution && sameMove(b.solution[0], m)) b.solution.shift(); else b.solution = null;
    const found = resolve(b);
    if (b.meat >= b.goal) b.over = 'won';
    else if (b.moves >= b.limit) b.over = 'lost';
    return { moved, found };
  }

  // after loading a saved board, keep new tile ids above the saved ones
  function syncIds(b) { for (const c of b.cells) if (c.id >= nextId) nextId = c.id + 1; }

  const api = { syncIds, DINOS, LEVEL, rng, newBoard, legalMoves, isLegal, applyMove, findMatches, resolve, play, replayWins, inverse, bonesLeft, at, clone };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.JSA = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
