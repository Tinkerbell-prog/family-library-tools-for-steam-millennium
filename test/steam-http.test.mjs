import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBackendAdapter } from '../frontend/steam-ui/steam-http.ts';
import { ApiError } from '../frontend/core/index.js';

const url = 'https://api.steampowered.com/IFamilyGroupsService/GetFamilyGroupForUser/v1/?access_token=SECRET';

test('fetchJson parses a JSON body string', async () => {
  const http = createBackendAdapter(async () => ({ status: 200, body: '{"response":{"ok":1}}' }));
  assert.deepEqual(await http.fetchJson(url), { response: { ok: 1 } });
});

test('fetchJson accepts a body Millennium already decoded', async () => {
  const http = createBackendAdapter(async () => ({ status: 200, body: { response: { ok: 1 } } }));
  assert.deepEqual(await http.fetchJson(url), { response: { ok: 1 } });
});

test('fetchText returns the raw body', async () => {
  const http = createBackendAdapter(async () => ({ status: 200, body: '<profile/>' }));
  assert.equal(await http.fetchText('https://steamcommunity.com/profiles/1/?xml=1'), '<profile/>');
});

test('non-2xx becomes ApiError with the status, so the core sees expired logins', async () => {
  const http = createBackendAdapter(async () => ({ status: 401, body: 'nope' }));
  await assert.rejects(http.fetchJson(url), (e) => e instanceof ApiError && e.status === 401 && e.isAuthError);
});

test('error messages never include the query string (token)', async () => {
  const http = createBackendAdapter(async () => ({ status: 500, body: '' }));
  await assert.rejects(http.fetchJson(url), (e) => !e.message.includes('SECRET'));
  const down = createBackendAdapter(async () => ({ status: 0, error: 'timeout' }));
  await assert.rejects(down.fetchJson(url), (e) => !(e instanceof ApiError) && !e.message.includes('SECRET'));
});

test('a backend failure without an error message still explains itself', async () => {
  const http = createBackendAdapter(async () => ({}));
  await assert.rejects(http.fetchText(url), /Could not reach Steam/);
});
