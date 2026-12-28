'use strict';
// ============================================================
// Game flow, saving, sound, drawing, touch and the menus
// ============================================================
const $ = id => document.getElementById(id);
const cv = $('c'), g = cv.getContext('2d');
const IMG = {}, L = {};
let W = 390, H = 760, DPR = 1, S = null, paused = true;

// ---------- saving ----------
const SAVE_KEY = 'ctm-save', OPT_KEY = 'ctm-opt';
const freshSave = () => ({ v: 1, stars: {}, bones: 0, up: {}, team: CAT_IDS.slice(0, TEAM_SIZE), best: 0, fails: {}, skipped: {} });
let SAVE = freshSave(), OPT = { sfx: true, mus: true, shake: true, hint: true, cozy: false };
function load() {
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && s.v) SAVE = Object.assign(freshSave(), s); } catch (e) { /* no storage: play without saving */ }
  try { Object.assign(OPT, JSON.parse(localStorage.getItem(OPT_KEY)) || {}); } catch (e) { /* same */ }
  if (Q.has('all')) for (const l of LEVELS) SAVE.stars[l.n] = SAVE.stars[l.n] || 1;
}
function save() { if (S && S.sim) return; try { localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); localStorage.setItem(OPT_KEY, JSON.stringify(OPT)); } catch (e) { /* same */ } }
const beaten = n => !!(SAVE.stars[n] || SAVE.skipped[n]);
const isOpen = n => n === 1 || beaten(n - 1);
const hasCat = k => CATS[k].unlock === 0 || beaten(CATS[k].unlock);

// ---------- sound ----------
let AC = null, sfxOut, musOut; const BUF = {}, MUS = {}, lastPlay = {}; let nowMus = null, wantMus = null;
const VOL = { kill: .22, hurt: .6, level: .5, pick: .4, pick2: .5, pick3: .55, thud: .4, merge: .5, boss: .7, can: .6, fanfare: .6, lose: .6, nip: .6, power: .6, tap: .25, slam: .5, bubble: .45, splash: .45, gain: .7, yarn: .45 };
function wakeAudio() {
  if (AC) { if (AC.state !== 'running') AC.resume(); return; }
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  sfxOut = AC.createGain(); musOut = AC.createGain(); musOut.gain.value = .3;
  sfxOut.connect(AC.destination); musOut.connect(AC.destination);
  for (const k in SND) { const b = atob(SND[k]), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); AC.decodeAudioData(u.buffer, d => { BUF[k] = d; }, () => {}); }
  if (wantMus) { const m = wantMus; wantMus = null; music(m); }
}
function sfx(n, rate) {
  if (!AC || !OPT.sfx || !BUF[n] || (S && S.sim)) return;
  const t = AC.currentTime; if (t - (lastPlay[n] || 0) < .06) return; lastPlay[n] = t;
  const s = AC.createBufferSource(), v = AC.createGain(); s.buffer = BUF[n]; s.playbackRate.value = rate || 1; v.gain.value = VOL[n] || .5;
  s.connect(v); v.connect(sfxOut); s.start();
}
async function music(n) {
  if (S && S.sim) return;
  if (wantMus === n && (nowMus || !AC)) return;
  wantMus = n;
  if (nowMus) { try { nowMus.stop(); } catch (e) { /* already stopped */ } nowMus = null; }
  if (!AC || !OPT.mus || !n) return;
  try { if (!MUS[n]) MUS[n] = await AC.decodeAudioData(await (await fetch('music/' + n + '.mp3')).arrayBuffer()); } catch (e) { return; }
  if (wantMus !== n || !OPT.mus || nowMus) return;
  nowMus = AC.createBufferSource(); nowMus.buffer = MUS[n]; nowMus.loop = true; nowMus.connect(musOut); nowMus.start();
}

