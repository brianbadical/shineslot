// Lanternhush Sleep: rules for the mixer and timer (no audio code here, so node can test it). 2026-12-31, App Idea Lab.
(function (root) {
  const SOUNDS = {
    rain: { label: 'Rain', emoji: '🌧️' }, fan: { label: 'Fan', emoji: '🌀' }, brown: { label: 'Deep hum', emoji: '🟤' },
    white: { label: 'Static', emoji: '⚪' }, waves: { label: 'Waves', emoji: '🌊' }, pad: { label: 'Dream pad', emoji: '✨' },
  };
  const MIXES = {
    sleep: { label: 'Sleep', mix: { rain: 0.6, brown: 0.4 } },
    focus: { label: 'Focus', mix: { brown: 0.5, white: 0.15 } },
    cozy: { label: 'Cozy night', mix: { rain: 0.5, pad: 0.35 } },
    fan: { label: 'Box fan', mix: { fan: 0.7 } },
    ocean: { label: 'Ocean', mix: { waves: 0.7, pad: 0.15 } },
  };
  const TIMERS = [15, 30, 45, 60, 90, 0]; // 0 = all night
  // Volume during the last minutes of a timer: full until fadeMin before the end, then a smooth fade to silence.
  function fadeLevel(msLeft, fadeMin = 5) {
    if (msLeft == null) return 1;
    if (msLeft <= 0) return 0;
    const f = fadeMin * 60000; if (msLeft >= f) return 1;
    const x = msLeft / f; return x * x; // ease out
  }
  const clamp = v => Math.max(0, Math.min(1, Number(v) || 0));
  function cleanMix(mix) { const out = {}; for (const k of Object.keys(SOUNDS)) out[k] = clamp(mix && mix[k]); return out; }
  function fmt(ms) { if (ms == null) return 'All night'; const s = Math.max(0, Math.ceil(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(ss).padStart(2, '0'); }
  const api = { SOUNDS, MIXES, TIMERS, fadeLevel, cleanMix, fmt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SL = api;
})(this);
