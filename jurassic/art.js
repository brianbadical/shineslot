// Jurassic Snack Attack - placeholder art drawn in code. Dot (ChatGPT) owns the real art;
// these drawings only exist so the playtest reads. Swap each function for Dot's images later.
(function () {
  'use strict';
  const BONE = '#f3e8cf', BONE_SH = '#d6c39c', LINE = '#4a3523';

  function stroke(c, S) { c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = LINE; c.lineWidth = Math.max(1.5, S * 0.035); }
  function fillLine(c, S) { c.fillStyle = BONE; c.fill(); stroke(c, S); c.stroke(); }

  // a long bone with knobbed ends
  function longBone(c, S, x1, y1, x2, y2, w) {
    const a = Math.atan2(y2 - y1, x2 - x1), len = Math.hypot(x2 - x1, y2 - y1);
    c.save(); c.translate(x1, y1); c.rotate(a);
    c.beginPath();
    c.moveTo(0, -w * 0.45); c.lineTo(len, -w * 0.45); c.arc(len, -w * 0.45, w * 0.45, -Math.PI / 2, Math.PI / 2);
    c.lineTo(len, w * 0.45); c.arc(len, w * 0.45, w * 0.45, -Math.PI / 2, Math.PI / 2);
    c.lineTo(0, w * 0.45); c.arc(0, w * 0.45, w * 0.45, Math.PI / 2, Math.PI * 1.5);
    c.arc(0, -w * 0.45, w * 0.45, Math.PI / 2, Math.PI * 1.5);
    c.closePath(); fillLine(c, S);
    c.beginPath(); c.moveTo(w * 0.6, w * 0.12); c.lineTo(len - w * 0.6, w * 0.12); c.strokeStyle = BONE_SH; c.lineWidth = w * 0.22; c.stroke();
    c.restore();
  }
  function vertebra(c, S, x, y, r) {
    c.beginPath(); c.ellipse(x, y, r, r * 0.8, 0, 0, Math.PI * 2); fillLine(c, S);
    c.beginPath(); c.moveTo(x, y - r * 0.8); c.lineTo(x - r * 0.25, y - r * 1.7); c.lineTo(x + r * 0.35, y - r * 1.6); c.closePath(); fillLine(c, S);
  }
  function spine(c, S, pts, r0, r1) { // points along a curve, radius tapers r0 -> r1
    const n = pts.length;
    pts.forEach(([x, y], i) => vertebra(c, S, x, y, r0 + (r1 - r0) * (i / Math.max(1, n - 1))));
  }
  function rib(c, S, x, y, dx, dy, w) {
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + dx * 1.1, y + dy * 0.35, x + dx * 0.55, y + dy);
    c.strokeStyle = LINE; c.lineWidth = w + Math.max(1.5, S * 0.035) * 2; c.lineCap = 'round'; c.stroke();
    c.strokeStyle = BONE; c.lineWidth = w; c.stroke();
  }
  function crack(c, S, x, y, s) {
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + s * 0.4, y + s * 0.3); c.lineTo(x + s * 0.2, y + s * 0.7); c.lineTo(x + s * 0.6, y + s);
    c.strokeStyle = '#8a6d4a'; c.lineWidth = Math.max(1, S * 0.015); c.stroke();
  }
  function socket(c, x, y, r) { c.beginPath(); c.ellipse(x, y, r, r * 0.85, 0, 0, Math.PI * 2); c.fillStyle = '#3a271a'; c.fill(); }

  // Compsognathus, 3 tiles wide x 1 tall, facing left
  function compy(c, S) {
    const sp = []; for (let i = 0; i < 14; i++) { const t = i / 13; sp.push([S * (0.95 + t * 1.95), S * (0.46 + 0.06 * Math.sin(t * 3) + t * 0.04)]); }
    longBone(c, S, S * 1.85, S * 0.52, S * 1.62, S * 0.76, S * 0.08);
    longBone(c, S, S * 1.62, S * 0.76, S * 1.86, S * 0.93, S * 0.06);
    for (let i = 0; i < 5; i++) rib(c, S, S * (1.05 + i * 0.15), S * 0.48, S * 0.02, S * (0.3 - i * 0.03), S * 0.035);
    spine(c, S, sp, S * 0.055, S * 0.02);
    longBone(c, S, S * 1.12, S * 0.56, S * 1.05, S * 0.72, S * 0.04);
    spine(c, S, [[S * 0.62, S * 0.4], [S * 0.74, S * 0.42], [S * 0.86, S * 0.44]], S * 0.05, S * 0.055);
    c.beginPath(); // skull
    c.moveTo(S * 0.06, S * 0.42); c.quadraticCurveTo(S * 0.15, S * 0.22, S * 0.42, S * 0.24); c.quadraticCurveTo(S * 0.6, S * 0.26, S * 0.6, S * 0.4);
    c.quadraticCurveTo(S * 0.55, S * 0.52, S * 0.36, S * 0.5); c.lineTo(S * 0.08, S * 0.46); c.closePath(); fillLine(c, S);
    c.beginPath(); c.moveTo(S * 0.1, S * 0.5); c.lineTo(S * 0.42, S * 0.54); c.lineTo(S * 0.4, S * 0.6); c.lineTo(S * 0.14, S * 0.56); c.closePath(); fillLine(c, S);
    for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(S * (0.13 + i * 0.05), S * 0.47); c.lineTo(S * (0.145 + i * 0.05), S * 0.51); c.strokeStyle = LINE; c.lineWidth = 1.5; c.stroke(); }
    socket(c, S * 0.43, S * 0.34, S * 0.06); socket(c, S * 0.25, S * 0.37, S * 0.035);
    crack(c, S, S * 0.32, S * 0.27, S * 0.1); crack(c, S, S * 2.3, S * 0.44, S * 0.08);
  }

  // Triceratops, 3 tiles wide x 2 tall, facing left
  function trike(c, S) {
    // legs behind the body
    longBone(c, S, S * 1.5, S * 1.15, S * 1.4, S * 1.55, S * 0.13);
    longBone(c, S, S * 1.4, S * 1.55, S * 1.48, S * 1.9, S * 0.1);
    longBone(c, S, S * 2.25, S * 1.0, S * 2.36, S * 1.48, S * 0.15);
    longBone(c, S, S * 2.36, S * 1.48, S * 2.26, S * 1.9, S * 0.11);
    [[1.38, 1.93], [2.18, 1.93]].forEach(([x, y]) => { c.beginPath(); c.ellipse(S * x + S * 0.1, S * y, S * 0.14, S * 0.05, 0, 0, Math.PI * 2); fillLine(c, S); });
    for (let i = 0; i < 7; i++) rib(c, S, S * (1.4 + i * 0.12), S * (0.72 - Math.sin((i / 6) * Math.PI) * 0.12), S * 0.03, S * (0.55 - Math.abs(i - 3) * 0.05), S * 0.055);
    c.beginPath(); c.ellipse(S * 2.22, S * 0.92, S * 0.22, S * 0.13, -0.3, 0, Math.PI * 2); fillLine(c, S); // hip
    const sp = []; for (let i = 0; i < 12; i++) { const t = i / 11; sp.push([S * (1.32 + t * 0.95), S * (0.72 - Math.sin(t * Math.PI) * 0.14)]); }
    spine(c, S, sp, S * 0.075, S * 0.07);
    const tl = []; for (let i = 0; i < 9; i++) { const t = i / 8; tl.push([S * (2.32 + t * 0.62), S * (0.8 + t * 0.32)]); }
    spine(c, S, tl, S * 0.065, S * 0.025);
    // frill
    c.beginPath(); c.arc(S * 0.86, S * 0.86, S * 0.62, Math.PI * 0.95, Math.PI * 2.15); c.closePath(); fillLine(c, S);
    for (let i = 0; i < 9; i++) { const a = Math.PI * (1 + i * 0.13); c.beginPath(); c.arc(S * 0.86 + Math.cos(a) * S * 0.6, S * 0.86 + Math.sin(a) * S * 0.6, S * 0.05, 0, Math.PI * 2); fillLine(c, S); }
    socket(c, S * 0.95, S * 0.62, S * 0.12); socket(c, S * 0.68, S * 0.55, S * 0.1);
    // skull and beak
    c.beginPath(); c.moveTo(S * 1.12, S * 0.86); c.quadraticCurveTo(S * 1.0, S * 1.35, S * 0.55, S * 1.4);
    c.lineTo(S * 0.12, S * 1.36); c.quadraticCurveTo(S * 0.06, S * 1.18, S * 0.22, S * 1.04); c.quadraticCurveTo(S * 0.5, S * 0.86, S * 1.12, S * 0.86); fillLine(c, S);
    c.beginPath(); c.moveTo(S * 0.18, S * 1.36); c.lineTo(S * 0.6, S * 1.42); c.quadraticCurveTo(S * 0.7, S * 1.6, S * 0.42, S * 1.56); c.lineTo(S * 0.2, S * 1.46); c.closePath(); fillLine(c, S);
    socket(c, S * 0.62, S * 1.05, S * 0.075); socket(c, S * 0.3, S * 1.18, S * 0.05);
    // horns
    const horn = (x, y, tx, ty, w) => { c.beginPath(); c.moveTo(x - w, y); c.quadraticCurveTo((x + tx) / 2 - w * 0.3, (y + ty) / 2, tx, ty); c.quadraticCurveTo((x + tx) / 2 + w * 0.6, (y + ty) / 2 + w * 0.4, x + w, y + w * 0.4); c.closePath(); fillLine(c, S); };
    horn(S * 0.62, S * 0.92, S * 0.05, S * 0.45, S * 0.08);
    horn(S * 0.78, S * 0.9, S * 0.3, S * 0.32, S * 0.07);
    horn(S * 0.2, S * 1.06, S * 0.08, S * 0.88, S * 0.04);
    crack(c, S, S * 0.95, S * 1.0, S * 0.14); crack(c, S, S * 1.7, S * 0.55, S * 0.1); crack(c, S, S * 2.3, S * 1.55, S * 0.12);
  }

  const DRAW = { compy, trike };
  const SLAB = { compy: ['#cfae73', '#b48e52'], trike: ['#93aaa4', '#76908a'] };

  // Whole skeleton pictures, cached per tile size; board tiles are slices of these.
  const cache = {};
  function skeleton(key, S) {
    const id = key + S;
    if (cache[id]) return cache[id];
    const d = JSA.DINOS[key], cv = document.createElement('canvas');
    cv.width = d.w * S; cv.height = d.h * S;
    DRAW[key](cv.getContext('2d'), S);
    return (cache[id] = cv);
  }

  function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); }

  // seeded speckles so a dirt tile looks the same every frame
  function speck(id) { let s = id * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }

  function tile(c, cell, x, y, S, glow) {
    const p = S * 0.04, r = S * 0.16;
    if (cell.t === 'hole') { rr(c, x + p, y + p, S - p * 2, S - p * 2, r); c.fillStyle = '#140b05'; c.fill(); return; }
    if (cell.t === 'dirt') {
      rr(c, x + p, y + p, S - p * 2, S - p * 2, r); c.fillStyle = '#6e4526'; c.fill();
      const rn = speck(cell.id);
      for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(x + p * 2 + rn() * (S - p * 4), y + p * 2 + rn() * (S - p * 4), S * (0.02 + rn() * 0.04), 0, Math.PI * 2); c.fillStyle = i % 2 ? '#553319' : '#86593a'; c.fill(); }
      c.fillStyle = '#ffffff10'; c.fillRect(x + p, y + p, S - p * 2, S * 0.12);
      return;
    }
    const [a, b] = SLAB[cell.dino];
    rr(c, x + p, y + p, S - p * 2, S - p * 2, r);
    const g = c.createLinearGradient(x, y, x, y + S); g.addColorStop(0, a); g.addColorStop(1, b);
    c.fillStyle = g; c.fill();
    if (glow) { c.lineWidth = S * 0.08; c.strokeStyle = '#ffe27a'; c.stroke(); }
    const d = JSA.DINOS[cell.dino], [px, py] = d.parts[cell.part];
    c.save(); rr(c, x + p, y + p, S - p * 2, S - p * 2, r); c.clip();
    c.drawImage(skeleton(cell.dino, S), px * S, py * S, S, S, x, y, S, S);
    c.restore();
  }

  // ---- scene ---------------------------------------------------------------
  function person(c, x, y, s, o) {
    const sk = '#e2a877', fur = o.fur || '#8b5a2b';
    c.save(); c.translate(x, y); if (o.flip) c.scale(-1, 1);
    c.fillStyle = '#5b3a1d';
    c.fillRect(-s * 0.22, -s * 0.35, s * 0.14, s * 0.35); c.fillRect(s * 0.06, -s * 0.35, s * 0.14, s * 0.35); // legs
    c.beginPath(); c.ellipse(0, -s * 0.62, s * 0.34, s * 0.36, 0, 0, Math.PI * 2); c.fillStyle = fur; c.fill(); // body
    c.beginPath(); c.moveTo(-s * 0.3, -s * 0.5); c.lineTo(-s * 0.2, -s * 0.3); c.lineTo(-s * 0.05, -s * 0.48); c.lineTo(s * 0.1, -s * 0.3); c.lineTo(s * 0.3, -s * 0.48); c.lineTo(s * 0.3, -s * 0.6); c.fillStyle = fur; c.fill();
    c.fillStyle = '#00000030'; c.beginPath(); c.arc(-s * 0.1, -s * 0.7, s * 0.05, 0, 7); c.arc(s * 0.12, -s * 0.55, s * 0.04, 0, 7); c.fill();
    c.beginPath(); c.arc(0, -s * 1.12, s * 0.26, 0, Math.PI * 2); c.fillStyle = sk; c.fill(); // head
    c.beginPath(); c.arc(0, -s * 1.2, s * 0.27, Math.PI * 1.02, Math.PI * 1.98); c.fillStyle = o.hair || '#2b1a10'; c.fill();
    c.fillStyle = '#1b100a'; c.beginPath(); c.arc(-s * 0.09, -s * 1.12, s * 0.035, 0, 7); c.arc(s * 0.09, -s * 1.12, s * 0.035, 0, 7); c.fill();
    c.beginPath(); c.lineWidth = s * 0.04; c.strokeStyle = '#1b100a';
    if (o.mood === 'happy') c.arc(0, -s * 1.04, s * 0.09, 0.2, Math.PI - 0.2); else c.arc(0, -s * 0.94, s * 0.08, Math.PI + 0.4, -0.4);
    c.stroke();
    if (o.arm !== undefined) { c.save(); c.translate(s * 0.25, -s * 0.75); c.rotate(o.arm); c.fillStyle = sk; c.fillRect(0, -s * 0.05, s * 0.36, s * 0.1); if (o.spear) { c.fillStyle = '#7a5530'; c.fillRect(s * 0.1, -s * 0.03, s * 0.9, s * 0.06); c.beginPath(); c.moveTo(s * 1.0, -s * 0.1); c.lineTo(s * 1.2, 0); c.lineTo(s * 1.0, s * 0.1); c.fillStyle = '#9aa3a8'; c.fill(); } else if (o.stick) { c.fillStyle = '#7a5530'; c.fillRect(s * 0.3, -s * 0.25, s * 0.06, s * 0.5); } c.restore(); }
    c.restore();
  }

  function fire(c, x, y, s, t, lit) {
    for (let i = 0; i < 6; i++) { c.beginPath(); c.ellipse(x - s * 0.5 + i * s * 0.2, y, s * 0.12, s * 0.08, 0, 0, 7); c.fillStyle = i % 2 ? '#7d7d7d' : '#9a9a9a'; c.fill(); }
    c.save(); c.translate(x, y - s * 0.05);
    c.fillStyle = '#6b4321'; c.rotate(0.35); c.fillRect(-s * 0.4, -s * 0.06, s * 0.8, s * 0.12); c.rotate(-0.7); c.fillRect(-s * 0.4, -s * 0.06, s * 0.8, s * 0.12);
    c.restore();
    if (!lit) return;
    for (let i = 0; i < 3; i++) {
      const h = s * (0.8 - i * 0.18) * (1 + 0.12 * Math.sin(t * 9 + i * 2));
      c.beginPath(); c.moveTo(x - s * (0.3 - i * 0.08), y - s * 0.05); c.quadraticCurveTo(x - s * 0.25, y - h * 0.6, x + Math.sin(t * 6 + i) * s * 0.06, y - h);
      c.quadraticCurveTo(x + s * 0.25, y - h * 0.6, x + s * (0.3 - i * 0.08), y - s * 0.05); c.closePath();
      c.fillStyle = ['#ff7b1c', '#ffb534', '#fff1a6'][i]; c.fill();
    }
  }

  function liveDino(c, key, x, y, s, rise) { // revived dinosaur, simple cartoon shape
    const col = key === 'trike' ? '#4d9b8f' : '#7fbf4a', dark = key === 'trike' ? '#2f6b62' : '#4f8a2a';
    c.save(); c.translate(x, y + (1 - rise) * s * 1.2); c.globalAlpha = Math.min(1, rise * 1.5);
    if (key === 'trike') {
      c.fillStyle = dark; c.fillRect(-s * 0.5, -s * 0.35, s * 0.2, s * 0.35); c.fillRect(s * 0.3, -s * 0.35, s * 0.2, s * 0.35);
      c.beginPath(); c.ellipse(0, -s * 0.55, s * 0.75, s * 0.4, 0, 0, 7); c.fillStyle = col; c.fill();
      c.beginPath(); c.moveTo(s * 0.7, -s * 0.6); c.lineTo(s * 1.3, -s * 0.4); c.lineTo(s * 0.7, -s * 0.4); c.fill();
      c.beginPath(); c.arc(-s * 0.85, -s * 0.75, s * 0.4, Math.PI * 0.9, Math.PI * 2.1); c.fillStyle = dark; c.fill();
      c.beginPath(); c.ellipse(-s * 0.95, -s * 0.55, s * 0.32, s * 0.24, 0, 0, 7); c.fillStyle = col; c.fill();
      c.fillStyle = '#f3e8cf'; c.beginPath(); c.moveTo(-s * 0.95, -s * 0.75); c.lineTo(-s * 1.4, -s * 1.1); c.lineTo(-s * 1.0, -s * 0.68); c.fill();
      c.beginPath(); c.moveTo(-s * 1.2, -s * 0.6); c.lineTo(-s * 1.4, -s * 0.75); c.lineTo(-s * 1.25, -s * 0.52); c.fill();
      c.fillStyle = '#111'; c.beginPath(); c.arc(-s * 0.95, -s * 0.62, s * 0.05, 0, 7); c.fill();
    } else {
      c.fillStyle = dark; c.fillRect(-s * 0.05, -s * 0.3, s * 0.08, s * 0.3); c.fillRect(s * 0.12, -s * 0.3, s * 0.08, s * 0.3);
      c.beginPath(); c.ellipse(s * 0.1, -s * 0.42, s * 0.28, s * 0.18, 0, 0, 7); c.fillStyle = col; c.fill();
      c.beginPath(); c.moveTo(s * 0.3, -s * 0.48); c.lineTo(s * 0.9, -s * 0.5); c.lineTo(s * 0.3, -s * 0.36); c.fill();
      c.beginPath(); c.moveTo(-s * 0.1, -s * 0.5); c.lineTo(-s * 0.3, -s * 0.75); c.lineTo(-s * 0.18, -s * 0.8); c.lineTo(0, -s * 0.52); c.fill();
      c.beginPath(); c.ellipse(-s * 0.32, -s * 0.82, s * 0.16, s * 0.1, 0, 0, 7); c.fill();
      c.fillStyle = '#111'; c.beginPath(); c.arc(-s * 0.36, -s * 0.85, s * 0.03, 0, 7); c.fill();
    }
    c.restore();
  }

  function drumstick(c, x, y, s) {
    c.save(); c.translate(x, y); c.rotate(-0.5);
    c.fillStyle = '#f3e8cf'; c.fillRect(s * 0.2, -s * 0.07, s * 0.45, s * 0.14);
    c.beginPath(); c.arc(s * 0.68, -s * 0.09, s * 0.08, 0, 7); c.arc(s * 0.68, s * 0.09, s * 0.08, 0, 7); c.fill();
    c.beginPath(); c.ellipse(0, 0, s * 0.32, s * 0.24, 0, 0, 7); c.fillStyle = '#c4462f'; c.fill();
    c.beginPath(); c.ellipse(-s * 0.08, -s * 0.08, s * 0.12, s * 0.07, 0, 0, 7); c.fillStyle = '#ff8a6a'; c.fill();
    c.restore();
  }

  window.ART = { tile, skeleton, person, fire, liveDino, drumstick, rr };
})();