// ---------- starting and ending a level ----------
function newState(level, idx) {
  return {
    level, idx, t: 0, over: null, team: SAVE.team.slice(), endless: false, sim: false,
    hearts: 5, maxHearts: 5, tower: [], pests: [], shots: [], fx: [], clouds: [], runners: [], pawHits: [], flyers: [], sparks: [], beams: [], rings: [], junk: [], motes: [], say: null, hold: 0, tunaT: 0, bossWarn: null, trick: null, relay: [], relayT: 0, tip: null, moves: 0,
    wave: 0, waveT: 0, spawnT: 2, boss: null, bossCame: false, mix: YARDS[level.yard].mix,
    frenzy: 0, tuna: 0, claws: 3, shuffles: 2, clawMode: false, shake: 0, hurtT: 0, kills: 0, bones: 0, bestCombo: 0,
    need: Object.assign({ pests: 0, crates: 0, puddles: 0, fish: 0, cats: 0, boss: 0 }, level.goal), goalCat: null,
    mod: { dmg: 1, drain: 1, yarn: 1, nip: 1, paw: 1, speed: 1, slow: 1, crit: 0, tuna: 1 },
  };
}
function startLevel(n, helped) {
  const lv = LEVELS[n - 1];
  S = newState(lv, n - 1);
  S.goalCat = lv.goal.cats ? S.team[n % TEAM_SIZE] : null;
  setupBoard(lv);
  if (helped) { S.hearts = S.maxHearts = 6; S.grid[6].forEach((p, x) => { if (p && x === 3) S.grid[6][3] = piece('power', { sp: 'paw' }); }); }
  addCat(S.team[0]);
  show(null); music('yard' + lv.yard); layout();
}
function startEndless() {
  S = newState({ n: 0, yard: Math.floor(Math.random() * YARDS.length), goal: {} }, 4);
  S.endless = true; setupBoard(S.level); addCat(S.team[0]);
  show(null); music('yard' + S.level.yard); layout();
}
function endlessWave() {
  SAVE.best = Math.max(SAVE.best, S.wave + 1); S.bones += 3; save();
  if (S.wave % 5 === 0) bringBoss(YARDS[(S.level.yard + S.wave / 5 - 1) % YARDS.length].boss, .5 + S.wave * .12);
  else sfx('wave');
  if (S.sim) { pick(PERKS).fn(S.mod, S); return; }
  paused = true; const three = shuffled(PERKS).slice(0, 3);
  $('perkt').textContent = 'Wave ' + (S.wave + 1); $('perks').innerHTML = '';
  for (const p of three) {
    const b = el('button', 'perk'); b.append(pic(p.img), el('span', '', '')); b.lastChild.append(el('b', '', p.name), document.createElement('br'), p.desc);
    b.onclick = () => { p.fn(S.mod, S); sfx('perk'); show(null); }; $('perks').append(b);
  }
  show('perk');
}
function count(what, n) {
  if (!S.need[what] || S.over) return;
  S.need[what] = Math.max(0, S.need[what] - n);
  if (!S.need[what]) S.goalPop = .5;
  if (!S.endless && Object.values(S.need).every(v => v <= 0)) finish('win');
}
function finish(how) { if (S.over) return; if (how === 'win' && !S.sim) for (let i = 0; i < 3; i++) for (const c of ['#ffd34d', '#ff5689', '#8fe0ff']) spark(W * (.25 + i * .25), L.topH * .55, c, 7); endTrick(false); S.over = how; S.overT = how === 'win' ? 1.6 : 1; S.clawMode = false; }
const starsFor = s => s.hearts >= Math.min(5, s.maxHearts) ? 3 : s.hearts >= 3 ? 2 : 1;
function endScreen() {
  const win = S.over === 'win', n = S.level.n;
  music(null); sfx(win ? 'fanfare' : 'lose');
  let bones = Math.floor(S.kills / 4) + S.bones;            // you keep bones even when you lose
  $('endstars').innerHTML = '';
  if (win) {
    const st = starsFor(S), old = SAVE.stars[n] || 0;
    bones += 12 + (S.level.tag ? 8 : 0) + Math.max(0, st - old) * 6;
    if (S.team.includes('lucky')) bones = Math.ceil(bones * 1.2);
    SAVE.stars[n] = Math.max(old, st); SAVE.fails[n] = 0;
    for (let i = 0; i < 3; i++) { const p = pic('star'); if (i >= st) p.className = 'off'; $('endstars').append(p); }
    $('endt').textContent = S.level.tag === 'boss' ? YARDS[S.level.yard].name + ' cleared!' : 'Level ' + n + ' done!';
    const fresh = old ? null : CAT_IDS.find(k => CATS[k].unlock === n);
    $('endp').textContent = st === 3 ? 'Not a scratch on the box.' : 'Finish with 5 hearts for 3 stars.';
    $('newcat').hidden = !fresh;
    if (fresh) { $('newcat').innerHTML = ''; const t = el('span', '', ''); t.append(el('b', '', 'New cat: ' + CATS[fresh].name), document.createElement('br'), CATS[fresh].desc + ' Add it to your team before the next level.'); $('newcat').append(pic(fresh), t); }
  } else {
    SAVE.fails[n] = (SAVE.fails[n] || 0) + 1; $('newcat').hidden = true;
    $('endt').textContent = S.endless ? 'Wave ' + (S.wave + 1) : 'The box tipped over';
    const left = goalList(S).filter(q => q.left > 0).map(q => q.left + ' ' + q.word).join(', ');
    $('endp').textContent = S.endless ? 'Best run: wave ' + SAVE.best + '.' : 'Still to go: ' + left + '. You keep your bones.';
  }
  SAVE.bones += bones; $('endb').textContent = '+' + bones; save();
  const canNext = win && n < LEVELS.length;
  $('next').hidden = !canNext; $('again').textContent = win ? 'Play again' : 'Try again';
  $('again').className = canNext ? 'btn soft' : 'btn';
  $('skip').hidden = win || S.endless || SAVE.fails[n] < 4 || n >= LEVELS.length;
  if (win && n === LEVELS.length) $('endp').textContent = 'You cleared every yard! Endless mode is waiting.';
  show('end');
}

// ---------- goals ----------
const GOALS = {
  pests: ['mouse_w0', 'pests'], crates: ['crate', 'crates'], puddles: ['puddle', 'puddles'], fish: ['fish', 'fish'], cats: [null, 'cats'], boss: ['crown', 'boss'],
};
function goalList(s) { return Object.keys(s.level.goal).map(k => ({ k, img: k === 'cats' ? s.goalCat : k === 'boss' ? YARDS[s.level.yard].boss + '_w0' : GOALS[k][0], word: k === 'cats' ? CATS[s.goalCat].name + ' tiles' : GOALS[k][1], left: s.need[k] })); }

// ---------- small effects ----------
// one message at a time, on the seam between the yard and the board; a big message is not pushed out by a small one
function float(x, y, text, col, life) { life = life || 1; if (S.say && S.say.life > life && S.say.t < S.say.life * .6) return; S.say = { text, col, t: 0, life }; }
function spark(x, y, col, n) { if (S.sparks.length > 220) return; for (let i = 0; i < n; i++) S.sparks.push({ x, y, vx: rnd(-130, 130), vy: rnd(-210, 40), col, r: rnd(2, 4.5), t: 0, life: rnd(.3, .6) }); }
function praise() { float(0, 0, ['Purrfect!', 'Meow-velous!', 'Cat-tastic!', 'PAWSOME!'][Math.min(3, S.combo - 4)] + ' x' + S.combo, '#ffd84a', 1); }

function step(dt) {
  if (S.hold > 0 && !S.sim) { S.hold -= dt; return; }          // tiny freeze that makes big combos land
  if (S.over) { S.overT -= dt; if (S.overT <= 0 && !S.shown) { S.shown = true; if (!S.sim) endScreen(); } for (const f of S.fx) f.t += dt; S.fx = S.fx.filter(f => f.t < f.life); }
  else stepBattle(dt);
  stepBoard(dt);
  for (const k of ['shake', 'hurtT', 'tunaT', 'relayT']) S[k] = Math.max(0, S[k] - dt);
  S.goalPop = Math.max(0, (S.goalPop || 0) - dt);
  for (const f of S.flyers) { f.t += dt / .3; if (f.t >= 1 && !S.over) addCat(f.k); }
  S.flyers = S.flyers.filter(f => f.t < 1);
  for (const j of S.junk) { j.t += dt * 1.7; if (j.t >= 1) landJunk(j); }
  S.junk = S.junk.filter(j => j.t < 1);
  if (S.say) { S.say.t += dt; if (S.say.t >= S.say.life) S.say = null; }
  for (const m of S.motes) m.t += dt / .14; S.motes = S.motes.filter(m => m.t < 1);
  for (const b of S.beams) b.t += dt * 3; S.beams = S.beams.filter(b => b.t < 1);
  for (const b of S.rings) b.t += dt * 2.6; S.rings = S.rings.filter(b => b.t < 1);
  for (const p of S.sparks) { p.t += dt; p.vy += 620 * dt; p.x += p.vx * dt; p.y += p.vy * dt; } S.sparks = S.sparks.filter(p => p.t < p.life);
}

