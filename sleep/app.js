// Lanternhush Sleep: every sound is made live in the browser (Web Audio), so there are no audio files and it works offline.
(function () {
  const $ = s => document.querySelector(s);
  const KEY = 'lanternhush-sleep-v1';
  const st = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
  st.mix = SL.cleanMix(st.mix || SL.MIXES.sleep.mix); st.timer = st.timer ?? 45; st.master = st.master ?? 0.8;
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };
  let ctx = null, master = null, voices = {}, endAt = null, tick = null, wake = null;

  function noiseBuffer(kind) {
    const len = ctx.sampleRate * 4, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    let last = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else if (kind === 'pink') { b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.11; }
      else d[i] = w * 0.5;
    }
    return b;
  }
  function loopNoise(kind) { const s = ctx.createBufferSource(); s.buffer = noiseBuffer(kind); s.loop = true; s.start(); return s; }
  function filt(type, f, q = 0.7) { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; }
  function lfo(rate, depth, target) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g).connect(target); o.start(); return o; }

  // Each sound = a chain ending in its own gain node.
  const MAKE = {
    white() { const g = ctx.createGain(); loopNoise('white').connect(filt('lowpass', 9000)).connect(g); return g; },
    brown() { const g = ctx.createGain(); loopNoise('brown').connect(filt('lowpass', 500)).connect(g); return g; },
    fan() { const g = ctx.createGain(), wob = ctx.createGain(); wob.gain.value = 0.85; lfo(0.25, 0.08, wob.gain); loopNoise('pink').connect(filt('lowpass', 1200)).connect(filt('peaking', 180, 1)).connect(wob).connect(g); return g; },
    rain() { const g = ctx.createGain(); loopNoise('pink').connect(filt('highpass', 400)).connect(filt('lowpass', 6000)).connect(g);
      const drops = ctx.createGain(); drops.gain.value = 0.25; drops.connect(g); const n = loopNoise('white'), bp = filt('bandpass', 2500, 4), am = ctx.createGain(); am.gain.value = 0; n.connect(bp).connect(am).connect(drops); lfo(7.3, 0.5, am.gain); return g; },
    waves() { const g = ctx.createGain(), sw = ctx.createGain(); sw.gain.value = 0.5; lfo(0.08, 0.45, sw.gain); loopNoise('brown').connect(filt('lowpass', 900)).connect(sw).connect(g); return g; },
    pad() { const g = ctx.createGain(), lp = filt('lowpass', 900); lp.connect(g); [130.81, 196, 261.63, 329.63].forEach((f, i) => { const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sine'; o.frequency.value = f; o.detune.value = (i - 1.5) * 4; og.gain.value = 0.06; lfo(0.05 + i * 0.03, 0.04, og.gain); o.connect(og).connect(lp); o.start(); }); return g; },
  };

  function start() {
    if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.connect(ctx.destination); for (const k of Object.keys(SL.SOUNDS)) { voices[k] = MAKE[k](); voices[k].connect(master); } }
    ctx.resume(); apply(); endAt = st.timer ? Date.now() + st.timer * 60000 : null;
    clearInterval(tick); tick = setInterval(step, 1000); step(); lockScreenAwake(); draw();
  }
  function stop() { clearInterval(tick); tick = null; endAt = null; if (ctx) { master.gain.setTargetAtTime(0, ctx.currentTime, 0.3); setTimeout(() => ctx && ctx.suspend(), 800); } releaseWake(); draw(); }
  function apply(level = 1) { if (!ctx) return; for (const [k, g] of Object.entries(voices)) g.gain.setTargetAtTime(st.mix[k] * 0.9, ctx.currentTime, 0.2); master.gain.setTargetAtTime(st.master * level, ctx.currentTime, 0.5); }
  function step() { const left = endAt == null ? null : endAt - Date.now(); apply(SL.fadeLevel(left)); const t = $('#left'); if (t) t.textContent = endAt == null ? 'Playing all night' : 'Stops in ' + SL.fmt(left); if (left != null && left <= 0) stop(); }
  async function lockScreenAwake() { try { wake = await navigator.wakeLock?.request('screen'); } catch {} }
  function releaseWake() { try { wake && wake.release(); } catch {} wake = null; }
  const playing = () => !!tick;

  function draw() {
    $('#main').innerHTML = `
  <button class="play ${playing() ? 'on' : ''}" id="play">${playing() ? '■ Stop' : '▶ Play'}</button>
  <p class="dim center" id="left">${playing() ? '' : 'Tap play, then put the phone down.'}</p>
  <h3>Mixes</h3><div class="chips">${Object.entries(SL.MIXES).map(([k, m]) => `<button data-mix="${k}">${m.label}</button>`).join('')}</div>
  <h3>Sounds</h3>${Object.entries(SL.SOUNDS).map(([k, s]) => `<label class="sl"><span>${s.emoji} ${s.label}</span><input type="range" min="0" max="1" step="0.05" data-snd="${k}" value="${st.mix[k]}"></label>`).join('')}
  <label class="sl"><span>🔊 Volume</span><input type="range" min="0" max="1" step="0.05" id="vol" value="${st.master}"></label>
  <h3>Timer</h3><div class="chips">${SL.TIMERS.map(t => `<button data-t="${t}" class="${st.timer === t ? 'on' : ''}">${t ? t + ' min' : 'All night'}</button>`).join('')}</div>
  <p class="dim">Fades out over the last 5 minutes. Keep the app open; on iPhone, leave the screen on or plugged in for all-night play.</p>`;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('#play,[data-mix],[data-t]'); if (!b) return;
    if (b.id === 'play') return playing() ? stop() : start();
    if (b.dataset.mix) { st.mix = SL.cleanMix(SL.MIXES[b.dataset.mix].mix); keep(); apply(); draw(); if (playing()) step(); }
    if (b.dataset.t != null) { st.timer = Number(b.dataset.t); keep(); if (playing()) endAt = st.timer ? Date.now() + st.timer * 60000 : null; draw(); if (playing()) step(); }
  });
  document.addEventListener('input', e => {
    if (e.target.dataset.snd) { st.mix[e.target.dataset.snd] = Number(e.target.value); keep(); apply(); }
    if (e.target.id === 'vol') { st.master = Number(e.target.value); keep(); apply(); }
  });
  draw();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
