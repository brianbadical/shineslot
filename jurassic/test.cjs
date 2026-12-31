// node test.cjs  - checks the board rules of Jurassic Snack Attack test v1
const J = require('./logic.js');
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL', msg); } };
const count = (b) => { const o = {}; for (const c of b.cells) { const k = c.t === 'bone' ? c.dino + c.part : c.t; o[k] = (o[k] || 0) + 1; } return JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]])); };

for (const mode of ['slide', 'rows']) {
  for (let seed = 1; seed <= 300; seed++) {
    const b = J.newBoard(mode, seed);
    ok(J.findMatches(b).length === 0, `${mode} ${seed} starts with a finished skeleton`);
    ok(J.replayWins(b), `${mode} ${seed} solution does not win in the move limit`);
    ok(J.bonesLeft(b) === 12, `${mode} ${seed} bone count ${J.bonesLeft(b)}`);
    ok(b.cells.filter((c) => c.t === 'hole').length === (mode === 'slide' ? 2 : 0), `${mode} ${seed} holes`);
    // random play keeps the tiles the same (until a skeleton is finished)
    const t = J.clone(b), before = count(t), r = J.rng(seed * 7);
    for (let i = 0; i < 50; i++) { const ms = J.legalMoves(t); J.applyMove(t, ms[Math.floor(r() * ms.length)]); }
    ok(count(t) === before, `${mode} ${seed} tiles changed by moves`);
    // play() with the solution wins and reports it
    const p = J.clone(b);
    let res;
    while (!p.over && p.solution && p.solution.length) res = J.play(p, p.solution[0]);
    ok(p.over === 'won' && p.meat >= 10, `${mode} ${seed} play() with solution ends ${p.over}`);
  }
}

// illegal moves are refused
const s = J.newBoard('slide', 5);
ok(J.play(s, { k: 'r', axis: 'row', i: 0, d: 1 }) === null, 'row move refused in slide mode');
ok(J.play(s, { k: 's', from: [0, 0], to: [5, 6] }) === null, 'far slide refused');

// a hand-placed trike is found, a wrong order is not
const b = { W: 6, H: 7, mode: 'rows', cells: [], meat: 0, built: [] };
for (let i = 0; i < 42; i++) b.cells.push({ t: 'dirt', id: i });
J.DINOS.trike.parts.forEach(([x, y], i) => { b.cells[(y + 2) * 6 + x + 1] = { t: 'bone', dino: 'trike', part: i, id: 100 + i }; });
ok(J.findMatches(b).length === 1 && J.findMatches(b)[0].dino === 'trike', 'trike found');
const swap = b.cells[2 * 6 + 1]; b.cells[2 * 6 + 1] = b.cells[2 * 6 + 2]; b.cells[2 * 6 + 2] = swap;
ok(J.findMatches(b).length === 0, 'swapped trike not found');
// two compies sharing parts: one complete set is found once
const c = { W: 6, H: 7, mode: 'rows', cells: [], meat: 0, built: [] };
for (let i = 0; i < 42; i++) c.cells.push({ t: 'dirt', id: i });
[0, 1, 2].forEach((p) => { c.cells[p] = { t: 'bone', dino: 'compy', part: p, id: 200 + p }; c.cells[6 + p + 3] = { t: 'bone', dino: 'compy', part: p, id: 300 + p }; });
ok(J.findMatches(c).length === 2, 'two compies found');
J.resolve(c); ok(c.meat === 4 && J.bonesLeft(c) === 0, 'resolve gives meat and clears bones');

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
