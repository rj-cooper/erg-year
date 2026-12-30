import type { Result } from './c2.ts';

/** An invented rower, the same one every time, for looking round without a logbook. */
export function sampleYears(year: number, today: string): Result[] {
  let seed = 2000;
  const random = () => ((seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647);
  const out: Result[] = [];
  const pad = (n: number) => String(n).padStart(2, '0');

  for (const y of [year - 1, year]) {
    const keen = y === year ? 0.5 : 0.36;
    for (let t = Date.UTC(y, 0, 1); t <= Date.UTC(y, 11, 31); t += 86_400_000) {
      const date = new Date(t);
      const day = date.toISOString().slice(0, 10);
      if (day > today) break;
      const month = date.getUTCMonth();
      const season = [1.3, 1.25, 1.1, 0.9, 0.8, 0.6, 0.5, 0.35, 0.9, 1.15, 1.35, 1.1][month];
      if (random() > keen * season) continue;
      const evening = random() < 0.35;
      const at = `${day} ${pad(evening ? 19 : 7)}:${pad(Math.floor(random() * 60))}:${pad(1 + Math.floor(random() * 58))}`;
      const kind = random();
      const pace = 1240 + random() * 70 - month * 3;
      const add = (r: Partial<Result> & { distance: number; time: number }) =>
        out.push({
          id: out.length, date: at, type: 'rower', workout_type: 'FixedDistanceSplits',
          stroke_count: Math.round(r.time / 27), calories_total: Math.round(r.distance / 15.5),
          heart_rate: { average: Math.round(132 + random() * 24) }, ...r,
        });
      if (kind < 0.2) {
        const rep = Math.round(pace - 170);
        add({ distance: 4000, time: rep * 8, workout_type: 'FixedDistanceInterval', rest_time: 8400,
          workout: { intervals: Array.from({ length: 8 }, () => ({ distance: 500, time: rep, rest_time: 1200 })) } });
      } else if (kind < 0.42) add({ distance: Math.round(18_000 / pace * 500), time: 18_000, workout_type: 'FixedTimeSplits' });
      else if (kind < 0.62) add({ distance: 5000, time: Math.round(pace * 9.7) });
      else if (kind < 0.84) add({ distance: 10_000, time: Math.round(pace * 20) });
      else if (kind < 0.9) add({ distance: 2000, time: Math.round((pace - 130) * 4) });
      else if (kind < 0.95) add({ distance: 21_097, time: Math.round(pace * 43) });
      else add({ distance: 12_000, time: Math.round(pace * 0.8 * 24), type: 'bike' });
    }
  }
  return out;
}