// ---------- layout ----------
function layout() {
  const r = $('wrap').getBoundingClientRect();
  W = r.width; H = r.height; DPR = Math.min(window.devicePixelRatio || 1, 2.5);
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  L.sc = W / 420; L.barH = 66;
  L.cell = Math.floor(Math.min((W - 14) / N, (H * .6 - L.barH) / N + 4));
  L.topH = clamp(H - L.barH - L.cell * N - 22, 200, 380);
  L.bx = (W - L.cell * N) / 2; L.by = L.topH + 9;
  L.barY = L.by + L.cell * N + (H - L.by - L.cell * N) / 2;
  L.cx = W / 2; L.gy = L.topH - 26 * L.sc;
  L.step = clamp((L.gy / L.sc - 82 / L.sc - 74) / (TOWER_MAX - 1), 11, 30);
}
const cellPos = (x, y) => ({ x: L.bx + (x + .5) * L.cell, y: L.by + (y + .5) * L.cell });
const wx = x => L.cx + x * L.sc, wy = y => L.gy - y * L.sc;
const TOOLS = () => [
  { id: 'claw', img: 'i_claws', n: S.claws, x: W * .2, on: S.clawMode }, { id: 'tuna', img: 'can', x: W * .5 }, { id: 'mix', img: 'i_dice', n: S.shuffles, x: W * .8 },
];

