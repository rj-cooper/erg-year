import type { Result } from './c2.ts';

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** Approximate, except the marathon. */
export const JOURNEYS = [
  { name: 'the Boat Race course', metres: 6_800 },
  { name: 'the English Channel', metres: 33_000 },
  { name: 'the Thames, source to sea', metres: 346_000 },
  { name: 'Land’s End to John o’Groats', metres: 1_407_000 },
  { name: 'the Atlantic, La Gomera to Antigua', metres: 4_800_000 },
  { name: 'the way around the world', metres: 40_075_000 },
];

const ROWERS = new Set(['rower', 'dynamic', 'slides']);
const DAY = 86_400_000;
const sum = <T>(list: readonly T[], of: (x: T) => number | undefined) => list.reduce((t, x) => t + (of(x) || 0), 0);
const dayOf = (r: Result) => r.date.slice(0, 10);
const utc = (day: string) => Date.parse(`${day}T00:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
/** Monday is 0. */
const weekday = (day: string) => (new Date(utc(day)).getUTCDay() + 6) % 7;

const rested = (x: { rest_time?: number; rest_distance?: number }) => Boolean(x.rest_time || x.rest_distance);

/**
 * Was this rowed straight through? Interval times leave out the rest, so ten 200s would
 * otherwise pass for a very fast 2k. Steady rows also arrive with a list of `intervals`, which
 * are only the monitor's automatic splits, so the list alone settles nothing.
 */
export function isContinuous(r: Result): boolean {
  const parts = r.workout?.intervals ?? [];
  if ([r, ...parts].some(rested)) return false;
  // Set up as intervals but holding a single one: nothing interrupted it.
  return parts.length === 1 || !/Interval/.test(r.workout_type ?? '');
}

/** When the piece began, or null for a result typed in without a time, which reads as midnight. */
function start(r: Result): { hour: number; weekday: number } | null {
  if (/00:00:00$/.test(r.date) || r.date.length < 19) return null;
  const began = new Date(Date.parse(`${r.date.replace(' ', 'T')}Z`) - (r.time + (r.rest_time ?? 0)) * 100);
  return { hour: began.getUTCHours(), weekday: (began.getUTCDay() + 6) % 7 };
}

export function clock(tenths: number, decimals = true): string {
  const t = decimals ? Math.round(tenths) : Math.round(tenths / 10) * 10;
  const h = Math.floor(t / 36_000);
  const m = Math.floor((t % 36_000) / 600);
  const s = Math.floor((t % 600) / 10);
  const ss = String(s).padStart(2, '0');
  return (h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`) + (decimals ? `.${t % 10}` : '');
}

const WARM_UP = 'Warm-up';

/** What a workout would be called if you put it on again. */
export function workoutName(r: Result): string {
  if (!isContinuous(r)) {
    const parts = r.workout?.intervals ?? [];
    const first = parts[0];
    if (parts.length > 1 && first) {
      const close = (a = 0, b = 0) => Math.abs(a - b) <= Math.max(2, b * 0.002);
      if (parts.every(p => close(p.distance, first.distance)) && (first.distance ?? 0) % 50 === 0) {
        return `${parts.length} × ${first.distance!.toLocaleString('en-GB')} m`;
      }
      if (parts.every(p => close(p.time, first.time))) return `${parts.length} × ${clock(first.time ?? 0, false)}`;
    }
    return 'Mixed intervals';
  }
  if (r.distance >= 500 && r.distance % 500 === 0) return `${r.distance.toLocaleString('en-GB')} m`;
  if (r.distance === 21_097) return 'Half marathon';
  if (r.distance === 42_195) return 'Marathon';
  const minutes = Math.round(r.time / 3000) * 5;
  if (minutes < 10) return WARM_UP;
  return `About ${minutes} minutes`;
}

const RACES: { name: string; distance?: number; time?: number }[] = [
  { name: '500 m', distance: 500 },
  { name: '1k', distance: 1000 },
  { name: '2k', distance: 2000 },
  { name: '5k', distance: 5000 },
  { name: '6k', distance: 6000 },
  { name: '30 minutes', time: 18_000 },
  { name: '10k', distance: 10_000 },
  { name: '60 minutes', time: 36_000 },
  { name: 'Half marathon', distance: 21_097 },
  { name: 'Marathon', distance: 42_195 },
];

