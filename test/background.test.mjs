import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBackground } from '../frontend/steam-ui/background.ts';
import { createSizeService, NotInFamilyError, RateLimitedError } from '../frontend/core/index.js';

const tick = () => new Promise((r) => setImmediate(r));
async function until(cond, what) {
  for (let i = 0; i < 2000; i++) {
    if (cond()) return;
    await tick();
  }
  assert.fail(`timed out waiting for ${what}`);
}
const settle = async () => { for (let i = 0; i < 200; i++) await tick(); };

const SESSION = { steamid: '76561198000000001', token: 'tok' };
const LIB = {
  apps: [
    { appid: 10, name: 'Beta', copies: 1 },
    { appid: 20, name: 'Alpha', copies: 3 },
    { appid: 30, name: 'Gamma', copies: 2 },
  ],
};

function setup({ library = false, sizes = false, session = SESSION, loadLibrary } = {}) {
  const settings = { backgroundLibrary: library, backgroundSizes: library && sizes };
  const looked = [];
  const waits = [];
  const fail = new Map(); // appid -> error to throw once
  const http = {
    fetchJson: async (url) => {
      const appid = Number(new URL(url).searchParams.get('appids'));
      const err = fail.get(appid);
      if (err) { fail.delete(appid); throw err; }
      looked.push(appid);
      return { [appid]: { success: true, data: { pc_requirements: { minimum: 'Storage: 5 GB' } } } };
    },
    fetchText: async () => '',
  };
  const service = createSizeService({ http, gapMs: 0, sleep: async () => {} });
  const calls = { load: 0, find: 0 };
  const bg = createBackground({
    loadLibrary: loadLibrary ?? (async () => { calls.load++; return LIB; }),
    findSession: async () => { calls.find++; return session; },
    sizes: () => service,
    settings: () => settings,
    wait: (ms) => { waits.push(ms); return tick(); },
    timing: { startupMs: 1, sizesStartMs: 0 },
  });
  return { bg, settings, looked, waits, fail, calls, service };
}

test('does nothing while the settings are off', async () => {
  const { bg, calls, looked } = setup();
  bg.startup();
  await settle();
  assert.equal(calls.find, 0);
  assert.equal(bg.library(SESSION.steamid), null);
  assert.deepEqual(looked, []);
});

test('loads the library at startup for that account only, without sizes', async () => {
  const { bg, calls, looked, waits } = setup({ library: true });
  bg.startup();
  await until(() => bg.library(SESSION.steamid), 'library');
  assert.equal(waits[0], 1, 'waits for Steam to start first');
  assert.equal(bg.library('76561198000000002'), null);
  await settle();
  assert.equal(calls.load, 1);
  assert.deepEqual(looked, []);
});

test('looks sizes up most copies first, then stops', async () => {
  const { bg, looked } = setup({ library: true, sizes: true });
  let found = 0;
  const off = bg.onSize(() => found++);
  bg.startup();
  await until(() => looked.length === 3, 'three lookups');
  await settle();
  assert.deepEqual(looked, [20, 30, 10]);
  assert.equal(found, 3);
  off();
});

test('steps aside while the page is looking sizes up', async () => {
  const { bg, looked } = setup({ library: true, sizes: true });
  const release = bg.pageLookups();
  bg.startup();
  await settle();
  assert.deepEqual(looked, []);
  release();
  release(); // a second call does nothing
  await until(() => looked.length === 3, 'lookups after release');
});

test('turning the library option off stops work and forgets the library', async () => {
  const { bg, settings, looked } = setup({ library: true, sizes: true });
  bg.startup();
  await until(() => looked.length >= 1, 'first lookup');
  settings.backgroundLibrary = false;
  settings.backgroundSizes = false;
  bg.apply();
  await settle();
  assert.ok(looked.length < 3);
  assert.equal(bg.library(SESSION.steamid), null);
});

test('turning sizes on later picks up the library already loaded', async () => {
  const { bg, settings, looked, calls } = setup({ library: true });
  bg.startup();
  await until(() => bg.library(SESSION.steamid), 'library');
  await settle();
  settings.backgroundSizes = true;
  bg.apply();
  await until(() => looked.length === 3, 'lookups');
  assert.equal(calls.load, 1);
});

test('retries when there is no session yet, then gives up', async () => {
  const { bg, calls } = setup({ library: true, session: null });
  bg.startup();
  await settle();
  assert.equal(calls.find, 5);
  assert.equal(bg.library(SESSION.steamid), null);
});

test('does not retry when the account is not in a family', async () => {
  let loads = 0;
  const { bg, calls } = setup({
    library: true,
    loadLibrary: async () => { loads++; throw new NotInFamilyError(); },
  });
  bg.startup();
  await settle();
  assert.equal(loads, 1);
  assert.equal(calls.find, 1);
});

test('remembers a library the page loaded; the page opens with it only when the option is on', async () => {
  const off = setup();
  off.bg.remember(SESSION.steamid, LIB);
  assert.equal(off.bg.library(SESSION.steamid), null);
  assert.equal(off.bg.recent(SESSION.steamid, 60_000), LIB, 'still shared with store pages');
  await settle();
  assert.equal(off.calls.find, 0, 'no background work with the option off');

  const on = setup({ library: true, sizes: true });
  on.bg.remember(SESSION.steamid, LIB);
  assert.equal(on.bg.library(SESSION.steamid), LIB);
  await until(() => on.looked.length === 3, 'lookups');
  assert.equal(on.calls.find, 0, 'no second library load');
});

test('recent: only for the same account and within the age given', async () => {
  let t = 1000;
  const { bg } = setup();
  const timed = createBackground({
    loadLibrary: async () => LIB, findSession: async () => SESSION, sizes: () => null,
    settings: () => ({ backgroundLibrary: false, backgroundSizes: false }), now: () => t,
  });
  assert.equal(bg.recent(SESSION.steamid, 60_000), null);
  timed.remember(SESSION.steamid, LIB);
  assert.equal(timed.recent('76561198000000002', 60_000), null);
  t += 59_999;
  assert.equal(timed.recent(SESSION.steamid, 60_000), LIB);
  t += 1;
  assert.equal(timed.recent(SESSION.steamid, 60_000), null);
  timed.apply(); // the option is off: background work stops, the library stays
  t -= 1;
  assert.equal(timed.recent(SESSION.steamid, 60_000), LIB);
  timed.dispose();
  assert.equal(timed.recent(SESSION.steamid, 60_000), null);
});

test('pauses after Steam rate limits it, then carries on', async () => {
  const { bg, looked, waits, fail } = setup({ library: true, sizes: true });
  fail.set(20, new RateLimitedError());
  bg.startup();
  await until(() => looked.length === 3, 'lookups');
  assert.ok(waits.includes(15 * 60_000));
  assert.deepEqual(looked, [20, 30, 10]);
});