// ---------- drawing ----------
function spr(name, x, y, h, flip) {            // standing on y
  const im = IMG[name]; if (!im) return; const w = h * im.width / im.height;
  if (flip) { g.save(); g.translate(x, y); g.scale(-1, 1); g.drawImage(im, -w / 2, -h, w, h); g.restore(); } else g.drawImage(im, x - w / 2, y - h, w, h);
}
function sprC(name, x, y, size, rot) {         // centered, fits in a square
  const im = IMG[name]; if (!im) return; const s = size / Math.max(im.width, im.height), w = im.width * s, h = im.height * s;
  if (rot) { g.save(); g.translate(x, y); g.rotate(rot); g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); } else g.drawImage(im, x - w / 2, y - h / 2, w, h);
}
function box(x, y, w, h, r, fill) { g.beginPath(); g.roundRect(x, y, w, h, r); if (fill) { g.fillStyle = fill; g.fill(); } }
function text(t, x, y, size, col, align) {
  g.font = '700 ' + size + 'px Fredoka, system-ui, sans-serif'; g.textAlign = align || 'center'; g.textBaseline = 'middle';
  g.lineWidth = Math.max(3, size * .22); g.strokeStyle = '#2a1a3a'; g.lineJoin = 'round'; g.strokeText(t, x, y); g.fillStyle = col || '#fff'; g.fillText(t, x, y);
}
const pats = {};
const art = (a, b) => IMG[a] ? a : b;                 // new ChatGPT art if it is there, the old picture if not
const head = k => art('h_' + k, k);
const powerArt = sp => art('pw_' + sp, POWER_IMG[sp]);
const ease = { back: q => 1 + 2.7 * Math.pow(q - 1, 3) + 1.7 * Math.pow(q - 1, 2), out: q => 1 - Math.pow(1 - q, 4) };
const soft = {};                                      // tile colours with a little cream mixed in, so the faces stand out
for (const k of CAT_IDS) { const n = parseInt(CATS[k].col.slice(1), 16), m = (v, c) => Math.round(v * .8 + c * .2); soft[k] = 'rgb(' + m(n >> 16, 255) + ',' + m(n >> 8 & 255, 244) + ',' + m(n & 255, 226) + ')'; }
function draw() {
  g.setTransform(DPR, 0, 0, DPR, 0, 0); g.clearRect(0, 0, W, H);
  if (!S) return;
  drawYard(); drawHud(); drawBoard(); drawBar();
  for (const f of S.flyers) {                          // a see-through cat flies up to its own cat in the tower
    const i = S.tower.findIndex(c => c.k === f.k), to = catPos(i < 0 ? S.tower.length : i), e = f.t * f.t, x = f.x + (wx(to.x) - f.x) * e, y = f.y + (wy(to.y) - f.y) * e - Math.sin(f.t * Math.PI) * 34;
    g.globalAlpha = .75; sprC(head(f.k), x, y, L.cell * (1 - e * .3)); g.globalAlpha = 1;
  }
  for (const j of S.junk) { const c = cellPos(j.x, j.y); sprC(j.img, j.fx + (c.x - j.fx) * j.t, j.fy + (c.y - j.fy) * j.t - Math.sin(j.t * Math.PI) * 60, L.cell * .8, j.t * 7); }
  for (const p of S.sparks) { g.globalAlpha = 1 - p.t / p.life; g.fillStyle = p.col; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); } g.globalAlpha = 1;
  if (S.say) {
    const q = S.say, a = Math.min(1, (q.life - q.t) * 5), size = q.text.length > 24 ? 16 : 20, k = q.t < .16 ? ease.back(q.t / .16) : 1;
    g.save(); g.globalAlpha = a; g.translate(W / 2, L.topH + 1); g.scale(k, k); g.font = '700 ' + size + 'px Fredoka, system-ui, sans-serif'; const w = g.measureText(q.text).width + 34;
    box(-w / 2, -17, w, 34, 17, '#2a1a3a'); g.lineWidth = 3; g.strokeStyle = q.col; g.stroke(); g.fillStyle = q.col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(q.text, 0, 1); g.restore();
  }
}
function drawYard() {
  const sc = L.sc, Y = YARDS[S.level.yard], sh = OPT.shake && S.shake > 0 ? rnd(-4, 4) * Math.min(1, S.shake * 4) : 0;
  g.save(); g.beginPath(); g.rect(0, 0, W, L.topH); g.clip(); g.translate(sh, sh * .6);
  const bg = IMG['bg' + S.level.yard];
  if (bg) {                                            // painted backdrop: its ground line sits at 82% of the picture
    const h = Math.max(L.gy / .8, W / 1.5 + 12), w = h * bg.width / bg.height; g.drawImage(bg, (W - w) / 2, L.gy + 4 - h * .82, w, h);
    if (L.gy + 4 + h * .18 < L.topH) { g.fillStyle = YARDS[S.level.yard].floor; g.fillRect(-10, L.gy + 3 + h * .18, W + 20, 60); }
  } else {
  const sky = g.createLinearGradient(0, 0, 0, L.topH); sky.addColorStop(0, Y.sky[0]); sky.addColorStop(1, Y.sky[1]);
  g.fillStyle = sky; g.fillRect(-10, -10, W + 20, L.topH + 20);
  g.fillStyle = Y.hill; g.beginPath(); g.ellipse(W * .25, L.gy + 6, W * .5, 46 * sc, 0, 0, 7); g.ellipse(W * .8, L.gy + 6, W * .45, 62 * sc, 0, 0, 7); g.fill();
  const pat = pats[Y.tile] || (pats[Y.tile] = g.createPattern(IMG[Y.tile], 'repeat'));
  g.save(); g.translate(0, L.gy - 10 * sc); g.scale(.35 * sc, .35 * sc); g.fillStyle = pat; g.fillRect(-40, 0, (W + 80) / (.35 * sc), 300 / (.35 * sc)); g.restore();
  [[-172, 58], [-112, 44], [104, 40], [166, 36], [-46, 20], [62, 20]].forEach(([x, h], i) => spr(Y.props[i], wx(x), wy(i > 3 ? -14 : -2), h * sc));
  }
  for (const c of S.clouds) { g.globalAlpha = Math.min(1, (c.life - c.t) * 2) * .8; sprC('fx_fluff', wx(c.x), wy(22), c.r * 2 * sc, Math.sin(S.t * 2 + c.x) * .15); } g.globalAlpha = 1;
  // tower
  spr(Y.box, wx(0), wy(-10), 74 * sc);
  S.tower.forEach((c, i) => {
    const p = catPos(i), wave = S.frenzy > 0 ? 1.06 + Math.sin(S.t * 14 - i * .8) * .06 : 1, h = (50 + c.lv * 5) * sc * (1 + c.bump * .5) * wave, tired = c.en < .25 && S.frenzy <= 0;
    const x = wx(p.x), y = wy(p.y - 16), tilt = S.tip ? S.tip.a * .05 * (i + 1) : 0;
    if (S.frenzy > 0) { g.globalAlpha = .55; g.fillStyle = '#ffd34d'; g.beginPath(); g.arc(x, y - h * .45, h * .55, 0, 7); g.fill(); }
    g.globalAlpha = tired ? .6 : 1; g.save(); g.translate(x, y); g.rotate(tilt); spr(c.k + (c.lv ? c.lv + 1 : ''), 0, 0, h); if (c.crown > 0) sprC('crown', 0, -h - 4 * sc, 22 * sc); g.restore(); g.globalAlpha = 1;
    if (tired) text('z', x + 27 * sc, y - h * .7 + Math.sin(S.t * 3 + i) * 3, 15 * sc, '#cfe8ff');
    if (S.frenzy > 0) sprC('sparkle', x + Math.sin(S.t * 9 + i) * 24 * sc, y - h * .4, 14 * sc);
  });
  // pests
  for (const p of S.pests.slice().sort((a, b) => (b.P.boss || 0) - (a.P.boss || 0))) {
    const air = p.P.air || 0, h = p.P.w * sc * (p.P.boss ? 1 : .82), x = wx(p.x), y = wy(-6 + air) + (p.stun > 0 ? 0 : Math.sin(p.an) * (air ? 4 : 1.5)) + p.up * h;
    g.globalAlpha = p.flash > 0 ? p.P.boss ? .85 : .55 : 1; spr(p.type + '_w' + (Math.floor(p.an) % 4), x, y, h, p.side > 0); g.globalAlpha = 1;
    if (p.curse > 0) sprC('fx_hex', x, y - h - 6 * sc, 14 * sc, S.t * 3);
    if (p.stun > 0) sprC('star', x, y - h - 4 * sc, 12 * sc, S.t * 6);
    if (p.slow > 0) { g.globalAlpha = .5; sprC('puddle', x, y, 30 * sc); g.globalAlpha = 1; }
    if (p.hp < p.max && !p.P.boss) { const bw = 26 * sc; g.fillStyle = '#0006'; g.fillRect(x - bw / 2, y - h - 5, bw, 3); g.fillStyle = '#ff5b5b'; g.fillRect(x - bw / 2, y - h - 5, bw * p.hp / p.max, 3); }
  }
  if (S.tunaT > 0) sprC('can', wx(0), wy(120), 60 * sc * ease.out(1 - S.tunaT / .6), (1 - S.tunaT / .6) * 9.4);
  if (S.bossWarn) for (const i of [0, 1]) if (S.bossWarn.t < .7 - i * .13) sprC('warn', wx(120 + i * 50), wy(40 + i * 26), 54 * sc * Math.max(1, 1.7 - (.7 - i * .13 - S.bossWarn.t) * 6));
  // shots
  for (const s of S.shots) { if (s.delay > 0) continue; const x = wx(s.x), y = wy(s.y);
    if (s.type === 'yarn') sprC('fx_yarn', x, y, (s.boom ? 22 : 15) * sc, S.t * 10);
    else if (s.type === 'snow') { g.fillStyle = '#fff'; g.strokeStyle = '#7cc8ea'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, (s.freeze ? 7 : 5) * sc, 0, 7); g.fill(); g.stroke(); }
    else if (s.type === 'star') sprC('fx_claw', x, y, 20 * sc, S.t * 14);
    else if (s.type === 'wave') spr('fx_wave1', x, wy(-6), 40 * sc, s.vx < 0);
    else sprC('fx_yarn', x, y, 50 * sc, s.x / 14);
  }
  for (const r of S.runners) spr('stamp_' + r.i, wx(r.x), wy(-6 - (r.i % 2) * 6) + Math.sin(S.t * 20 + r.i) * 3, 42 * sc);
  for (const f of S.fx) {
    const q = f.t / f.life; g.globalAlpha = 1 - q;
    const ring = col => { g.strokeStyle = col; g.lineWidth = 5 * sc; g.beginPath(); g.ellipse(wx(0), wy(2), (30 + q * (f.r - 20)) * sc, (8 + q * 14) * sc, 0, 0, 7); g.stroke(); };
    if (f.type === 'puff') sprC('fx_burst', wx(f.x), wy(f.y), (f.big ? 90 : 34) * sc * (.5 + q));
    else if (f.type === 'hiss') spr('fx_hiss1', wx(f.side * (50 + q * 40)), wy(-4), 60 * sc, f.side < 0);
    else if (f.type === 'slam') ring('#fff'); else if (f.type === 'nap') { ring('#b9c8ff'); sprC('fx_bubble', wx(0), wy(40), (40 + q * 120) * sc); }
    else if (f.type === 'claw') sprC('fx_claw', wx(f.x), wy(f.y), 26 * sc); else if (f.type === 'hex') sprC('fx_hex', wx(f.x), wy(f.y), 28 * sc, q * 4);
    else if (f.type === 'coin') sprC('coin', wx(f.x), wy(f.y + q * 26), 18 * sc); else if (f.type === 'swipe') sprC('fx_paw', wx(f.side * (30 + q * 60)), wy(22), 46 * sc, f.side * (q * 2 - 1));
    else if (f.type === 'paw') { const d = Math.min(1, f.t / .28); g.globalAlpha = f.t > .5 ? (f.life - f.t) / .2 : 1; sprC('tf_paw', wx(f.x), wy(30) - (1 - d * d) * L.topH, 210 * sc); }
    else if (f.type === 'bossdie') {                    // three jolts, puff up, then fly away spinning
      const t = f.t; g.globalAlpha = 1; let x = wx(f.x), y = wy(-6) - f.h * sc * .5, s = 1, r = 0;
      if (t < .21) x += (Math.floor(t / .035) % 2 ? 7 : -7) * sc; else if (t < .33) s = 1 + (t - .21) / .12 * .18;
      else { const k = Math.pow((t - .33) / .52, 2); s = 1.18 - k * .93; r = f.side * k * 7.3; x += f.side * k * 150 * sc; y -= Math.sin(k * 2.4) * 120 * sc; }
      sprC(f.img + '_w0', x, y, f.h * sc * s, r);
    }
    else if (f.type === 'zap') { g.strokeStyle = '#fff36b'; g.lineWidth = 3 * sc; g.beginPath(); f.pts.forEach((p, i) => { if (!i) g.moveTo(wx(p.x), wy(p.y)); else { const a = f.pts[i - 1]; g.lineTo(wx((a.x + p.x) / 2 + rnd(-8, 8)), wy((a.y + p.y) / 2 + rnd(-8, 8))); g.lineTo(wx(p.x), wy(p.y)); } }); g.stroke(); }
    g.globalAlpha = 1;
  }
  if (S.hurtT > 0) { g.fillStyle = 'rgba(255,60,60,' + S.hurtT + ')'; g.fillRect(-10, -10, W + 20, L.topH + 20); }
  g.restore();
}
function drawHud() {
  for (let i = 0; i < S.maxHearts; i++) { g.globalAlpha = i < S.hearts ? 1 : .22; sprC('heart', 18 + i * 22, 20, 20); } g.globalAlpha = 1;
  if (S.endless) { text('Wave ' + (S.wave + 1), W - 52, 20, 16, '#fff', 'right'); }
  else {                                           // what is left to do
    let x = 12; const y = 48;
    for (const q of goalList(S)) {
      const done = q.left <= 0, w = 66; box(x, y - 14, w, 28, 14, done ? 'rgba(70,170,80,.85)' : 'rgba(30,22,14,.55)');
      sprC(q.k === 'cats' ? head(q.img) : q.img, x + 17, y, 24); text(done ? 'Done' : String(q.left), x + 46, y + 1, done ? 13 : 16, '#fff'); x += w + 6;
    }
    text('Level ' + S.level.n, W - 52, 20, 14, '#fff', 'right');
  }
  const show3 = S.relayT > 0 ? S.relayDone : S.relay;     // Tower Relay: three little portraits fill up
  for (let i = 0; i < 3; i++) {
    const x = W - 74 + i * 27, y = 62, on = show3[i];
    g.beginPath(); g.arc(x, y, 12 * (S.relayT > 0 ? 1 + Math.sin(S.relayT * 12) * .12 : 1), 0, 7); g.fillStyle = S.relayT > 0 ? '#ffd84a' : on ? '#fff6e0' : 'rgba(30,22,14,.45)'; g.fill();
    if (on) sprC(head(on), x, y, 20); else { g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.55)'; g.stroke(); }
  }
  if (S.boss) { const bw = W * .56, y = S.endless ? 42 : 72, bx = 12; box(bx, y, bw, 12, 6, '#0007'); box(bx + 2, y + 2, Math.max(0, (bw - 4) * S.boss.hp / S.boss.max), 8, 4, '#ff5b5b'); }
}
function drawBoard() {
  const cs = L.cell;
  g.fillStyle = '#274060'; g.fillRect(0, L.topH, W, H - L.topH);
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, L.topH, W, 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (S.hole[y][x]) continue;
    box(L.bx + x * cs - 2, L.by + y * cs - 2, cs + 4, cs + 4, 12, '#1b2d47');
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (S.mud[y][x]) box(L.bx + x * cs + 1, L.by + y * cs + 1, cs - 2, cs - 2, 9, '#58b7f5');
  g.save(); g.beginPath(); g.rect(0, L.by - 3, W, cs * N + 6); g.clip();
  eachPiece((p, x, y) => {
    let px = L.bx + (x + p.ox + .5) * cs, py = L.by + (y + p.oy + .5) * cs, s = 1;
    if (py < L.by - cs * .5 || py > L.by + cs * (N + .5)) return;
    let fade = 1;
    if (p.pop > 0 && p.pop < POP) { const q = 1 - p.pop / POP; if (q < .38) s = 1 - q / .38 * .18; else { const r = (q - .38) / .62; s = .82 + ease.back(r) * .36; fade = 1 - r * r; } }   // squeeze, then burst
    if (p.born > 0) s = p.kind === 'power' ? .5 + ease.back(1 - Math.min(1, p.born / .21)) * .5 : 1 + Math.sin(p.born * 20) * .12;
    g.globalAlpha = fade;
    const at = q => q && q[0] === x && q[1] === y, sel = at(S.sel);
    if (S.hint && (at(S.hint.a) || at(S.hint.b))) py += Math.sin(S.t * 8) * 3;
    if (sel) s *= 1.1;
    const mud = S.mud[y][x], t = cs * (mud ? .78 : .92) * s, sq = p.squash > 0 ? Math.sin(p.squash * 26) * .11 : p.oy ? -.08 : 0, w = t * (1 + sq), h = t * (1 - sq);
    if (p.kind === 'power') {
      const col = POWER_COL[p.sp];
      box(px - w / 2, py - h / 2, w, h, t * .3, '#fff'); g.lineWidth = 3; g.strokeStyle = col; g.stroke();
      sprC(powerArt(p.sp), px, py, t * .9 * (1 + Math.sin(S.t * 5 + x) * .05));
    } else if (p.kind === 'crate') { sprC(p.img, px, py, t); if (p.hp > 1) text('2', px + t * .32, py + t * .3, 14, '#ffd84a'); }
    else if (p.kind === 'fish') { box(px - w / 2, py - h / 2, w, h, t * .3, '#e9fbff'); g.lineWidth = 3; g.strokeStyle = '#38b6ff'; g.stroke(); sprC('fish', px, py, t * .8); }
    else {
      box(px - w / 2, py - h / 2, w, h, t * .28, soft[p.k]); if (sel) { g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); }
      const hid = S.trick && S.trick.type === 'spook' && S.trick.on && S.trick.k === p.k;
      if (hid) sprC('fx_paw', px, py, t * .6); else sprC(head(p.k), px, py, t * .88);
      if (S.trick && S.trick.type === 'spook' && S.trick.k === p.k) { g.lineWidth = 3; g.strokeStyle = '#7ed957'; g.stroke(); }
      if (p.bubble) sprC('fx_bubble', px, py, cs * .98 * s);
    }
    if (mud) sprC('puddle', px + cs * .24, py + cs * .34, cs * .42);
    g.globalAlpha = 1;
  });
  drawTricks();
  for (const m of S.motes) { const e = m.t * m.t; g.globalAlpha = .9; g.fillStyle = m.col; g.beginPath(); g.arc(m.x + (m.tx - m.x) * e, m.y + (m.ty - m.y) * e, cs * .13, 0, 7); g.fill(); } g.globalAlpha = 1;
  for (const b of S.beams) {
    const c = cellPos(b.x, b.y); g.globalAlpha = (1 - b.t) * .75; g.fillStyle = '#fff'; const th = cs * .5 * (1 - b.t) * b.w;
    g.fillRect(0, c.y - th / 2, W, th); g.fillRect(c.x - th / 2, L.by, th, cs * N);
    if (b.star) for (const a of [1, -1]) { g.save(); g.translate(c.x, c.y); g.rotate(a * Math.PI / 4); g.fillRect(-W, -th / 2, W * 2, th); g.restore(); }
  }
  for (const r of S.rings) { const c = cellPos(r.x, r.y); g.globalAlpha = 1 - r.t; g.strokeStyle = r.col; g.lineWidth = 8 * (1 - r.t) + 2; g.beginPath(); g.arc(c.x, c.y, r.r * cs * (.2 + ease.out(r.t) * .8), 0, 7); g.stroke(); }
  g.globalAlpha = 1; g.restore();
  if (S.clawMode) { g.strokeStyle = '#ffd84a'; g.lineWidth = 4; g.beginPath(); g.roundRect(L.bx - 3, L.by - 3, cs * N + 6, cs * N + 6, 14); g.stroke(); text('Tap a tile to scratch it off', W / 2, L.by + 14, 15, '#ffd84a'); }
}
function drawBar() {
  for (const b of TOOLS()) {
    const y = L.barY, r = b.id === 'tuna' ? 29 : 24, full = b.id === 'tuna' && S.tuna >= 1, off = b.id !== 'tuna' && b.n <= 0;
    g.globalAlpha = off ? .4 : 1; const s = full ? 1 + Math.sin(S.t * 8) * .06 : 1;
    g.beginPath(); g.arc(b.x, y, r * s, 0, 7); g.fillStyle = full ? '#ffd84a' : b.on ? '#ffd84a' : '#3a5a85'; g.fill();
    if (b.id === 'tuna') { g.strokeStyle = '#1b2d47'; g.lineWidth = 5; g.stroke(); g.strokeStyle = '#ffd84a'; g.beginPath(); g.arc(b.x, y, r * s, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (S.frenzy > 0 ? S.frenzy / 6 : S.tuna)); g.stroke(); }
    sprC(b.img, b.x, y, r * 1.35 * s); if (b.n != null) text(String(b.n), b.x + r * .8, y + r * .7, 14); g.globalAlpha = 1;
  }
}

