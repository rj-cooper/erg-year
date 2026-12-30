/**
 * Swaps a Concept2 sign-in code for an access token. Concept2 requires the client secret for
 * this step, so it cannot run in the browser. It is the only server code on the site.
 *
 * It logs nothing, stores nothing and never requests a logbook result. The refresh token is
 * dropped here so that nothing long-lived reaches the page.
 */
const TOKEN_URL = 'https://log.concept2.com/oauth/access_token';

const reply = (status, body) => ({
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(body),
});

export async function exchange(code, env = process.env, fetcher = fetch) {
  if (typeof code !== 'string' || !/^[\w.~+/=-]{1,2000}$/.test(code)) {
    return reply(400, { error: 'bad_code' });
  }
  const { PUBLIC_C2_CLIENT_ID, C2_CLIENT_SECRET, C2_REDIRECT_URI } = env;
  if (!PUBLIC_C2_CLIENT_ID || !C2_CLIENT_SECRET || !C2_REDIRECT_URI) {
    return reply(500, { error: 'not_configured' });
  }
  try {
    const response = await fetcher(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: PUBLIC_C2_CLIENT_ID,
        client_secret: C2_CLIENT_SECRET,
        redirect_uri: C2_REDIRECT_URI,
        code,
      }),
    });
    if (!response.ok) return reply(502, { error: 'exchange_failed' });
    const { access_token } = await response.json();
    return access_token ? reply(200, { access_token }) : reply(502, { error: 'exchange_failed' });
  } catch {
    return reply(502, { error: 'exchange_failed' });
  }
}

export default async function (context, request) {
  context.res = await exchange(request.body?.code);
}
