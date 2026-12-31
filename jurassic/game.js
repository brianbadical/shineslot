// Jurassic Snack Attack - playtest v1: board drawing, input, caveman scene, meter.
{
  const $ = (id) => document.getElementById(id);
  const boardCv = $('board'), bctx = boardCv.getContext('2d');
  const sceneCv = $('scene'), sctx = sceneCv.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DPR = Math.min(3, window.devicePixelRatio || 1);
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  const KEY = 'jsa-v1-';

  let b, startCopy, T = 56, anim = null, flashes = [], hunts = [], fedUntil = 0, idleAt = performance.now(), down = null;
  let mode = store.get(KEY + 'mode') === 'rows' ? 'rows' : 'slide';

  // ---- game flow -------------------------------------------------------------
  function newDig(seed) {
    b = JSA.newBoard(mode, seed ?? (Math.floor(Math.random() * 1e9) + 1));
    startCopy = JSA.clone(b);
    begin();
  }
  function begin() {
    anim = null; flashes = []; hunts = []; fedUntil = 0; idleAt = performance.now() - 6000;
    $('endOver').classList.remove('on');
    layout(); targets(); meter(true); hud();
    $('note').textContent = mode === 'slide' ? 'Placeholder art by Claude; real art comes from Dot. Movement: slide into holes.' : 'Placeholder art by Claude; real art comes from Dot. Movement: shift rows and columns.';
    save();
  }
  function doMove(m) {
    const res = JSA.play(b, m);
    if (!res) return false;
    idleAt = performance.now();
    anim = { t0: performance.now(), dur: reduce ? 1 : 140, map: new Map(res.moved.map((v) => [v.id, v])) };
    for (const f of res.found) {
      flashes.push({ ...f, t0: performance.now() + 140 });
      hunts.push({ dino: f.dino, t0: performance.now() + 500, meat: f.meat, done: false });
    }
    hud(); targets(); save();
    if (b.over === 'lost' && !res.found.length) setTimeout(() => end(), 500);
    return true;
  }
  function end() {
    const won = b.over === 'won';
    $('endTitle').textContent = won ? 'Family fed!' : 'Still hungry';
    $('endText').textContent = won ? `The fire is lit and dinner is served. ${b.moves} moves, ${b.limit - b.moves} to spare.` : 'Out of moves. Some bones are still in the dirt.';
    $('again').textContent = won ? 'Next dig' : 'New dig';
    $('endOver').classList.add('on');
  }

  // ---- hud -------------------------------------------------------------------
  function hud() { $('moves').firstChild.nodeValue = String(Math.max(0, b.limit - b.moves)); }
  let shownMeat = 0;
  function meter(reset) {
    if (reset) shownMeat = b.meat - hunts.filter((h) => !h.done).reduce((a, h) => a + h.meat, 0);
    $('fill').style.height = Math.min(100, (shownMeat / b.goal) * 100) + '%';
    $('meatTxt').textContent = `${shownMeat}/${b.goal}`;
  }
  function targets() {
    const box = $('targets'); box.textContent = '';
    for (const [key, count] of JSA.LEVEL.dig) {
      const d = JSA.DINOS[key], built = b.built.filter((k) => k === key).length;
      const el = document.createElement('div'); el.className = 'tg' + (built >= count ? ' done' : '');
      const cv = document.createElement('canvas'); cv.width = 108; cv.height = 60;
      const c = cv.getContext('2d'), s = Math.min(108 / d.w, 60 / d.h);
      c.drawImage(ART.skeleton(key, 64), (108 - d.w * s) / 2, (60 - d.h * s) / 2, d.w * s, d.h * s);
      const t = document.createElement('span'); t.textContent = `${d.short} ${built}/${count} · ${d.meat} meat`;
      el.append(cv, t); box.append(el);
    }
  }

  // ---- layout ----------------------------------------------------------------
  function layout() {
    const wrap = boardCv.parentElement, top = wrap.getBoundingClientRect().top;
    const wAvail = wrap.clientWidth, hAvail = window.innerHeight - top - 96;
    T = Math.max(36, Math.min(76, Math.floor(Math.min(wAvail / b.W, hAvail / b.H))));
    boardCv.width = b.W * T * DPR; boardCv.height = b.H * T * DPR;
    boardCv.style.width = b.W * T + 'px'; boardCv.style.height = b.H * T + 'px';
    sceneCv.width = sceneCv.clientWidth * DPR; sceneCv.height = sceneCv.clientHeight * DPR;
  }
  const ro = new ResizeObserver(() => b && layout()); ro.observe(document.body);

  // ---- board drawing ---------------------------------------------------------
  function drawBoard(now) {
    const c = bctx; c.setTransform(DPR, 0, 0, DPR, 0, 0);
    c.clearRect(0, 0, b.W * T, b.H * T);
    c.fillStyle = '#24160c'; c.fillRect(0, 0, b.W * T, b.H * T);
    let k = 1;
    if (anim) { k = Math.min(1, (now - anim.t0) / anim.dur); k = 1 - (1 - k) ** 3; if (k >= 1) anim = null; }
    for (let y = 0; y < b.H; y++) for (let x = 0; x < b.W; x++) {
      const cell = JSA.at(b, x, y);
      let px = x, py = y;
      const mv = anim && anim.map.get(cell.id);
      if (mv && k < 1) { px = mv.from[0] + (mv.to[0] - mv.from[0]) * k; py = mv.from[1] + (mv.to[1] - mv.from[1]) * k; }
      ART.tile(c, cell, px * T, py * T, T, false);
    }
    for (const f of flashes) { // a finished skeleton glows and lifts off the board
      const t = (now - f.t0) / 700;
      if (t < 0 || t > 1) continue;
      const d = JSA.DINOS[f.dino], w = d.w * T, h = d.h * T;
      c.save(); c.globalAlpha = 1 - t; c.translate(f.x * T + w / 2, f.y * T + h / 2 - t * T * 0.6); c.scale(1 + t * 0.25, 1 + t * 0.25);
      c.shadowColor = '#ffe27a'; c.shadowBlur = T * 0.5;
      c.drawImage(ART.skeleton(f.dino, T), -w / 2, -h / 2, w, h); c.restore();
    }
    flashes = flashes.filter((f) => now - f.t0 < 700);
    drawHint(c, now);
  }

  // show, don't tell: a ghost finger plays the next good move when the player is idle
  function drawHint(c, now) {
    if (b.over || !b.solution || !b.solution.length || now - idleAt < 7000) return;
    const m = b.solution[0], t = ((now - idleAt - 7000) % 1600) / 1600;
    let fx, fy, tx, ty;
    if (m.k === 's') { [fx, fy] = m.from; [tx, ty] = m.to; }
    else if (m.axis === 'row') { fx = 2.5 - m.d; tx = 2.5 + m.d; fy = ty = m.i; }
    else { fy = 3 - m.d; ty = 3 + m.d; fx = tx = m.i; }
    const e = Math.min(1, t * 1.6), x = (fx + (tx - fx) * e + 0.5) * T, y = (fy + (ty - fy) * e + 0.5) * T;
    c.save(); c.globalAlpha = t < 0.8 ? 0.9 : (1 - t) * 4.5;
    c.beginPath(); c.arc(x, y, T * 0.22, 0, 7); c.fillStyle = '#ffffffd0'; c.fill();
    c.lineWidth = 3; c.strokeStyle = '#2b1b10'; c.stroke();
    c.beginPath(); c.arc(x, y, T * (0.3 + 0.1 * Math.sin(t * 12)), 0, 7); c.strokeStyle = '#ffffff70'; c.stroke();
    c.restore();
  }

  // ---- input -----------------------------------------------------------------
  function cellAt(e) { const r = boardCv.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / T), Math.floor((e.clientY - r.top) / T)]; }
  boardCv.addEventListener('pointerdown', (e) => { if (b.over) return; down = { x: e.clientX, y: e.clientY, cell: cellAt(e) }; boardCv.setPointerCapture(e.pointerId); });
  boardCv.addEventListener('pointerup', (e) => {
    if (!down || b.over) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y, [cx, cy] = down.cell; down = null;
    if (cx < 0 || cy < 0 || cx >= b.W || cy >= b.H) return;
    const far = Math.hypot(dx, dy) > Math.max(12, T * 0.25);
    const dir = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
    if (b.mode === 'slide') {
      if (far) { doMove({ k: 's', from: [cx, cy], to: [cx + dir[0], cy + dir[1]] }); return; }
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (doMove({ k: 's', from: [cx, cy], to: [cx + ox, cy + oy] })) return;
    } else if (far) {
      doMove(dir[0] ? { k: 'r', axis: 'row', i: cy, d: dir[0] } : { k: 'r', axis: 'col', i: cx, d: dir[1] });
    }
  });
  boardCv.addEventListener('pointercancel', () => { down = null; });

  // ---- scene -----------------------------------------------------------------
  function drawScene(now) {
    const c = sctx, W = sceneCv.width / DPR, H = sceneCv.height / DPR, t = now / 1000;
    c.setTransform(DPR, 0, 0, DPR, 0, 0);
    const sky = c.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#3b1f4f'); sky.addColorStop(0.6, '#c9573a'); sky.addColorStop(1, '#f0a24a');
    c.fillStyle = sky; c.fillRect(0, 0, W, H);
    c.fillStyle = '#5a2c3d'; c.beginPath(); c.moveTo(0, H * 0.7);
    for (let x = 0; x <= W; x += W / 8) c.lineTo(x, H * (0.45 + 0.12 * Math.sin(x * 0.03 + 1)));
    c.lineTo(W, H); c.lineTo(0, H); c.fill();
    c.beginPath(); c.arc(W * 0.78, H * 0.3, H * 0.11, 0, 7); c.fillStyle = '#ffd98a'; c.fill();
    const g = H * 0.8;
    c.fillStyle = '#3d2a17'; c.fillRect(0, g, W, H - g);
    c.fillStyle = '#4e7a2e'; c.fillRect(0, g, W, 5);
    c.fillStyle = '#2a1b10'; c.beginPath(); c.ellipse(26, g, 46, H * 0.42, 0, Math.PI, 0); c.fill(); // cave
    c.fillStyle = '#120a05'; c.beginPath(); c.ellipse(26, g, 26, H * 0.28, 0, Math.PI, 0); c.fill();

    const won = b.over === 'won' && !hunts.some((h) => !h.done);
    const happy = won || now < fedUntil;
    const s = H * 0.3, fx = W * 0.44;
    const hop = (i) => happy && !reduce ? Math.abs(Math.sin(t * 7 + i)) * s * 0.18 : 0;
    ART.person(c, 70, g - hop(0), s, { fur: '#a0612f', hair: '#4a2a14', mood: happy ? 'happy' : 'sad' });
    ART.person(c, 98, g - hop(1), s * 0.66, { fur: '#8b5a2b', mood: happy ? 'happy' : 'sad' });
    ART.person(c, 120, g - hop(2), s * 0.58, { fur: '#b07a3e', hair: '#6b3a1c', mood: happy ? 'happy' : 'sad' });
    if (!happy && Math.floor(t / 3) % 2 === 0) { // hungry thought bubble
      c.fillStyle = '#ffffffe0'; c.beginPath(); c.ellipse(112, g - s * 1.75, s * 0.42, s * 0.3, 0, 0, 7); c.fill();
      c.beginPath(); c.arc(100, g - s * 1.3, s * 0.06, 0, 7); c.fill();
      ART.drumstick(c, 112, g - s * 1.75, s * 0.5);
    }
    ART.fire(c, fx, g, s * 0.9, t, won);

    // the main caveman rubs sticks by the fire, or runs a hunt
    const hunt = hunts.find((h) => !h.done && now >= h.t0);
    let mx = fx + s * 0.9, mArm = Math.sin(t * 14) * 0.5 - 0.3;
    if (hunt) {
      const ht = (now - hunt.t0) / 1000, dxp = W - Math.max(70, s * 2.4);
      const rise = Math.min(1, ht / 0.4);
      if (ht < 1.5) ART.liveDino(c, hunt.dino, dxp, g, hunt.dino === 'trike' ? s * 0.95 : s * 0.8, rise);
      const run = Math.min(1, Math.max(0, (ht - 0.4) / 0.7));
      mx = fx + s * 0.9 + (dxp - s * 1.3 - fx - s * 0.9) * run; mArm = -0.6 + Math.sin(ht * 20) * 0.2;
      ART.person(c, mx - s * 0.6, g, s * 0.95, { fur: '#6d4a2a', spear: true, arm: mArm });
      if (ht > 1.1 && ht < 1.7) { // dust cloud
        const k = (ht - 1.1) / 0.6;
        for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(dxp + Math.cos(i) * s * 0.5 * (0.5 + k), g - s * 0.5 + Math.sin(i * 2) * s * 0.3, s * (0.25 + k * 0.2), 0, 7); c.fillStyle = `rgba(220,190,150,${0.85 - k * 0.7})`; c.fill(); }
      }
      if (ht > 1.6 && ht < 2.3) { const k = (ht - 1.6) / 0.7; ART.drumstick(c, dxp + (W - 12 - dxp) * k, g - s * 0.6 - Math.sin(k * Math.PI) * H * 0.4, s * 0.6); }
      if (ht >= 2.3) { hunt.done = true; shownMeat += hunt.meat; meter(); fedUntil = now + 1800; const next = hunts.find((h) => !h.done); if (next) next.t0 = Math.max(next.t0, now + 200); else if (b.over) setTimeout(end, b.over === 'won' ? 1200 : 300); }
    }
    ART.person(c, mx, g, s, { fur: '#8b5a2b', hair: '#2b1a10', mood: happy ? 'happy' : 'sad', arm: mArm, stick: !hunt, spear: !!hunt });
    if (!hunt && !won && !reduce && Math.sin(t * 14) > 0.95) { c.fillStyle = '#ffcf6b'; c.fillRect(fx + s * 0.35, g - s * 0.35, 3, 3); }
  }

  function frame(now) { if (b) { drawBoard(now); drawScene(now); } requestAnimationFrame(frame); }

  // ---- settings, end card, saving ----------------------------------------------
  function openSet() { $(mode === 'rows' ? 'mRows' : 'mSlide').checked = true; $('setOver').classList.add('on'); }
  $('setBtn').addEventListener('click', openSet);
  $('closeSet').addEventListener('click', () => $('setOver').classList.remove('on'));
  for (const id of ['mSlide', 'mRows']) $(id).addEventListener('change', (e) => { mode = e.target.value; store.set(KEY + 'mode', mode); $('setOver').classList.remove('on'); newDig(); });
  $('newDig').addEventListener('click', () => { $('setOver').classList.remove('on'); newDig(); });
  $('again').addEventListener('click', () => newDig());
  $('retry').addEventListener('click', () => { b = JSA.clone(startCopy); JSA.syncIds(b); begin(); });

  function save() { store.set(KEY + 'game', JSON.stringify({ b, startCopy })); }
  function start(data) {
    let saved = data && data.b ? data : null;
    if (!saved) { try { saved = JSON.parse(store.get(KEY + 'game') || 'null'); } catch (e) { saved = null; } }
    if (saved && saved.b && saved.b.cells && saved.b.mode === mode && !saved.b.over) {
      b = saved.b; startCopy = saved.startCopy || JSA.clone(b); JSA.syncIds(startCopy); JSA.syncIds(b); begin();
    } else newDig();
    requestAnimationFrame(frame);
  }
  window.claude?.hot?.snapshot?.(() => ({ b, startCopy }));
  window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
  window.__jsa = { get b() { return b; }, doMove, newDig };
}
