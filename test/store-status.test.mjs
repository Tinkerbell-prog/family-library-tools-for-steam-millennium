import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStoreStatus, STORE_LIBRARY_MAX_AGE_MS } from '../frontend/steam-ui/store-status.ts';

const SESSION = { steamid: '76561198000000001', token: 'tok' };
const app = (appid, name, owners, extra = {}) => ({
  appid, name, owners, ownerIds: owners.map((_, i) => String(i)), copies: owners.length, excluded: false, excludeReason: null, ...extra,
});
const LIB = {
  groupId: 'g1',
  apps: [
    app(10, 'Alpha', ['Ana', 'Ben']),
    app(20, 'Beta', ['Ana']),
    app(30, 'Gamma', ['Ben'], { excluded: true, excludeReason: "Can't be shared" }),
  ],
};

// A stand-in for the background's shared library.
function setup({ session = SESSION, loadLibrary } = {}) {
  let t = 0;
  let held = null;
  const calls = { load: 0, session: 0 };
  const shared = {
    recent: (steamid, maxAgeMs) => (held && held.steamid === steamid && t - held.at < maxAgeMs ? held.lib : null),
    remember: (steamid, lib) => { held = { steamid, lib, at: t }; },
  };
  const status = createStoreStatus({
    steamId: () => session?.steamid ?? null,
    findSession: async () => { calls.session++; return session; },
    loadLibrary: loadLibrary ?? (async () => { calls.load++; return LIB; }),
    ...shared,
  });
  return { status, calls, shared, advance: (ms) => { t += ms; } };
}

test('a game in the family library gets its copies and owners', async () => {
  const { status } = setup();
  assert.deepEqual(await status.familyStatus('10'), { text: '2 copies (Ana, Ben)', copies: 2, owners: ['Ana', 'Ben'], excluded: false });
});

test('games that can\'t be borrowed show the reason; unknown games and bad ids add nothing', async () => {
  const { status } = setup();
  assert.equal((await status.familyStatus('30')).text, "Can't be shared");
  assert.equal(await status.familyStatus('99'), null);
  assert.equal(await status.familyStatus('10; drop'), null);
  assert.equal(await status.familyStatus(undefined), null);
});

test('signed out, or a failed load: nothing', async () => {
  assert.equal(await setup({ session: null }).status.familyStatus('10'), null);
  const failing = setup({ loadLibrary: async () => { throw new Error('expired'); } });
  assert.equal(await failing.status.familyStatus('10'), null);
  assert.equal(await failing.status.bundleStatus([{ appid: '10' }, { appid: '20' }]), null);
});

test('the library loads once an hour, and pages asking at once share one load', async () => {
  const { status, calls, advance } = setup();
  await Promise.all([status.familyStatus('10'), status.familyStatus('20'), status.bundleStatus([{ appid: '10' }, { appid: '20' }])]);
  assert.equal(calls.load, 1);
  advance(STORE_LIBRARY_MAX_AGE_MS - 1);
  await status.familyStatus('10');
  assert.equal(calls.load, 1);
  advance(1);
  await status.familyStatus('10');
  assert.equal(calls.load, 2);
});

test('uses a library the plugin already loaded within the hour, and shares the one it loads', async () => {
  const { status, calls, shared, advance } = setup();
  shared.remember(SESSION.steamid, LIB); // loaded at startup or by the Family Library page
  assert.equal((await status.familyStatus('10')).copies, 2);
  assert.equal(calls.load, 0);
  advance(STORE_LIBRARY_MAX_AGE_MS);
  await status.familyStatus('10');
  assert.equal(calls.load, 1);
  assert.equal(shared.recent(SESSION.steamid, 1), LIB, 'the new load is shared');
});

test('the login cookie is read only when the library has to load', async () => {
  const { status, calls, shared } = setup();
  shared.remember(SESSION.steamid, LIB);
  await status.familyStatus('10');
  await status.bundleStatus([{ appid: '10' }, { appid: '20' }]);
  assert.equal(calls.session, 0, 'the shared library is found by SteamID alone');
  const fresh = setup();
  await Promise.all([fresh.status.familyStatus('10'), fresh.status.familyStatus('20')]);
  assert.equal(fresh.calls.session, 1, 'pages asking at once share one cookie read');
});