// ---------- touch ----------
let drag = null;
const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const cellAt = (px, py) => { const x = Math.floor((px - L.bx) / L.cell), y = Math.floor((py - L.by) / L.cell); return open(x, y) ? [x, y] : null; };
cv.addEventListener('pointerdown', e => {
  if (!S || S.over || paused) return; const [px, py] = at(e);
  if (py > L.by + L.cell * N + 4) {
    const b = TOOLS().sort((a, c) => Math.abs(a.x - px) - Math.abs(c.x - px))[0]; if (Math.abs(b.x - px) > 50) return;
    if (b.id === 'tuna') useTuna(); else if (b.id === 'mix') useShuffle(); else if (S.claws > 0) { S.clawMode = !S.clawMode; sfx('tap'); }
    return;
  }
  const c = cellAt(px, py); if (!c) { S.sel = null; return; }
  if (S.clawMode) { useClaw(c[0], c[1]); return; }
  drag = { c, x: px, y: py, moved: false };
});
cv.addEventListener('pointermove', e => {
  if (!drag || drag.moved || !S) return; const [px, py] = at(e), dx = px - drag.x, dy = py - drag.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) > L.cell * .32) { drag.moved = true; const [x, y] = drag.c; if (Math.abs(dx) > Math.abs(dy)) trySwap(x, y, x + Math.sign(dx), y); else trySwap(x, y, x, y + Math.sign(dy)); }
});
addEventListener('pointercancel', () => { drag = null; });
addEventListener('pointerup', () => {
  if (!drag) return; const d = drag; drag = null; if (d.moved || !S || S.over || paused) return;
  const [x, y] = d.c, p = S.grid[y][x];
  if (S.sel && Math.abs(S.sel[0] - x) + Math.abs(S.sel[1] - y) === 1) trySwap(S.sel[0], S.sel[1], x, y);
  else if (p && p.sp) tapPower(x, y); else S.sel = S.sel && S.sel[0] === x && S.sel[1] === y ? null : [x, y];
});

