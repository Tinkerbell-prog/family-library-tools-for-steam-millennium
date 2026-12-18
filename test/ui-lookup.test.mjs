import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { isDesktopLibraryPath, isGamepadLibraryPath, retryDelay, startLookup, steamWindowPath } from '../frontend/steam-ui/ui-lookup.ts';

const VISIT = { fastMs: 300, fastTries: 10, maxMs: 2000, slowAfter: Infinity, slowMs: 0 };
const FALLBACK = { fastMs: 300, fastTries: 3, maxMs: 1000, slowAfter: 10, slowMs: 30000 };

// Moves the mocked clock forward in small steps, so timers set along the way run too.
const advance = (ms) => {
  for (let left = ms; left > 0; left -= 100) mock.timers.tick(Math.min(100, left));
};

// A lookup on a page address the test controls; counts walks and warnings.
function setup(t, { path = '', found = () => false, ready } = {}) {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  t.after(() => mock.timers.reset());
  const s = { path, walks: 0, missing: 0, errors: 0 };
  s.lookup = startLookup({
    where: () => s.path,
    wanted: (p) => p === '/library',
    scan: () => (s.walks++, found(s)),
    ready,
    pollMs: 300,
    visitTries: 5,
    visit: VISIT,
    fallback: FALLBACK,
    onMissing: () => s.missing++,
    onError: () => s.errors++,
  });
  t.after(() => s.lookup.stop());
  return s;
}

test('page addresses seen in Steam', () => {
  assert.equal(isGamepadLibraryPath('/library'), true);
  assert.equal(isGamepadLibraryPath('/library/home'), false);
  assert.equal(isGamepadLibraryPath('/library/app/2073850'), false);
  assert.equal(isGamepadLibraryPath('/steamweb'), false);
  assert.equal(isDesktopLibraryPath('/library/home'), true);
  assert.equal(isDesktopLibraryPath('/library/app/2073850'), true);
  assert.equal(isDesktopLibraryPath('/browser/'), false);
  assert.equal(isDesktopLibraryPath('/libraryx'), false);
});

test('reads the address of the desktop or Big Picture window', (t) => {
  const win = (pathname) => ({ m_history: { location: { pathname } } });
  const set = (store) => (globalThis.SteamUIStore = store && { WindowStore: store });
  t.after(() => delete globalThis.SteamUIStore);

  set(null);
  assert.equal(steamWindowPath(false), null);
  // Desktop: no Big Picture window.
  set({ MainWindowInstance: win('/browser/'), GamepadUIMainWindowInstance: undefined });
  assert.equal(steamWindowPath(false), '/browser/');
  assert.equal(steamWindowPath(true), '');
  // Big Picture: Steam reports its window as the main window too.
  const bpm = win('/library');
  set({ MainWindowInstance: bpm, GamepadUIMainWindowInstance: bpm });
  assert.equal(steamWindowPath(true), '/library');
  assert.equal(steamWindowPath(false), '');
  // A window without a readable address.
  set({ MainWindowInstance: {}, GamepadUIMainWindowInstance: undefined });
  assert.equal(steamWindowPath(false), null);
});

test('walks only on the wanted page and stops once patched', (t) => {
  const s = setup(t, { path: '/library/home', found: (s) => s.walks === 3 });
  advance(10000);
  assert.equal(s.walks, 0);
  s.path = '/library';
  advance(300);
  assert.equal(s.walks, 1);
  advance(10000);
  assert.equal(s.walks, 3);
  assert.equal(s.missing, 0);
});

test('each visit gets a limited number of walks, warning once', (t) => {
  const s = setup(t, { path: '/library' });
  advance(60000);
  assert.equal(s.walks, 5);
  assert.equal(s.missing, 1);
  s.path = '/library/home';
  advance(300);
  s.path = '/library';
  advance(60000);
  assert.equal(s.walks, 10);
  assert.equal(s.missing, 1);
});

test('walks quickly at first on a visit, then slower', (t) => {
  const s = setup(t, { path: '/library' });
  assert.equal(s.walks, 1);
  advance(300);
  assert.equal(s.walks, 2);
  advance(2700);
  assert.equal(s.walks, 5);
});

test('without an address, waits until ready, then backs off', (t) => {
  let ready = false;
  const s = setup(t, { path: null, ready: () => ready });
  advance(5000);
  assert.equal(s.walks, 0);
  ready = true;
  advance(300 * 3);
  const quick = s.walks;
  assert.ok(quick >= 3);
  advance(10 * 60000);
  assert.equal(s.missing, 1);
  const before = s.walks;
  advance(60000);
  assert.ok(s.walks - before <= 2, 'one walk every 30 s once slowed');
});

test('reset starts a new visit at once', (t) => {
  const s = setup(t, { path: '/library' });
  advance(60000);
  assert.equal(s.walks, 5);
  s.lookup.reset();
  advance(1);
  assert.equal(s.walks, 6);
});

test('stops after an error', (t) => {
  const s = setup(t, { path: '/library', found: () => { throw new Error('boom'); } });
  advance(60000);
  assert.equal(s.walks, 1);
  assert.equal(s.errors, 1);
});

test('looks quickly at first, then backs off, then slows down for good', () => {
  const plan = { fastMs: 300, fastTries: 3, maxMs: 1000, slowAfter: 10, slowMs: 30000 };
  const delays = Array.from({ length: 11 }, (_, i) => retryDelay(i + 1, plan));
  assert.deepEqual(delays, [300, 300, 300, 450, 675, 1000, 1000, 1000, 1000, 30000, 30000]);
});

test('the real plans reach the slow pace after about 10 minutes', () => {
  const plans = {
    tab: { fastMs: 300, fastTries: 20, maxMs: 2000, slowAfter: 300, slowMs: 30000 },
    sidebar: { fastMs: 2000, fastTries: 15, maxMs: 5000, slowAfter: 130, slowMs: 30000 },
  };
  for (const plan of Object.values(plans)) {
    let total = 0;
    for (let n = 1; n < plan.slowAfter; n++) total += retryDelay(n, plan);
    assert.ok(total > 8 * 60000 && total < 12 * 60000, `${total} ms`);
  }
});
