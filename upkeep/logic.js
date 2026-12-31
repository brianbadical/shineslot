// House Upkeep: rules (no screen code). 2026-12-31, App Idea Lab. Dates are 'YYYY-MM-DD' strings in local time.
(function (root) {
  const T = (id, name, days, area, tip) => ({ id, name, days, area, tip });
  const STARTER = [
    T('hvac', 'Change the AC / furnace filter', 90, 'Heating & cooling', 'Every 1 to 3 months; monthly with pets.'),
    T('smoke', 'Test smoke and CO alarms', 30, 'Safety', 'Press the test button on each one.'),
    T('smokebat', 'Replace smoke alarm batteries', 365, 'Safety', 'Unless they are sealed 10-year alarms.'),
    T('dryer', 'Clean the dryer vent duct', 365, 'Laundry', 'Lint build-up is a fire risk.'),
    T('heater', 'Flush the water heater', 365, 'Plumbing', 'Drains the sediment so it lasts longer.'),
    T('gutters', 'Clean the gutters', 182, 'Outside', 'Spring and fall.'),
    T('coils', 'Vacuum the fridge coils', 365, 'Kitchen', 'Under or behind the fridge.'),
    T('disposal', 'Clean the garbage disposal', 30, 'Kitchen', 'Ice and a little dish soap.'),
    T('hood', 'Clean the range hood filter', 90, 'Kitchen', 'Soak in hot soapy water.'),
    T('extinguisher', 'Check the fire extinguisher gauge', 182, 'Safety', 'Needle in the green.'),
    T('hvacservice', 'Have the AC / furnace serviced', 365, 'Heating & cooling', 'Before summer or winter.'),
    T('caulk', 'Check tub and sink caulk', 365, 'Plumbing', 'Re-caulk cracked or moldy spots.'),
  ];
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parse = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
  const between = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
  // Next due date: a day interval after the last time it was done, or today if never done.
  function due(task, today) { return task.last ? addDays(task.last, task.days) : today; }
  function status(task, today) { const d = between(today, due(task, today)); return { due: due(task, today), daysLeft: d, state: !task.last ? 'new' : d < 0 ? 'late' : d <= 7 ? 'soon' : 'ok' }; }
  function sorted(tasks, today) { return tasks.map(t => ({ t, s: status(t, today) })).sort((a, b) => a.s.daysLeft - b.s.daysLeft || a.t.name.localeCompare(b.t.name)); }
  function done(task, today) { return { ...task, last: today, history: [today, ...(task.history || [])].slice(0, 20) }; }
  // A calendar file with each task's next due date (all-day, repeating), for the phone's calendar app.
  function ics(tasks, today) {
    const esc = s => String(s).replace(/[\\,;]/g, m => '\\' + m).replace(/\n/g, '\\n');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Badical//House Upkeep//EN'];
    for (const t of tasks) {
      const d = due(t, today).replace(/-/g, ''), e = addDays(due(t, today), 1).replace(/-/g, '');
      lines.push('BEGIN:VEVENT', `UID:upkeep-${t.id}@badical`, `DTSTAMP:${today.replace(/-/g, '')}T000000Z`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${e}`, `RRULE:FREQ=DAILY;INTERVAL=${t.days}`, `SUMMARY:${esc(t.name)}`, `DESCRIPTION:${esc(t.tip || '')}`, 'END:VEVENT');
    }
    lines.push('END:VCALENDAR'); return lines.join('\r\n') + '\r\n';
  }
  const api = { STARTER, ymd, addDays, between, due, status, sorted, done, ics };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.UK = api;
})(this);