function bests(rows: Result[]) {
  const steady = rows.filter(r => ROWERS.has(r.type) && r.time > 0 && r.distance > 0 && isContinuous(r));
  return RACES.flatMap(({ name, distance, time }) => {
    const tries = steady.filter(r => (distance ? r.distance === distance : r.time === time));
    if (!tries.length) return [];
    const best = tries.reduce((a, b) => (b.time / b.distance < a.time / a.distance ? b : a));
    return [{
      name,
      result: distance ? clock(best.time) : `${best.distance.toLocaleString('en-GB')} m`,
      pace: clock((best.time / best.distance) * 500),
      day: dayOf(best),
      tries: tries.length,
    }];
  });
}

function longestStreak(days: string[]) {
  let best = { length: 0, from: '', to: '' };
  let from = 0;
  days.forEach((day, i) => {
    if (i && utc(day) - utc(days[i - 1]) !== DAY) from = i;
    if (i - from + 1 > best.length) best = { length: i - from + 1, from: days[from], to: day };
  });
  return best;
}

function tally<T extends string>(keys: T[]): { name: T; count: number }[] {
  const counts = new Map<T, number>();
  for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
}

/** Reps with a median of two and a half minutes or less, or one unbroken 500 m to 2k. */
function isSprint(r: Result): boolean {
  if (isContinuous(r)) return r.distance >= 500 && r.distance <= 2000 && r.distance % 500 === 0;
  const reps = (r.workout?.intervals ?? []).map(p => p.time ?? 0).filter(Boolean).sort((a, b) => a - b);
  return reps.length > 0 && reps[Math.floor(reps.length / 2)] <= 1500;
}

const percent = (x: number) => `${Math.round(x * 100)}%`;

function personality(rows: Result[], activeDays: number, elapsedDays: number, hours: number[], weekdays: number[]) {
  const time = sum(rows, r => r.time) || 1;
  const timed = sum(hours, h => h) || 1;
  const share = (list: Result[]) => sum(list, r => r.time) / time;
  const intervals = share(rows.filter(r => !isContinuous(r)));
  const long = share(rows.filter(r => isContinuous(r) && r.time >= 36_000));
  const sprints = share(rows.filter(isSprint));
  const lunch = sum(hours.slice(11, 14), h => h) / timed;
  const early = sum(hours.slice(4, 9), h => h) / timed;
  const late = sum(hours.slice(18), h => h) / timed;
  const weekend = sum(weekdays.slice(5), h => h) / timed;
  const often = activeDays / elapsedDays;

  // `needs` is the share at which a trait stands out; the one furthest past its mark wins.
  // Sprints are over quickly and lunch is a short window, so both need less.
  const types = [
    { name: 'The Interval Addict', value: intervals, needs: 0.45, why: `${percent(intervals)} of your time went on intervals. Steady rowing is just what happens between them.` },
    { name: 'The Diesel', value: long, needs: 0.35, why: `${percent(long)} of your time was in unbroken pieces of an hour or more. Slow to warm up, impossible to stop.` },
    { name: 'The Sprinter', value: sprints, needs: 0.25, why: `${percent(sprints)} of your time went on short reps and pieces of 2k or less. Over before the kettle boils.` },
    { name: 'The Lunch Breaker', value: lunch, needs: 0.4, why: `${percent(lunch)} of your time on the erg began between 11am and 2pm. The sandwich can wait.` },
    { name: 'The Dawn Patrol', value: early, needs: 0.5, why: `${percent(early)} of your time on the erg began before 9am. The rest of the house sends its regards.` },
    { name: 'The Night Shift', value: late, needs: 0.5, why: `${percent(late)} of your time on the erg began after 6pm. Dinner can wait.` },
    { name: 'The Weekender', value: weekend, needs: 0.55, why: `${percent(weekend)} of your time fell on a Saturday or Sunday. The week is just recovery.` },
    { name: 'The Metronome', value: often, needs: 0.45, why: `You were on the erg on ${percent(often)} of days. Set a watch by you.` },
  ];
  const top = types.reduce((a, b) => (b.value / b.needs > a.value / a.needs ? b : a));
  const chosen = top.value >= top.needs
    ? { name: top.name, why: top.why }
    : { name: 'The All-Rounder', why: 'Long and short, early and late, steady and savage. No single habit defines your year.' };
  return {
    ...chosen,
    traits: [
      { name: 'Time in intervals', value: intervals },
      { name: 'Time in pieces over an hour', value: long },
      { name: 'Days on the erg', value: often },
      { name: 'Time at weekends', value: weekend },
    ],
  };
}

