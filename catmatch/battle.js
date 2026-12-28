'use strict';
// ============================================================
// The top of the screen: the tower fights by itself.
// x runs from -236 to 236 with the box at 0; y is height above the grass.
// ============================================================
const catUp = k => SAVE.up[k] || 0;
const powMul = () => (1 + S.idx * BAL.perLevel) * (1 + S.wave * BAL.perWave * .8);

function catPos(i) {
  const lean = S.tip ? S.tip.a * (i + 1) * 9 : 0, hop = S.over === 'win' ? Math.max(0, Math.sin(clamp((1.6 - S.overT - .2 - i * .065) / .26, 0, 1) * Math.PI)) * 22 : 0;
  return { x: Math.sin(S.t * 1.7 + i * .6) * i * 1.5 + lean, y: 38 + i * L.step + 12 + hop - Math.abs(lean) * .12 };
}
function addCat(k) {
  const T = S.tower, C = CATS[k];
  let msg;
  const mine = T.filter(c => c.k === k && c.lv < 2).sort((a, b) => b.lv - a.lv || b.xp - a.xp)[0];
  if (T.length < TOWER_MAX && T.filter(c => c.k === k).length < 2) { T.push({ k, lv: 0, xp: 0, en: 1, cd: rnd(0, .3), bump: .3 }); }
  else if (mine) {
    mine.xp++; mine.bump = .3;
    if (mine.xp >= LVNEED[mine.lv]) { mine.lv++; mine.xp = 0; mine.bump = .5; msg = C.name + ' grew up!'; sfx('level'); }
  } else if (!T.some(c => c.k === k)) {             // no room: takes the place of a doubled cat
    const spare = T.find((c, i) => T.findIndex(d => d.k === c.k) !== i) || T[0];
    Object.assign(spare, { k, lv: 0, xp: 0, bump: .4 }); msg = '+' + C.name;
  } else { S.frenzy = Math.max(S.frenzy, 1.2); }
  for (const c of T) if (c.k === k) { c.cd = Math.min(c.cd, .05); c.en = 1; }   // a match wakes every cat of that kind
  if (msg) float(0, 0, msg, C.col);
}
function crownCat(k) {                       // a match of 4 sends that cat to the top with a crown: double damage for a while
  const i = S.tower.findIndex(c => c.k === k); if (i < 0) return;
  const c = S.tower.splice(i, 1)[0]; S.tower.push(c); c.crown = 5; c.en = 1; c.bump = .5;
}
function fillTuna(n) { if (S.frenzy > 0) return; S.tuna = Math.min(1, S.tuna + n * S.mod.tuna / 110); }
function useTuna() {
  if (S.tuna < 1 || S.over) return false;
  S.tuna = 0; S.frenzy = 6; S.tunaT = .6; for (const c of S.tower) { c.en = 1; c.bump = .4; }
  float(L.cx, L.topH * .4, 'Tuna Time!', '#ffd84a', 1.4); sfx('can'); return true;
}

// ---------- pests ----------
function spawnPest(type, side, extra) {
  const P = PESTS[type];
  const hp = P.hp * BAL.hp * (1 + S.idx * BAL.perLevel) * (P.boss ? BAL.boss : 1 + S.wave * BAL.perWave) * (extra || 1) * (S.endless ? Math.pow(BAL.endless, S.wave) : 1);
  const p = { type, P, x: side * (P.dig ? 170 : 236), side, hp, max: hp, sp: P.sp * rnd(.9, 1.1), stun: 0, slow: 0, curse: 0, flash: 0, an: rnd(0, 4), atk: 7, up: P.dig ? .4 : 0 };
  S.pests.push(p); return p;
}
function hurt(p, d, power) {
  if (p.hp <= 0) return;
  if (!power) d *= S.mod.dmg;
  if (p.curse > 0) d *= 1.5;
  if (Math.random() < S.mod.crit + (S.tower.some(c => c.k === 'lucky') ? .1 : 0)) d *= 2;
  p.hp -= d; p.flash = .1;
  if (p.hp <= 0) {
    S.kills++; sfx(p.P.boss ? 'fanfare' : 'kill');
    S.fx.push({ type: 'puff', x: p.x, y: 14 + (p.P.air || 0), t: 0, life: .3, big: p.P.boss });
    if (p.P.boss) S.fx.push({ type: 'bossdie', img: p.type, side: p.side, x: p.x, h: p.P.w, t: 0, life: .85 });
    if (p.P.boss) { endTrick(false); count('boss', 1); S.shake = .5; S.boss = null; if (S.endless) S.bones += 15; } else count('pests', 1);
  }
}
const alive = () => S.pests.filter(p => p.hp > 0);
const nearest = range => alive().filter(p => Math.abs(p.x) < range).sort((a, b) => Math.abs(a.x) - Math.abs(b.x))[0] || null;
const near = r => alive().filter(p => Math.abs(p.x) < r);
const push = (p, d) => { if (!p.P.boss) p.x = p.side * Math.min(236, Math.abs(p.x) + d); };
const stun = (p, t) => { p.stun = Math.max(p.stun, p.P.boss ? t * .25 : t); };