// ---------- menus ----------
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const pic = n => { const i = el('img'); i.src = SPR[n]; i.alt = ''; return i; };
function show(id) { document.querySelectorAll('.ov').forEach(o => o.classList.toggle('on', o.id === id)); paused = !!id; $('pausebtn').hidden = !!id; }
function openMap() {
  S = null; music('menu'); const m = $('map'); m.innerHTML = '';
  $('mbones').textContent = SAVE.bones; $('mstars').textContent = Object.values(SAVE.stars).reduce((a, b) => a + b, 0) + '/' + LEVELS.length * 3;
  // a trail that climbs from the backyard at the bottom to the bath at the top
  let nowBtn = null; const GAP = 92, PAD = 70, tall = LEVELS.length * GAP + YARDS.length * PAD + 40, way = el('div', 'way'); way.style.height = tall + 'px';
  const spot = n => ({ x: 50 + Math.sin(n * .95) * 29, y: tall - 60 - (n - 1) * GAP - Math.floor((n - 1) / PER_YARD) * PAD - PAD });
  const edge = yi => yi <= 0 ? tall : yi >= YARDS.length ? 0 : spot(yi * PER_YARD + 1).y + 96;
  YARDS.forEach((Y, yi) => { const d = el('div', 'land' + (yi ? ' over' : '')), low = edge(yi) + (yi ? 50 : 0); d.style.top = edge(yi + 1) + 'px'; d.style.height = low - edge(yi + 1) + 'px'; d.style.backgroundImage = 'url(' + SPR['map' + yi] + ')'; way.append(d); });
  YARDS.forEach((Y, yi) => { const h = el('h2', '', Y.name); h.style.top = spot(yi * PER_YARD + 1).y + 58 + 'px'; way.append(h); });
  for (const lv of LEVELS) {
    const p = spot(lv.n), b = el('button', 'lvl ' + (lv.tag || '')), st = SAVE.stars[lv.n] || 0, isNow = isOpen(lv.n) && !beaten(lv.n);
    if (lv.n < LEVELS.length) { const q = spot(lv.n + 1); for (const f of [.36, .64]) { const d = pic('fx_paw'); d.className = 'step' + (beaten(lv.n) ? '' : ' dim'); d.style.left = p.x + (q.x - p.x) * f + '%'; d.style.top = p.y + (q.y - p.y) * f + 'px'; way.append(d); } }
    if (lv.tag === 'boss') b.append(pic(YARDS[lv.yard].boss + '_w0')); b.append(el('b', '', lv.n));
    if (lv.tag) b.append(el('i', '', lv.tag === 'boss' ? 'Boss' : 'Hard'));
    if (beaten(lv.n)) { const row = el('span', 'st'); for (let i = 0; i < 3; i++) { const s = pic('star'); if (i >= st) s.className = 'off'; row.append(s); } b.append(row); }
    b.style.left = p.x + '%'; b.style.top = p.y + 'px'; b.disabled = !isOpen(lv.n);
    if (isNow) { b.classList.add('now'); nowBtn = b; const c = pic(SAVE.team[0]); c.className = 'here'; b.append(c); }
    b.setAttribute('aria-label', 'Level ' + lv.n + (lv.tag ? ', ' + lv.tag : '') + (b.disabled ? ', locked' : ', ' + st + ' stars'));
    b.onclick = () => { sfx('tap'); openLevel(lv.n); }; way.append(b);
  }
  m.append(way);
  $('endless').disabled = !beaten(8); $('endless').textContent = beaten(8) ? 'Endless' + (SAVE.best ? ' (best ' + SAVE.best + ')' : '') : 'Endless (level 8)';
  show('home'); if (nowBtn) nowBtn.scrollIntoView({ block: 'center' }); else m.scrollTop = 0;
}
let picked = 1;
function openLevel(n) {
  S = null; picked = n; const lv = LEVELS[n - 1];
  SAVE.team = SAVE.team.filter(hasCat); for (const k of CAT_IDS) if (SAVE.team.length < TEAM_SIZE && hasCat(k) && !SAVE.team.includes(k)) SAVE.team.push(k);
  $('lvt').textContent = 'Level ' + n; $('lvtag').hidden = !lv.tag; $('lvtag').textContent = lv.tag === 'boss' ? 'Boss level' : 'Hard level'; $('lvtag').className = 'tag ' + (lv.tag || '');
  drawPre(); show('pre');
  const helped = (SAVE.fails[n] || 0) >= 2; $('help').hidden = !helped;
  $('go').onclick = () => { wakeAudio(); sfx('claim'); startLevel(n, helped); };
}
function drawPre() {
  const lv = LEVELS[picked - 1], gl = $('goals'); gl.innerHTML = '';
  for (const q of goalList({ level: lv, need: lv.goal, goalCat: SAVE.team[picked % TEAM_SIZE] })) { const d = el('div'); d.append(pic(q.img), el('span', '', q.k === 'boss' ? 'Beat the ' + PESTS[YARDS[lv.yard].boss].name.replace('The ', '') : { pests: 'Stop ', crates: 'Break ', puddles: 'Mop ', fish: 'Drop ', cats: 'Match ' }[q.k] + q.left + ' ' + q.word)); gl.append(d); }
  $('tip').hidden = !lv.tip; $('tip').textContent = lv.tip || '';
  teamPicker($('team'), drawPre);
}
function teamPicker(host, redraw) {
  host.innerHTML = '';
  for (const k of CAT_IDS.filter(hasCat)) {
    const inn = SAVE.team.includes(k), b = el('button', 'cat' + (inn ? ' in' : '')); b.style.background = CATS[k].col; b.append(pic(head(k))); b.title = CATS[k].name; b.setAttribute('aria-label', CATS[k].name); b.setAttribute('aria-pressed', inn);
    b.onclick = () => {                             // tap a cat to bring it in; the oldest pick steps out
      if (inn) { $('teaminfo').textContent = CATS[k].name + ': ' + CATS[k].desc; return; }
      SAVE.team.shift(); SAVE.team.push(k); save(); sfx('tap'); redraw(); $('teaminfo').textContent = CATS[k].name + ' is in. ' + CATS[k].desc;
    }; host.append(b);
  }
  $('teaminfo').textContent = CAT_IDS.filter(hasCat).length > TEAM_SIZE ? 'Your 5 cats. Tap another cat to swap it in.' : 'Your cats. Beat levels to meet more.';
}
function openShop() {
  $('sbones').textContent = SAVE.bones; const h = $('shoplist'); h.innerHTML = '';
  const strip = el('div', 'strip'); strip.append(el('b', '', 'Your team')); const five = el('div'); for (const k of SAVE.team) { const c = el('span'); c.style.background = CATS[k].col; c.append(pic(head(k)), el('i', '', catUp(k) + 1)); five.append(c); } strip.append(five); h.append(strip);
  for (const k of CAT_IDS.slice().sort((a, b) => SAVE.team.includes(b) - SAVE.team.includes(a) || hasCat(b) - hasCat(a))) {
    const own = hasCat(k), u = catUp(k), row = el('div', 'srow' + (own ? '' : ' lock')), info = el('div', 'inf'), im = pic(k); im.style.background = CATS[k].col; row.append(im);
    info.append(el('b', '', own ? CATS[k].name + ', level ' + (u + 1) : '???'), el('small', '', own ? CATS[k].desc : 'Beat level ' + CATS[k].unlock + ' to meet this cat.'));
    if (own) { const bar = el('div', 'bar'), f = el('i'); f.style.width = u / UP_MAX * 100 + '%'; bar.append(f); info.append(bar); }
    row.append(info);
    if (own) {
      const b = el('button', 'buy');
      if (u >= UP_MAX) { b.textContent = 'Max'; b.disabled = true; }
      else { const pr = el('span'); pr.append(pic('bone'), String(upCost(u))); b.append(el('small', '', '+' + Math.round(UP_DMG * 100) + '% power'), pr); b.disabled = SAVE.bones < upCost(u); b.setAttribute('aria-label', 'Upgrade ' + CATS[k].name + ' for ' + upCost(u) + ' bones'); }
      b.onclick = () => { if (SAVE.bones < upCost(u)) return; const top = h.scrollTop; SAVE.bones -= upCost(u); SAVE.up[k] = u + 1; save(); sfx('buy'); openShop(); h.scrollTop = top; }; row.append(b);
      im.onclick = () => { const next = [k, k + '2', k + '3'], at = (next.findIndex(n => SPR[n] === im.src) + 1) % 3; im.src = SPR[next[at]]; im.classList.remove('hop'); void im.offsetWidth; im.classList.add('hop'); sfx('pick'); };   // tap to see its bigger forms
    }
    h.append(row);
  }
  if (!$('shop').classList.contains('on')) show('shop');
}
let setBack = null;
function openSettings(back) {
  setBack = back; const h = $('opts'); h.innerHTML = '';
  for (const [k, name, sub] of [['sfx', 'Sounds'], ['mus', 'Music'], ['shake', 'Screen shake'], ['hint', 'Show hints'], ['cozy', 'Cozy mode', 'Pests are slower and fewer. Same stars and bones.']]) {
    const l = el('label', 'opt'), c = el('input'); c.type = 'checkbox'; c.checked = OPT[k]; c.id = 'opt-' + k; const t = el('span', '', name); if (sub) t.append(el('small', '', sub));
    c.onchange = () => { OPT[k] = c.checked; save(); if (k === 'mus') { const m = wantMus; wantMus = null; if (OPT.mus) music(m || 'menu'); else { music(null); wantMus = m; } } }; l.append(t, c); h.append(l);
  }
  $('code').value = ''; $('codemsg').textContent = ''; show('settings');
}
$('copy').onclick = async () => { const s = btoa(unescape(encodeURIComponent(JSON.stringify(SAVE)))); $('code').value = s; $('code').select(); try { await navigator.clipboard.writeText(s); $('codemsg').textContent = 'Copied. Keep it somewhere safe.'; } catch (e) { $('codemsg').textContent = 'Copy the code from the box.'; } };
$('restore').onclick = () => {
  try { const s = JSON.parse(decodeURIComponent(escape(atob($('code').value.trim())))); if (!s || s.v !== 1 || !s.stars) throw 0; SAVE = Object.assign(freshSave(), s); SAVE.team = SAVE.team.filter(k => CATS[k]); save(); $('codemsg').textContent = 'Your progress is back.'; setBack = openMap; }
  catch (e) { $('codemsg').textContent = 'That code did not work. Paste the whole code.'; }
};
$('setdone').onclick = () => setBack();
$('setbtn').onclick = () => openSettings(openMap);
$('shopbtn').onclick = openShop; $('shopdone').onclick = openMap;
$('endless').onclick = () => { wakeAudio(); startEndless(); };
$('preback').onclick = openMap;
$('pausebtn').onclick = () => { if (S && !S.over) { sfx('tap'); show('pause'); } };
$('resume').onclick = () => show(null);
$('pset').onclick = () => openSettings(() => show('pause'));
$('quit').onclick = openMap; $('retry').onclick = () => (S.endless ? startEndless() : openLevel(S.level.n));
$('next').onclick = () => openLevel(S.level.n + 1); $('again').onclick = () => (S.endless ? startEndless() : openLevel(S.level.n)); $('tomap').onclick = openMap;
$('skip').onclick = () => { SAVE.skipped[S.level.n] = 1; save(); openLevel(S.level.n + 1); };
$('play').onclick = () => { wakeAudio(); sfx('claim'); openMap(); };
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (S && !S.over && !paused) show('pause'); if (AC) AC.suspend(); } else if (AC) AC.resume();
});

