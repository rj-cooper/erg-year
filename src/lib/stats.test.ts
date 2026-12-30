import test from 'node:test';
import assert from 'node:assert/strict';
import type { Result } from './c2.ts';
import { fetchYears, SignedOut } from './c2.ts';
import { sampleYears } from './sample.ts';
import { clock, isContinuous, workoutName, wrap } from './stats.ts';

let id = 0;
const row = (date: string, distance: number, time: number, more: Partial<Result> = {}): Result =>
  ({ id: ++id, date: date.length === 10 ? `${date} 12:00:00` : date, type: 'rower', distance, time, ...more });
const reps = (n: number, distance: number, time: number, rest = 600) =>
  ({ workout_type: 'FixedDistanceInterval', rest_time: rest * n, workout: { intervals: Array.from({ length: n }, () => ({ distance, time, rest_time: rest })) } });

test('only the chosen year counts, both ends included', () => {
  const w = wrap([row('2025-12-31', 1, 10), row('2026-01-01', 100, 300), row('2026-12-31', 200, 600), row('2027-01-01', 1, 10)], 2026, '2027-02-01')!;
  assert.equal(w.metres, 300);
  assert.equal(w.pieces, 2);
  assert.equal(w.elapsedDays, 365);
  assert.equal(wrap([], 2026, '2026-12-30'), null);
});

test('intervals never set a best', () => {
  const w = wrap([row('2026-03-01', 2000, 4800), row('2026-03-02', 2000, 3540, reps(10, 200, 354))], 2026, '2026-12-30')!;
  assert.deepEqual(w.bests.map(b => [b.name, b.result, b.pace, b.tries]), [['2k', '8:00.0', '2:00.0', 1]]);
});

test('bests ignore the bike, and a timed piece is judged on distance', () => {
  const w = wrap([row('2026-03-01', 5000, 6000, { type: 'bike' }), row('2026-03-02', 7500, 18_000), row('2026-03-03', 7600, 18_000)], 2026, '2026-12-30')!;
  assert.deepEqual(w.bests.map(b => [b.name, b.result, b.day]), [['30 minutes', '7,600 m', '2026-03-03']]);
});

test('automatic splits do not make a steady row intervals', () => {
  assert.ok(isContinuous(row('2026-01-01', 8000, 20_000, { workout_type: 'JustRow', workout: { intervals: [{ time: 3000 }, { time: 3000 }] } })));
  assert.ok(isContinuous(row('2026-01-01', 21_097, 60_000, { workout_type: 'VariableInterval', workout: { intervals: [{ time: 60_000 }] } })));
  assert.ok(!isContinuous(row('2026-01-01', 3000, 9000, { workout_type: 'VariableInterval' })));
});

test('streaks count days, not pieces, and cross the leap day', () => {
  const w = wrap(['2028-02-28', '2028-02-28', '2028-02-29', '2028-03-01', '2028-03-03'].map(d => row(d, 100, 300)), 2028, '2028-12-31')!;
  assert.deepEqual(w.streak, { length: 3, from: '2028-02-28', to: '2028-03-01' });
  assert.equal(w.activeDays, 4);
  assert.equal(w.calendar.length, 366);
});

test('the hour is when the piece began, and midnight means unknown', () => {
  const w = wrap([row('2026-01-05 09:10:00', 1, 18_000), row('2026-01-06 00:00:00', 1, 600)], 2026, '2026-12-30')!;
  assert.equal(w.hours[8], 30);
  assert.equal(w.hours.reduce((a, b) => a + b), 30);
  assert.equal(w.weekdays[0], 30);
});

test('a zero heart rate is a missing one', () => {
  const w = wrap([row('2026-01-05', 1, 600, { heart_rate: { average: 150 } }), row('2026-01-06', 1, 6000, { heart_rate: { average: 0 } })], 2026, '2026-12-30')!;
  assert.deepEqual(w.heart, { beats: 150, average: 150, pieces: 1 });
});

test('an unfinished year is compared with the same stretch of the last', () => {
  const rows = [row('2025-03-01', 100, 300), row('2025-09-01', 900, 300), row('2026-03-01', 200, 300)];
  assert.equal(wrap(rows, 2026, '2026-06-01')!.before!.metres, 100);
  assert.equal(wrap(rows, 2026, '2027-01-10')!.before!.metres, 1000);
});

test('names', () => {
  assert.equal(workoutName(row('2026-01-01', 4000, 8000, reps(8, 500, 1000))), '8 × 500 m');
  assert.equal(workoutName(row('2026-01-01', 4833, 12_000, reps(2, 2413, 6000))), '2 × 10:00');
  assert.equal(workoutName(row('2026-01-01', 5000, 12_000)), '5,000 m');
  assert.equal(workoutName(row('2026-01-01', 7213, 18_020)), 'About 30 minutes');
  assert.equal(clock(5999.6), '10:00.0');
  assert.equal(clock(48_005), '1:20:00.5');
});

test('reads every page and trims the padded window', async () => {
  const asked: URL[] = [];
  const fake = (async (url: string) => {
    asked.push(new URL(url));
    const page = Number(asked.at(-1)!.searchParams.get('page'));
    return Response.json({
      data: page === 1 ? [row('2024-12-31', 1, 1), row('2025-01-01', 1, 1)] : [row('2026-12-31 23:59:00', 1, 1), row('2027-01-01', 1, 1)],
      meta: { pagination: { total: 4, total_pages: 2 } },
    });
  }) as unknown as typeof fetch;
  const got = await fetchYears('t', 2026, undefined, fake);
  assert.deepEqual(got.map(r => r.date.slice(0, 10)), ['2025-01-01', '2026-12-31']);
  assert.equal(asked.length, 2);
  await assert.rejects(fetchYears('t', 2026, undefined, (async () => new Response('', { status: 401 })) as typeof fetch), SignedOut);
});

test('the sample fills every panel', () => {
  const w = wrap(sampleYears(2026, '2026-12-30'), 2026, '2026-12-30')!;
  assert.ok(w.before && w.heart && w.bests.length >= 5 && w.onRepeat.length === 5);
});

test('personalities', () => {
  const kind = (...rows: Result[]) => wrap(rows, 2026, '2026-12-30')!.personality.name;
  // Dates are finish times on a Wednesday: this one began at 12:20.
  assert.equal(kind(row('2026-03-04 13:00:00', 9000, 24_000)), 'The Lunch Breaker');
  assert.equal(kind(row('2026-03-04 17:00:00', 9000, 24_000)), 'The All-Rounder');
  assert.equal(kind(row('2026-03-04 17:00:00', 4000, 8000, reps(8, 500, 1000))), 'The Sprinter');
  assert.equal(kind(row('2026-03-04 17:00:00', 8000, 20_000, reps(4, 2000, 5000))), 'The Interval Addict');
  assert.equal(kind(row('2026-03-04 17:00:00', 2000, 4200)), 'The Sprinter');
  // An unnamed short piece is a warm-up.
  assert.equal(kind(row('2026-03-04 17:00:00', 1116, 3000)), 'The All-Rounder');
});
