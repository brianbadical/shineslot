// Workout app rules (no screen code here, so node can test it).
(function (root) {
  const uid = () => Math.random().toString(36).slice(2, 9);

  // ex: { name, sets, reps, unit: 'reps' | 'sec', weight: true/false, rest (seconds) }
  // Optional: max = top of a rep range (fixed home dumbbells: add reps, not weight), start = first-time weight.
  const E = (name, sets, reps, weight = true, unit = 'reps', rest = 90) => ({ name, sets, reps, unit, weight, rest });
  const D = (name, reps, max, start, rest = 75) => ({ ...E(name, 3, reps, true, 'reps', rest), max, start: String(start) });

  const STARTERS = [
    {
      key: 'gym', name: 'Gym: full body, 3 days a week', why: 'Two workouts you swap between. Good first plan for a gym.',
      days: [
        { name: 'Day A', ex: [E('Squat', 3, 8), E('Bench press', 3, 8), E('Barbell row', 3, 8), E('Plank', 3, 30, false, 'sec', 60)] },
        { name: 'Day B', ex: [E('Deadlift', 3, 5, true, 'reps', 120), E('Overhead press', 3, 8), E('Lat pulldown', 3, 10), E('Walking lunges', 3, 10)] },
      ],
    },
    {
      key: 'home', name: 'Home: no equipment', why: 'Nothing to buy. Do it in the living room.',
      days: [
        { name: 'Day A', ex: [E('Push-ups', 3, 10, false, 'reps', 60), E('Bodyweight squats', 3, 15, false, 'reps', 60), E('Glute bridge', 3, 12, false, 'reps', 60), E('Plank', 3, 30, false, 'sec', 60)] },
        { name: 'Day B', ex: [E('Lunges', 3, 10, false, 'reps', 60), E('Pike push-ups', 3, 8, false, 'reps', 60), E('Superman', 3, 12, false, 'reps', 60), E('Mountain climbers', 3, 30, false, 'sec', 60)] },
      ],
    },
    {
      key: 'dumbbells', name: 'Home: dumbbells (15 lb + two 25s)', why: 'For the dumbbells you have. Add reps each time; when you hit the top, go slower or step up. No lunges (easy on knees).',
      days: [
        { name: 'Day A', ex: [D('Goblet squat', 10, 15, 25), D('Floor press', 8, 15, 25), D('One-arm row (each side)', 10, 15, 25), E('Plank', 3, 30, false, 'sec', 60)] },
        { name: 'Day B', ex: [D('Romanian deadlift', 10, 15, 25), D('Dumbbell glute bridge', 12, 20, 25), D('One-arm overhead press (each side)', 8, 12, 15), E('Push-ups', 3, 10, false, 'reps', 60)] },
      ],
    },
    {
      key: 'ppl', name: 'Gym: push / pull / legs', why: 'Three workouts in a row. For 3 to 6 days a week.',
      days: [
        { name: 'Push', ex: [E('Bench press', 4, 8), E('Overhead press', 3, 10), E('Incline dumbbell press', 3, 10), E('Triceps pushdown', 3, 12, true, 'reps', 60)] },
        { name: 'Pull', ex: [E('Deadlift', 3, 5, true, 'reps', 120), E('Lat pulldown', 3, 10), E('Seated cable row', 3, 10), E('Dumbbell curl', 3, 12, true, 'reps', 60)] },
        { name: 'Legs', ex: [E('Squat', 4, 8, true, 'reps', 120), E('Leg press', 3, 10), E('Leg curl', 3, 12, true, 'reps', 60), E('Calf raise', 3, 15, true, 'reps', 60)] },
      ],
    },
  ];

  function planFrom(key) {
    const s = STARTERS.find(x => x.key === key) || STARTERS[0];
    return { id: uid(), name: s.name, days: s.days.map(d => ({ id: uid(), name: d.name, ex: d.ex.map(e => ({ ...e })) })) };
  }

  // Which day comes next: the one after the last finished workout of this plan.
  function nextDay(plan, history) {
    if (!plan || !plan.days.length) return null;
    const last = history.find(w => w.planId === plan.id);
    if (!last) return plan.days[0];
    const i = plan.days.findIndex(d => d.id === last.dayId);
    return plan.days[(i + 1) % plan.days.length];
  }

  // A new workout from a plan day: every set starts with last time's weight.
  function startWorkout(plan, day, history, now = Date.now()) {
    return {
      id: uid(), planId: plan.id, dayId: day.id, name: day.name, start: now, end: null,
      ex: day.ex.map(e => {
        const prev = lastFor(e.name, history);
        const sug = suggest(e, prev);
        return {
          name: e.name, unit: e.unit, weight: e.weight, rest: e.rest, target: e.reps,
          sets: Array.from({ length: e.sets }, () => ({ w: sug.w, r: sug.r || e.reps, done: false })),
          tip: sug.tip,
        };
      }),
    };
  }

  // The most recent finished sets for an exercise name.
  function lastFor(name, history) {
    const n = name.trim().toLowerCase();
    for (const w of history) {
      const ex = w.ex.find(x => x.name.trim().toLowerCase() === n && x.sets.some(s => s.done));
      if (ex) return { when: w.end || w.start, ex };
    }
    return null;
  }

  // Simple coach: hit every rep last time? Add a little. Otherwise keep it.
  function suggest(e, prev) {
    if (!prev) return e.start
      ? { w: e.start, tip: `First time: ${e.start} lb, ${e.reps} reps. Stop with 2 or 3 reps left in the tank.` }
      : { w: '', tip: 'First time: pick a weight you can do with good form.' };
    const done = prev.ex.sets.filter(s => s.done);
    const target = e.reps;
    const allHit = done.length >= e.sets && done.every(s => Number(s.r) >= target);
    const lastW = done.length ? Number(done[done.length - 1].w) || 0 : 0;
    if (!e.weight) {
      return { w: '', tip: allHit ? `You did all ${e.unit === 'sec' ? 'seconds' : 'reps'} last time. Try ${e.unit === 'sec' ? '5 more seconds' : '1 or 2 more reps'}.` : 'Same as last time. Beat one set.' };
    }
    if (!lastW) return { w: '', tip: 'Last time had no weight written down.' };
    if (e.max > target) { // fixed dumbbells: climb the rep range at the same weight
      const lastR = Math.min(...done.slice(0, e.sets).map(s => Number(s.r) || 0));
      if (done.length < e.sets || lastR < target) return { w: String(lastW), r: target, tip: `Stay at ${lastW} for ${target} reps until you hit every set.` };
      if (lastR >= e.max) return { w: String(lastW), r: e.max, tip: `You hit ${e.max} reps at ${lastW}. Go heavier if you can, or do each rep slower (3 seconds down).` };
      return { w: String(lastW), r: lastR + 1, tip: `You hit ${lastR} reps at ${lastW}. Today: ${lastR + 1} reps.` };
    }
    if (allHit) {
      const add = lastW >= 135 && /squat|deadlift|leg press/i.test(e.name) ? 10 : 5;
      return { w: String(lastW + add), tip: `You hit every rep at ${lastW}. Today: ${lastW + add}.` };
    }
    return { w: String(lastW), tip: `Stay at ${lastW} until you hit every rep.` };
  }

  function summary(w) {
    const done = w.ex.reduce((n, e) => n + e.sets.filter(s => s.done).length, 0);
    const volume = w.ex.reduce((n, e) => n + (e.weight ? e.sets.filter(s => s.done).reduce((m, s) => m + (Number(s.w) || 0) * (Number(s.r) || 0), 0) : 0), 0);
    const mins = w.end ? Math.max(1, Math.round((w.end - w.start) / 60000)) : 0;
    return { sets: done, volume, mins };
  }

  // Workouts done this week (Monday start) and weeks in a row with at least one.
  function weekStart(t) {
    const d = new Date(t); d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d.getTime();
  }
  function stats(history, now = Date.now()) {
    const ws = weekStart(now);
    const thisWeek = history.filter(w => (w.end || w.start) >= ws).length;
    const weeks = new Set(history.map(w => weekStart(w.end || w.start)));
    let streak = 0, k = ws;
    if (!weeks.has(k)) k -= 7 * 864e5; // this week not started yet still keeps the streak
    while (weeks.has(k)) { streak++; k = weekStart(k - 3 * 864e5); }
    return { thisWeek, streak, total: history.length };
  }

  function best(name, history) {
    let top = 0;
    for (const w of history) for (const e of w.ex) if (e.name.toLowerCase() === name.toLowerCase())
      for (const s of e.sets) if (s.done) top = Math.max(top, Number(s.w) || 0);
    return top;
  }


  // ---------- Quick workout: "what can I do with what I have?" (2026-12-31, App Idea Lab) ----------
  const GEAR = { none: 'Nothing (body weight)', db: 'Dumbbells', kb: 'Kettlebell', band: 'Resistance bands', bar: 'Pull-up bar', bench: 'Bench', barbell: 'Barbell + rack', cable: 'Cable or machines' };
  // Each move: what it needs (all of them), its group, and a default dose. Heavier gear first within a group = preferred.
  const M = (name, needs, group, reps, weight = true, unit = 'reps', rest = 75) => ({ name, needs, group, reps, weight, unit, rest });
  const MOVES = [
    M('Squat', ['barbell'], 'legs', 8, true, 'reps', 120), M('Leg press', ['cable'], 'legs', 10), M('Goblet squat', ['db'], 'legs', 10), M('Kettlebell goblet squat', ['kb'], 'legs', 10), M('Band squat', ['band'], 'legs', 15, false), M('Bodyweight squats', ['none'], 'legs', 15, false, 'reps', 60), M('Split squat (each leg)', ['none'], 'legs', 10, false, 'reps', 60),
    M('Deadlift', ['barbell'], 'hinge', 5, true, 'reps', 120), M('Romanian deadlift', ['db'], 'hinge', 10), M('Kettlebell swing', ['kb'], 'hinge', 15), M('Band pull-through', ['band'], 'hinge', 15, false), M('Glute bridge', ['none'], 'hinge', 15, false, 'reps', 60), M('Leg curl', ['cable'], 'hinge', 12),
    M('Bench press', ['barbell', 'bench'], 'push', 8, true, 'reps', 120), M('Dumbbell bench press', ['db', 'bench'], 'push', 10), M('Floor press', ['db'], 'push', 10), M('Chest press machine', ['cable'], 'push', 10), M('Band chest press', ['band'], 'push', 15, false), M('Push-ups', ['none'], 'push', 10, false, 'reps', 60),
    M('Overhead press', ['barbell'], 'push2', 8), M('Dumbbell shoulder press', ['db'], 'push2', 10), M('Kettlebell press (each side)', ['kb'], 'push2', 8), M('Band overhead press', ['band'], 'push2', 12, false), M('Pike push-ups', ['none'], 'push2', 8, false, 'reps', 60),
    M('Pull-ups (or negatives)', ['bar'], 'pull', 6, false, 'reps', 90), M('Barbell row', ['barbell'], 'pull', 8), M('Lat pulldown', ['cable'], 'pull', 10), M('One-arm row (each side)', ['db'], 'pull', 10), M('Kettlebell row (each side)', ['kb'], 'pull', 10), M('Band row', ['band'], 'pull', 15, false), M('Superman', ['none'], 'pull', 12, false, 'reps', 60),
    M('Hanging knee raise', ['bar'], 'core', 10, false, 'reps', 60), M('Plank', ['none'], 'core', 30, false, 'sec', 60), M('Dead bug', ['none'], 'core', 10, false, 'reps', 45), M('Mountain climbers', ['none'], 'core', 30, false, 'sec', 45),
  ];
  const ORDER = { full: ['legs', 'push', 'pull', 'hinge', 'push2', 'core'], upper: ['push', 'pull', 'push2', 'pull', 'core', 'push'], lower: ['legs', 'hinge', 'legs', 'core', 'hinge', 'core'] };
  // gear: list of GEAR keys ('none' is always there). minutes 20/30/45. focus full/upper/lower. shift = "swap" count, picks the next option.
  function quickDay(gear, minutes = 30, focus = 'full', shift = 0) {
    const have = new Set(['none', ...(gear || [])]);
    const count = minutes <= 20 ? 4 : minutes <= 30 ? 5 : 6, sets = minutes <= 20 ? 2 : 3;
    const used = new Set(), ex = [];
    for (const g of (ORDER[focus] || ORDER.full).slice(0, count)) {
      const opts = MOVES.filter(m => m.group === g && m.needs.every(n => have.has(n)) && !used.has(m.name));
      if (!opts.length) continue;
      const m = opts[shift % opts.length];
      used.add(m.name); ex.push(E(m.name, sets, m.reps, m.weight, m.unit, m.rest));
    }
    const name = `Quick ${minutes} min: ${{ full: 'full body', upper: 'upper body', lower: 'legs' }[focus] || 'full body'}`;
    return { id: 'quick', name, ex };
  }


  // ---------- Plate Picker (2026-12-31): which plates go on each side of the bar ----------
  const BARBELL = /\b(squat|bench press|deadlift|barbell|overhead press|front squat|hip thrust)\b/i;
  const isBarbell = name => BARBELL.test(name) && !/dumbbell|goblet|kettlebell|band|bodyweight|machine|split/i.test(name);
  const PLATES = { lb: [45, 35, 25, 10, 5, 2.5], kg: [25, 20, 15, 10, 5, 2.5, 1.25] };
  const BAR = { lb: 45, kg: 20 };
  function plates(total, unit = 'lb', bar = BAR[unit], have = PLATES[unit]) {
    const t = Number(total); if (!(t > 0)) return null;
    if (t < bar) return { side: [], left: 0, under: true };
    let side = (t - bar) / 2; const out = [];
    for (const p of have) while (side >= p - 1e-9) { out.push(p); side = Math.round((side - p) * 1000) / 1000; }
    return { side: out, left: Math.round(side * 2 * 100) / 100, under: false };
  }

  const api = { plates, isBarbell, PLATES, BAR, GEAR, MOVES, quickDay, STARTERS, planFrom, nextDay, startWorkout, lastFor, suggest, summary, stats, weekStart, best, uid };
  if (typeof module !== 'undefined') module.exports = api; else root.WL = api;
})(this);
