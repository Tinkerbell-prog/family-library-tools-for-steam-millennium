import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createNewCount, countText, COUNT_TIMING } from '../frontend/steam-ui/new-count.ts';
import { NotInFamilyError } from '../frontend/core/index.js';

const tick = () => new Promise((r) => setImmediate(r));
const settle = async () => { for (let i = 0; i < 50; i++) await tick(); };

const SESSION = { steamid: '76561198000000001', token: 'tok' };
const app = (appid, acquiredAt, excluded = false) => ({ appid, name: `Game ${appid}`, acquiredAt, excluded });
const APPS = [app(1, 1000), app(2, 2000), app(3, 3000), app(4, 4000, true)];

function setup({ on = true, from = 1500, session = SESSION, loadApps } = {}) {
  const settings = { backgroundLibrary: false, backgroundSizes: false, newCount: on };
  const waits = [];
  const started = [];
  const seen = [];
  const calls = { load: 0 };
  let release = null;
  const nc = createNewCount({
    findSession: async () => session,
    loadApps: loadApps ?? (async () => { calls.load++; return { groupId: 'g1', apps: APPS }; }),
    readCountFrom: () => from,
    startCounting: (groupId, mark) => started.push([groupId, mark]),
    settings: () => settings,
    // Each wait parks the loop until the test lets it go on, so one check runs at a time.
    wait: (ms) => { waits.push(ms); return new Promise((r) => { release = r; }); },
    now: () => 9999,
    timing: { startupMs: 5 },
  });
  nc.subscribe((n) => seen.push(n));
  const next = async () => { release?.(); await settle(); };
  return { nc, settings, waits, started, seen, calls, next };
}

test('off by default: no checks and no count', async () => {
  const { nc, calls, waits } = setup({ on: false });
  nc.startup();
  await settle();
  assert.equal(calls.load, 0);
  assert.deepEqual(waits, []);
  assert.equal(nc.count(), 0);
});

test('counts borrowable games newer than the saved date, then checks every 6 hours', async () => {
  const { nc, waits, seen, calls, next } = setup({ from: 1500 });
  nc.startup();
  await settle();
  assert.deepEqual(waits, [5]); // waits for Steam to start first
  await next();
  assert.equal(calls.load, 1);
  assert.equal(nc.count(), 2); // games 2 and 3; game 4 can't be borrowed
  assert.deepEqual(seen, [2]);
  assert.deepEqual(waits, [5, COUNT_TIMING.periodMs]);
  await next();
  assert.equal(calls.load, 2);
  assert.deepEqual(seen, [2]); // unchanged, so listeners aren't called again
});

test('the first check only saves where to start counting', async () => {
  const { nc, started, next } = setup({ from: null });
  nc.startup();
  await settle();
  await next();
  assert.deepEqual(started, [['g1', 4000]]); // the newest date, including excluded games
  assert.equal(nc.count(), 0);
});

test('signed out or a failed request: try again soon a few times, then every 30 minutes', async () => {
  const quick = COUNT_TIMING.quickRetryMs;
  const a = setup({ session: null });
  a.nc.startup();
  await settle();
  for (let i = 0; i <= quick.length; i++) await a.next();
  assert.deepEqual(a.waits, [5, ...quick, COUNT_TIMING.retryMs]);

  const b = setup({ loadApps: async () => { throw new Error('network'); } });
  b.nc.startup();
  await settle();
  await b.next();
  assert.equal(b.waits.at(-1), quick[0]);
});

test('a check that works resets the quick retries', async () => {
  let fail = 2;
  const { nc, waits, next } = setup({
    loadApps: async () => { if (fail-- > 0) throw new Error('login not ready'); return { groupId: 'g1', apps: APPS }; },
  });
  nc.startup();
  await settle();
  for (let i = 0; i < 3; i++) await next();
  const quick = COUNT_TIMING.quickRetryMs;
  assert.deepEqual(waits, [5, quick[0], quick[1], COUNT_TIMING.periodMs]);
  assert.equal(nc.count(), 2);
});

test('not in a family: no count, check again later', async () => {
  const { nc, waits, next } = setup({ loadApps: async () => { throw new NotInFamilyError(); } });
  nc.startup();
  await settle();
  await next();
  assert.equal(nc.count(), 0);
  assert.equal(waits.at(-1), COUNT_TIMING.periodMs);
});

test('opening the page clears the count', async () => {
  const { nc, seen, next } = setup();
  nc.startup();
  await settle();
  await next();
  nc.pageShowed();
  assert.equal(nc.count(), 0);
  assert.deepEqual(seen, [2, 0]);
});

test('turning the setting off stops checking and clears the count', async () => {
  const { nc, settings, calls, next } = setup();
  nc.startup();
  await settle();
  await next();
  settings.newCount = false;
  nc.apply();
  assert.equal(nc.count(), 0);
  await next();
  assert.equal(calls.load, 1);
});

test('turning it on again starts one loop, checking right away', async () => {
  const { nc, settings, calls, next } = setup();
  nc.startup();
  await settle();
  await next(); // first check done, loop parked for 6 hours
  settings.newCount = false;
  nc.apply();
  settings.newCount = true;
  nc.apply();
  nc.apply(); // already running
  await settle();
  assert.equal(calls.load, 2);
});

test('count text: blank for none, 99+ past 99', () => {
  assert.equal(countText(0), '');
  assert.equal(countText(7), '7');
  assert.equal(countText(99), '99');
  assert.equal(countText(150), '99+');
});