export type Wrapped = NonNullable<ReturnType<typeof wrap>>;

/** Everything the page shows. `today` is the viewer's local date, YYYY-MM-DD. */
export function wrap(all: readonly Result[], year: number, today: string) {
  const rows = all.filter(r => r.date.startsWith(`${year}-`)).sort((a, b) => a.date.localeCompare(b.date));
  if (!rows.length) return null;

  const finished = today > `${year}-12-31`;
  const until = finished ? `${year}-12-31` : today;
  const elapsedDays = Math.round((utc(until) - utc(`${year}-01-01`)) / DAY) + 1;

  const metresByDay = new Map<string, number>();
  for (const r of rows) metresByDay.set(dayOf(r), (metresByDay.get(dayOf(r)) ?? 0) + r.distance);
  const days = [...metresByDay.keys()];
  const calendar: { day: string; metres: number; weekday: number }[] = [];
  for (let t = utc(`${year}-01-01`); t <= utc(`${year}-12-31`); t += DAY) {
    calendar.push({ day: iso(t), metres: metresByDay.get(iso(t)) ?? 0, weekday: weekday(iso(t)) });
  }

  const metres = sum(rows, r => r.distance);
  const months = MONTHS.map((name, i) => {
    const mine = rows.filter(r => Number(r.date.slice(5, 7)) === i + 1);
    return { name, metres: sum(mine, r => r.distance), days: new Set(mine.map(dayOf)).size };
  });

  const hours = Array<number>(24).fill(0);
  const weekdays = Array<number>(7).fill(0);
  for (const r of rows) {
    const s = start(r);
    if (!s) continue;
    hours[s.hour] += r.time / 600;
    weekdays[s.weekday] += r.time / 600;
  }

  // Many logged pieces carry a heart rate of 0, which means no strap rather than no pulse.
  const pulsed = rows.filter(r => (r.heart_rate?.average ?? 0) > 0);
  const longest = rows.reduce((a, b) => (b.distance > a.distance ? b : a));
  const biggest = [...metresByDay].reduce((a, b) => (b[1] > a[1] ? b : a));

  // An unfinished year is compared with the same stretch of the year before.
  const before = all.filter(r => r.date.startsWith(`${year - 1}-`) && dayOf(r).slice(5) <= until.slice(5));
  const passed = JOURNEYS.filter(j => j.metres <= metres).at(-1);
  const next = JOURNEYS.find(j => j.metres > metres);

  return {
    year,
    finished,
    until,
    pieces: rows.length,
    metres,
    restMetres: sum(rows, r => r.rest_distance),
    tenths: sum(rows, r => r.time),
    strokes: sum(rows, r => r.stroke_count),
    calories: sum(rows, r => r.calories_total),
    machines: tally(rows.map(r => r.type)).map(({ name }) => ({ name, metres: sum(rows.filter(r => r.type === name), r => r.distance) })).sort((a, b) => b.metres - a.metres),
    journey: { passed: passed && { ...passed, times: metres / passed.metres }, next: next && { ...next, done: metres / next.metres } },
    activeDays: days.length,
    elapsedDays,
    calendar,
    streak: longestStreak(days),
    biggestDay: { day: biggest[0], metres: biggest[1] },
    longest: { day: dayOf(longest), metres: longest.distance, tenths: longest.time },
    months,
    topMonth: months.reduce((a, b) => (b.metres > a.metres ? b : a)),
    onRepeat: tally(rows.map(workoutName).filter(name => name !== WARM_UP)).slice(0, 5),
    hours,
    weekdays,
    bests: bests(rows),
    heart: pulsed.length
      ? {
          beats: sum(pulsed, r => (r.heart_rate!.average! * r.time) / 600),
          average: sum(pulsed, r => r.heart_rate!.average! * r.time) / sum(pulsed, r => r.time),
          pieces: pulsed.length,
        }
      : null,
    before: before.length
      ? { metres: sum(before, r => r.distance), tenths: sum(before, r => r.time), activeDays: new Set(before.map(dayOf)).size }
      : null,
    personality: personality(rows, days.length, elapsedDays, hours, weekdays),
  };
}
