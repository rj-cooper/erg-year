/** The Concept2 logbook, called straight from the browser. Its API allows any origin. */

const BASE = 'https://log.concept2.com';

export interface Interval {
  /** Tenths of a second. */
  time?: number;
  distance?: number;
  rest_time?: number;
  rest_distance?: number;
}

export interface Result {
  id: number;
  /** Local time at which the piece finished. */
  date: string;
  type: string;
  /** Metres of work. */
  distance: number;
  /** Tenths of a second of work, excluding rest. */
  time: number;
  workout_type?: string;
  stroke_count?: number;
  calories_total?: number;
  rest_time?: number;
  rest_distance?: number;
  heart_rate?: { average?: number };
  workout?: { intervals?: Interval[] };
}

export class SignedOut extends Error {}

export function authorizeUrl(clientId: string, redirectUri: string, state: string): string {
  const query = new URLSearchParams({
    client_id: clientId,
    scope: 'results:read',
    response_type: 'code',
    redirect_uri: redirectUri,
    state,
  });
  return `${BASE}/oauth/authorize?${query}`;
}

/**
 * Every result in `year` and the year before it.
 *
 * The window is a day wide of both ends and trimmed on the result's own date, because the API
 * does not say whether `to` includes that day.
 */
export async function fetchYears(
  token: string,
  year: number,
  onProgress: (done: number, total: number) => void = () => {},
  fetcher: typeof fetch = fetch
): Promise<Result[]> {
  const results: Result[] = [];
  for (let page = 1; ; page++) {
    const query = new URLSearchParams({
      from: `${year - 2}-12-31`,
      to: `${year + 1}-01-02`,
      number: '250',
      page: String(page),
    });
    const response = await fetcher(`${BASE}/api/users/me/results?${query}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.c2logbook.v1+json' },
      cache: 'no-store',
    });
    if (response.status === 401 || response.status === 403) throw new SignedOut();
    if (!response.ok) throw new Error(`Concept2 answered ${response.status}`);
    const body = await response.json();
    results.push(...body.data);
    const pages = body.meta?.pagination;
    onProgress(results.length, pages?.total ?? results.length);
    if (!pages || page >= pages.total_pages || body.data.length === 0) break;
  }
  return results.filter(r => [year, year - 1].includes(Number(r.date.slice(0, 4))));
}