// ---------- test bot: add ?bot&level=5 to the link, or call __sim from a test ----------
function botMove(smart) {
  if (!S || S.over) return false; if (S.tuna >= 1) useTuna();
  const ms = allMoves(); if (!ms.length) return false;
  const m = smart ? ms.sort((a, b) => b.score - a.score)[0] : pick(ms);
  return m.tap ? (tapPower(m.a[0], m.a[1]), true) : trySwap(m.a[0], m.a[1], m.b[0], m.b[1]);
}
window.__sim = o => {
  const keep = SAVE; SAVE = Object.assign(freshSave(), { up: o.up || {}, team: o.team || keep.team }); paused = true;
  const lv = o.endless ? null : LEVELS[o.level - 1];
  S = newState(lv || { n: 0, yard: 0, goal: {} }, lv ? o.level - 1 : 4); S.sim = true; S.endless = !lv;
  S.goalCat = lv && lv.goal.cats ? S.team[lv.n % TEAM_SIZE] : null; setupBoard(S.level); addCat(S.team[0]);
  let next = 1, stuck = 0; const dt = 1 / 30;
  while (!S.over && S.t < 600) { step(dt); next -= dt; if (next <= 0) next = botMove(o.smart) ? o.every : .15; let holes = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!S.hole[y][x] && !S.grid[y][x]) holes++; if (holes > 20) stuck++; }
  const r = { over: S.over || 'time', t: Math.round(S.t), hearts: S.hearts, wave: S.wave + 1, kills: S.kills, combo: S.bestCombo, need: Object.values(S.need).join(','), stuck, tower: S.tower.map(c => c.k + (c.lv + 1)).join(' ') };
  SAVE = keep; S = null; return r;
};