function fire(c, i, mul) {
  const C = CATS[c.k], lv = c.lv, dmg = C.dmg * LVMUL[lv] * (1 + catUp(c.k) * UP_DMG) * (c.crown > 0 ? 2 : 1) * (mul || 1);
  const range = mul ? 236 : C.range * (1 + lv * .08), tg = nearest(range);
  if (!tg) return false;
  const pos = catPos(i), side = tg.side;
  c.bump = .15;
  const shot = o => S.shots.push(Object.assign({ x: pos.x, y: pos.y, tg, dmg, sp: 420, delay: 0 }, o));
  switch (c.k) {
    case 'tabby': for (let n = 0; n < (lv === 1 ? 3 : 1); n++) shot({ type: 'yarn', dmg: dmg * (lv === 1 ? .6 : 1), boom: lv === 2 ? 50 : 0, delay: n * .08 }); break;
    case 'frosty': for (let n = 0; n < (lv === 1 ? 3 : 1); n++) shot({ type: 'snow', dmg: dmg * (lv === 1 ? .55 : 1), chill: 2, freeze: lv === 2 ? .6 : 0, delay: n * .08 }); break;
    case 'siamese':
      for (const p of near(range)) if (lv === 2 || p.side === side) { hurt(p, dmg); if (lv >= 1) p.slow = Math.max(p.slow, 1); if (lv === 2) push(p, 8); }
      S.fx.push({ type: 'hiss', side, t: 0, life: .25 }); if (lv === 2) S.fx.push({ type: 'hiss', side: -side, t: 0, life: .25 });
      break;
    case 'ninja': for (const s of lv >= 1 ? [side, -side] : [side]) shot({ type: 'star', x: 0, y: 18, vx: s * 380, tg: null, pierce: 3 + lv * 2, hits: [] }); break;
    case 'chonk':
      for (const p of near(range)) { hurt(p, dmg); if (lv >= 1) stun(p, .6); }
      S.fx.push({ type: 'slam', r: range, t: 0, life: .3 }); S.shake = Math.max(S.shake, .1); break;
    case 'sphynx': {
      const hits = [tg, ...alive().filter(p => p !== tg).sort((a, b) => Math.abs(a.x - tg.x) - Math.abs(b.x - tg.x))].slice(0, [3, 6, 7][lv]);
      for (const p of hits) hurt(p, dmg);
      S.fx.push({ type: 'zap', pts: [pos, ...hits.map(p => ({ x: p.x, y: 16 + (p.P.air || 0) }))], t: 0, life: .16 }); break;
    }
    case 'persian': S.clouds.push({ x: tg.x, t: 0, life: 2.4, tick: 0, dmg: dmg * .5, r: 46 + lv * 14, slow: lv >= 1 }); break;
    case 'kitten': hurt(tg, dmg); if (lv >= 1 && Math.random() < .2) stun(tg, .4); S.fx.push({ type: 'claw', x: tg.x, y: 16 + (tg.P.air || 0), t: 0, life: .12 }); break;
    case 'blackcat':
      for (const p of alive().sort((a, b) => a.curse - b.curse || Math.abs(a.x) - Math.abs(b.x)).slice(0, [1, 3, 5][lv])) { p.curse = 4; hurt(p, dmg); S.fx.push({ type: 'hex', x: p.x, y: 20 + (p.P.air || 0), t: 0, life: .3 }); } break;
    case 'mainecoon':
      for (const p of near(range)) if (lv >= 1 || p.side === side) { hurt(p, dmg); push(p, 26); }
      for (const s of lv >= 1 ? [1, -1] : [side]) S.fx.push({ type: 'swipe', side: s, t: 0, life: .22 });
      if (lv === 2) shot({ type: 'wave', x: 0, y: 14, vx: side * 260, tg: null, pierce: 99, hits: [], dmg: dmg * .7 }); break;
    case 'calico':
      for (const p of near(range)) { hurt(p, dmg); stun(p, .9 + lv * .35); }
      S.fx.push({ type: 'nap', r: range, t: 0, life: .5 }); break;
    case 'lucky': for (const p of alive()) { hurt(p, dmg); S.fx.push({ type: 'coin', x: p.x, y: 20 + (p.P.air || 0), t: 0, life: .3 }); } break;
  }
  return true;
}