test('a library for another account is not used', async () => {
  const { status, calls, shared } = setup();
  shared.remember('76561198000000002', LIB);
  await status.familyStatus('10');
  assert.equal(calls.load, 1);
});

test('a failed load is tried again on the next page', async () => {
  let fail = true;
  const { status } = setup({ loadLibrary: async () => { if (fail) { fail = false; throw new Error('offline'); } return LIB; } });
  assert.equal(await status.familyStatus('10'), null);
  assert.equal((await status.familyStatus('10')).copies, 2);
});

test('bundle tags: copy range and one line per item; needs two or more items', async () => {
  const { status } = setup();
  const badge = await status.bundleStatus([{ appid: '10', name: 'Alpha' }, { appid: '20', name: 'Beta' }, { appid: '77', name: 'Some DLC' }]);
  assert.equal(badge.tag, '1–2 copies');
  assert.deepEqual(badge.lines.slice(0, 3), ['Alpha: 2 copies (Ana, Ben)', 'Beta: 1 copy (Ana)', 'Some DLC: not counted']);
  assert.equal(await status.bundleStatus([{ appid: '10' }]), null);
  assert.equal(await status.bundleStatus('not a list'), null);
  assert.equal(await status.bundleStatus([{ appid: 'x' }, { appid: '10' }]), null); // only one valid item
});

const decode = (text) => JSON.parse(decodeURIComponent(text));

test('the store page calls trade URL-encoded JSON both ways, so only ASCII crosses', async () => {
  const { status } = setup();
  assert.deepEqual(decode(await status.familyStatusJson('10')).owners, ['Ana', 'Ben']);
  assert.equal(decode(await status.familyStatusJson('99')), null);
  const items = [{ appid: '10', name: 'Alpha' }, { appid: '20', name: 'Beta' }, { appid: '88', name: 'Pokémon Café DLC' }];
  const reply = await status.bundleStatusJson(encodeURIComponent(JSON.stringify(items)));
  assert.match(reply, /^[\x20-\x7e]*$/);
  const badge = decode(reply);
  assert.equal(badge.tag, '1–2 copies');
  assert.equal(badge.lines[2], 'Pokémon Café DLC: not counted');
});

test('broken or oversized item lists answer null', async () => {
  const { status } = setup();
  assert.equal(decode(await status.bundleStatusJson('%E0%A4%A')), null);
  assert.equal(decode(await status.bundleStatusJson('not json')), null);
  assert.equal(decode(await status.bundleStatusJson(undefined)), null);
  assert.equal(decode(await status.bundleStatusJson('x'.repeat(50_001))), null);
});

test('Big Picture purchase options: one answer for all, owners for a game, one line per family game in a bundle and a count of the rest', async () => {
  const { status, calls } = setup();
  const options = [
    [{ appid: '10', name: 'Alpha' }],
    [{ appid: '10', name: 'Alpha' }, { appid: '88', name: 'Some DLC' }, { appid: '30', name: 'Gamma' }],
    [{ appid: '88', name: 'Some DLC' }, { appid: '99', name: 'Other' }],
    [{ appid: '99', name: 'Other' }],
    [],
    [{ appid: '20', name: 'Beta' }, { appid: '20', name: 'Beta Season Pass' }],
  ];
  assert.deepEqual(await status.optionsStatus(options), [
    { lines: ['2 copies (Ana, Ben)'], missing: 0 },
    { lines: ['Alpha: 2 copies (Ana, Ben)', "Gamma: Can't be shared"], missing: 1 },
    null,
    null,
    null,
    { lines: ['Beta: 1 copy (Ana)'], missing: 1 },
  ]);
  assert.equal(calls.load, 1);
  const reply = await status.optionsStatusJson(encodeURIComponent(JSON.stringify([[{ appid: '20', name: 'Pokémon Café' }]])));
  assert.match(reply, /^[\x20-\x7e]*$/);
  assert.deepEqual(decode(reply), [{ lines: ['1 copy (Ana)'], missing: 0 }]);
  assert.deepEqual(decode(await status.optionsStatusJson('not json')), []);
});