// ---------- start ----------
const BOT = Q.has('bot'); let botT = 1, last = 0;
function frame(ts) {
  const dt = Math.min(.05, (ts - last) / 1000 || 0); last = ts;
  if (S && !paused) { if (BOT) { botT -= dt; if (botT <= 0 && botMove(true)) botT = .9; } step(dt); }
  if (S) draw(); requestAnimationFrame(frame);
}
let left = 0;
for (const k in SPR) { left++; const im = new Image(); im.onload = im.onerror = () => { if (--left === 0) boot(); }; im.src = SPR[k]; IMG[k] = im; }
function boot() {
  load(); layout(); addEventListener('resize', layout);
  document.querySelectorAll('img[data-s]').forEach(i => { i.src = SPR[i.dataset.s]; });
  $('start').style.backgroundImage = 'linear-gradient(transparent 45%,rgba(20,30,48,.6)),url(' + SPR.titleart + ')';
  if (SPR.logo2) { $('logo').src = SPR.logo2; $('sub').hidden = true; }
  $('play').disabled = false; $('play').textContent = 'Play'; window.__ready = true;
  if (Q.has('level')) startLevel(clamp(+Q.get('level') || 1, 1, LEVELS.length));
  requestAnimationFrame(frame);
}
matchMedia('(orientation:landscape) and (max-height:480px)').addEventListener('change', e => { if (e.matches && S && !S.over && !paused) $('pausebtn').click(); });