// ---------- power pieces, seen from the top ----------
function powerYarn(mul) {
  const dmg = 190 * powMul() * mul * S.mod.yarn;
  for (const s of [1, -1]) S.shots.push({ type: 'big', x: 0, y: 24, vx: 300 * s, dmg, hits: [], pierce: 99, delay: 0, power: 1 });
  sfx('yarn');
}
function powerStampede(n, mul) {
  const dmg = 85 * powMul() * mul * S.mod.nip;
  for (let i = 0; i < n; i++) S.runners.push({ i: i % 6, x: -260 - i * 40, dmg, hits: [] });
  sfx('nip');
}
function powerPaw(mul) {
  S.fx.push({ type: 'paw', x: -120, t: 0, life: .7 }, { type: 'paw', x: 120, t: 0, life: .7 });
  S.pawHits.push({ t: .28, dmg: 520 * powMul() * mul * S.mod.paw }); sfx('power');
}

// ---------- each frame ----------
function stepBattle(dt) {
  S.t += dt;
  const lv = S.level, boss = !!lv.goal.boss;
  // pests arrive
  S.waveT += dt; S.spawnT -= dt;
  if (S.waveT >= BAL.waveLen) {
    S.waveT = 0; S.wave++;
    if (S.endless) endlessWave(); else if (!boss) { float(L.cx, L.topH * .32, 'More pests!', '#fff', 1.2); sfx('wave'); }
  }
  if (S.spawnT <= 0) {
    const mix = S.mix[Math.min(S.mix.length - 1, S.wave)];
    const every = BAL.every / (1 + Math.min(S.wave, 8) * .13) * (S.boss ? 1.7 : 1) * (OPT.cozy ? 1.35 : 1);
    S.spawnT = every * rnd(.75, 1.25);
    spawnPest(pick(mix), S.boss ? -S.boss.side : Math.random() < .5 ? -1 : 1);
  }
  if (boss && !S.bossCame && S.t > 12) { S.bossCame = true; bringBoss(YARDS[lv.yard].boss, 1); }
  if (S.bossWarn) { S.bossWarn.t -= dt; if (S.bossWarn.t <= 0) { const w = S.bossWarn; S.bossWarn = null; S.boss = spawnPest(w.type, 1, w.extra); S.boss.enter = .45; S.boss.x = 330; } }
  if (S.tip) stepTip(dt);

  // cats
  S.frenzy = Math.max(0, S.frenzy - dt);
  S.tower.forEach((c, i) => {
    c.bump = Math.max(0, c.bump - dt); c.crown = Math.max(0, (c.crown || 0) - dt);
    c.en = Math.max(0, c.en - dt / (BAL.drain * S.mod.drain));       // cats get sleepy until you match them again
    c.cd -= dt * S.mod.speed * (S.frenzy > 0 ? 2.5 : .3 + .7 * c.en);
    if (c.cd <= 0) c.cd = fire(c, i) ? CATS[c.k].cd : .1;
  });

  // pests walk
  for (const p of S.pests) {
    p.flash = Math.max(0, p.flash - dt); p.slow = Math.max(0, p.slow - dt); p.curse = Math.max(0, p.curse - dt); p.up = Math.max(0, p.up - dt);
    if (p.hp <= 0) continue;
    if (p.enter > 0) { p.enter -= dt; p.x = 212 + 118 * Math.max(0, p.enter / .45); if (p.enter <= 0) { S.shake = .3; sfx('slam'); for (let i = 0; i < 12; i++) S.sparks.push({ x: wx(p.x) + rnd(-40, 20), y: wy(-6), vx: rnd(-140, 60), vy: rnd(-120, -20), col: '#e8dcc0', r: rnd(3, 6), t: 0, life: .5 }); } continue; }
    if (p.stun > 0) { p.stun -= dt; continue; }
    p.an += dt * 8;
    p.x -= p.side * p.sp * (p.slow > 0 ? .5 : 1) * S.mod.slow * (OPT.cozy ? .7 : 1) * dt;
    if (p.P.boss) { p.atk -= dt; if (p.atk <= 0) { p.atk = OPT.cozy ? 13 : 9; bossAttack(p); } }
    if (p.P.litter && Math.abs(p.x) < 60) { throwJunk(1, 'p_trash', wx(p.x), wy(70)); p.hp = 0; p.gone = true; continue; }
    if (Math.abs(p.x) < 30) reachBox(p);
  }
  stepShots(dt);
}
function reachBox(p) {
  S.hearts -= p.P.boss ? 2 : 1; S.shake = .3; S.hurtT = .35; sfx('hurt');
  for (const c of S.tower) c.en *= .5;
  if (S.hearts > 0) S.tip = { from: p.side, a: 0, moves: 0, t: 0 };       // The Wobble
  if (p.P.boss) p.x = p.side * 170; else p.hp = 0;
  if (S.hearts <= 0) { S.hearts = 0; finish('lose'); }
}
function bringBoss(type, extra) {
  S.bossWarn = { type, extra, t: .75 };
  float(0, 0, PESTS[type].name + '!', '#ff7b7b', 1.8); sfx('boss'); music('boss');
}
function bossAttack(p) {                    // bosses take turns: throw things, then their own trick
  p.turn = (p.turn || 0) + 1;
  if (p.turn % 2 === 0 && !S.trick) { startTrick(p.P.trick); return; }
  const a = p.P.attack;
  if (a === 'bark') { for (const c of S.tower) c.en *= .55; S.shake = .3; sfx('dog'); }
  else throwJunk(a === 'bubble' ? 4 : 2, { trash: 'p_trash', crate: 'crate', bubble: 'fx_bubble' }[a], wx(p.x), wy(50));
  float(0, 0, p.P.name + ' ' + p.P.say, '#ffb0b0', 1.5);
}
function stepShots(dt) {
  for (const s of S.shots) {
    if (s.delay > 0) { s.delay -= dt; continue; }
    if (s.tg) {
      if (s.tg.hp <= 0) { const n = nearest(260); if (n) s.tg = n; else { s.done = 1; continue; } }
      const dx = s.tg.x - s.x, dy = 16 + (s.tg.P.air || 0) - s.y, d = Math.hypot(dx, dy), st = s.sp * dt;
      if (d <= st + 8) {
        hurt(s.tg, s.dmg); s.done = 1;
        if (s.chill) s.tg.slow = Math.max(s.tg.slow, s.chill);
        if (s.freeze) stun(s.tg, s.freeze);
        if (s.boom) { for (const p of alive()) if (p !== s.tg && Math.abs(p.x - s.tg.x) < s.boom) hurt(p, s.dmg * .6); S.fx.push({ type: 'puff', x: s.tg.x, y: 14, t: 0, life: .25, big: 1 }); }
      } else { s.x += dx / d * st; s.y += dy / d * st; }
    } else {
      s.x += s.vx * dt;
      for (const p of alive()) if (!s.hits.includes(p) && Math.abs(p.x - s.x) < p.P.w * .45) { hurt(p, s.dmg, s.power); s.hits.push(p); if (s.hits.length >= s.pierce) { s.done = 1; break; } }
      if (Math.abs(s.x) > 250) s.done = 1;
    }
  }
  for (const r of S.runners) {
    r.x += 430 * dt;
    for (const p of alive()) if (!r.hits.includes(p) && Math.abs(p.x - r.x) < 34) { hurt(p, r.dmg, 1); stun(p, 1); r.hits.push(p); }
  }
  for (const c of S.clouds) {
    c.t += dt; c.tick -= dt;
    if (c.tick <= 0) { c.tick = .4; for (const p of alive()) if (Math.abs(p.x - c.x) < c.r) { hurt(p, c.dmg); if (c.slow) p.slow = Math.max(p.slow, .6); } }
  }
  for (const h of S.pawHits) { h.t -= dt; if (h.t <= 0) { S.shake = .5; sfx('slam'); for (const p of alive()) { hurt(p, h.dmg, 1); stun(p, 1.5); } } }
  for (const f of S.fx) f.t += dt;
  S.pawHits = S.pawHits.filter(h => h.t > 0);
  S.shots = S.shots.filter(s => !s.done);
  S.runners = S.runners.filter(r => r.x < 280);
  S.clouds = S.clouds.filter(c => c.t < c.life);
  S.fx = S.fx.filter(f => f.t < f.life);
  S.pests = S.pests.filter(p => p.hp > 0);
}
