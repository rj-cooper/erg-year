import test from 'node:test';
import assert from 'node:assert/strict';
import { exchange } from './exchange.mjs';
import * as entry from '../token/index.mjs';

const env = { PUBLIC_C2_CLIENT_ID: 'id', C2_CLIENT_SECRET: 'shh', C2_REDIRECT_URI: 'https://x/' };

test('returns only the access token', async () => {
  let sent;
  const r = await exchange('abc', env, async (_url, init) => {
    sent = init.body;
    return Response.json({ access_token: 'A', refresh_token: 'R', expires_in: 1 });
  });
  assert.equal(r.status, 200);
  assert.deepEqual(JSON.parse(r.body), { access_token: 'A' });
  assert.equal(sent.get('client_secret'), 'shh');
  assert.equal(sent.get('redirect_uri'), 'https://x/');
});

test('a refusal says nothing about why', async () => {
  const r = await exchange('abc', env, async () => new Response('shh is wrong', { status: 400 }));
  assert.equal(r.status, 502);
  assert.ok(!r.body.includes('shh'));
});

test('missing code and missing settings are told apart', async () => {
  assert.equal((await exchange(undefined, env)).status, 400);
  assert.equal((await exchange('abc', {})).status, 500);
});

test('the entry point has one export and answers', async () => {
  assert.deepEqual(Object.keys(entry), ['default']);
  const context = {};
  await entry.default(context, { body: {} });
  assert.equal(context.res.status, 400);
});
