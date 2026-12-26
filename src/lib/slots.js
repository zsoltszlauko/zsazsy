// Time helpers. Salons keep their hours in their own time zone (Texas: America/Chicago),
// so every calculation goes through that zone, wherever the phone is.

const fmtCache = {};
function parts(date, tz) {
  const f = (fmtCache[tz] ||= new Intl.DateTimeFormat('en-US', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'short',
  }));
  const o = {};
  for (const p of f.formatToParts(date)) o[p.type] = p.value;
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(o.weekday);
  return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour % 24, min: +o.minute, wd };
}

// The moment when the wall clock in `tz` shows y-m-d h:min.
export function zonedTime(y, m, d, h, min, tz) {
  let guess = Date.UTC(y, m - 1, d, h, min);
  for (let i = 0; i < 2; i++) {
    const p = parts(new Date(guess), tz);
    const shown = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min);
    guess += Date.UTC(y, m - 1, d, h, min) - shown;
  }
  return new Date(guess);
}

// The salon-local calendar day `offset` days from today.
export function localDay(offset, tz) {
  const t = parts(new Date(), tz);
  const noon = new Date(Date.UTC(t.y, t.m - 1, t.d + offset, 12));
  return { y: noon.getUTCFullYear(), m: noon.getUTCMonth() + 1, d: noon.getUTCDate(), wd: noon.getUTCDay() };
}

export function dayRange(offset, tz) {
  const day = localDay(offset, tz);
  return [zonedTime(day.y, day.m, day.d, 0, 0, tz), zonedTime(day.y, day.m, day.d + 1, 0, 0, tz)];
}

export function fmtTime(date, tz) {
  const p = parts(new Date(date), tz);
  const h12 = p.h % 12 || 12;
  return h12 + (p.min ? ':' + String(p.min).padStart(2, '0') : '') + (p.h < 12 ? ' AM' : ' PM');
}

export function fmtDay(date, tz) {
  const p = parts(new Date(date), tz);
  const today = localDay(0, tz), tomorrow = localDay(1, tz);
  if (p.y === today.y && p.m === today.m && p.d === today.d) return 'Today';
  if (p.y === tomorrow.y && p.m === tomorrow.m && p.d === tomorrow.d) return 'Tomorrow';
  return new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(date));
}

const hm = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

// Free start times for one salon on one day, every 30 minutes.
// A time is free when the shortest service fits before closing and a chair is open for all of it.
export function freeSlots(salon, offset, busy, minutes) {
  const tz = salon.timezone;
  const day = localDay(offset, tz);
  const h = salon.salon_hours.find((x) => x.weekday === day.wd);
  if (!h) return [];
  const dur = minutes ?? Math.min(...salon.services.filter((s) => s.active).map((s) => s.duration_min));
  if (!isFinite(dur)) return [];
  const soon = Date.now() + 20 * 60000;
  const mine = busy.filter((b) => b.salon_id === salon.id);
  const out = [];
  for (let t = hm(h.opens); t + dur <= hm(h.closes); t += 30) {
    const start = zonedTime(day.y, day.m, day.d, Math.floor(t / 60), t % 60, tz);
    if (start.getTime() < soon) continue;
    const end = start.getTime() + dur * 60000;
    const taken = mine.filter((b) => new Date(b.starts_at) < end && new Date(b.ends_at) > start).length;
    if (taken < salon.chairs) out.push(start);
  }
  return out;
}

// Does a given service fit at this start time?
export function fits(salon, start, minutes, busy) {
  const tz = salon.timezone;
  const p = parts(start, tz);
  const h = salon.salon_hours.find((x) => x.weekday === p.wd);
  if (!h) return false;
  const t = p.h * 60 + p.min;
  if (t < hm(h.opens) || t + minutes > hm(h.closes)) return false;
  const end = start.getTime() + minutes * 60000;
  const taken = busy.filter((b) => b.salon_id === salon.id && new Date(b.starts_at) < end && new Date(b.ends_at) > start).length;
  return taken < salon.chairs;
}

// Start times inside a salon's free window (every 15 minutes) where a service of
// `minutes` length fits before the window ends and a chair is open.
export function windowStarts(salon, opening, minutes, busy) {
  const out = [];
  const end = new Date(opening.ends_at).getTime();
  const soon = Date.now() + 20 * 60000;
  for (let t = new Date(opening.starts_at).getTime(); t + minutes * 60000 <= end; t += 15 * 60000) {
    if (t < soon) continue;
    const start = new Date(t);
    if (fits(salon, start, minutes, busy)) out.push(start);
  }
  return out;
}

export function fmtRange(a, b, tz) {
  return `${fmtTime(a, tz)} – ${fmtTime(b, tz)}`;
}
