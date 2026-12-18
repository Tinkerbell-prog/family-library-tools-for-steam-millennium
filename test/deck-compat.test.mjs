import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, RateLimitedError } from '../frontend/core/index.js';
import { createDeckCompatService, parseDeckCompat, deckCompatUrl, matchesDeck } from '../frontend/steam-ui/deck-compat.ts';

// Trimmed GetItems response (public store data): verified, playable, unrated, not found.
const DECK_JSON = { response: { store_items: [
  { id: 620, appid: 620, success: 1, platforms: { windows: true, steam_deck_compat_category: 3 } },
  { id: 10, appid: 10, success: 1, platforms: { windows: true, steam_deck_compat_category: 2 } },
  { id: 30, appid: 30, success: 1, platforms: { windows: true } },
  { id: 1, success: 15 },
] } };

function fakeHttp(respond) {
  const calls = [];
  return { calls, fetchJson: async (url) => { calls.push(url); return respond(url); } };
}

test('parseDeckCompat reads ratings and counts unrated or unknown games as untested', () => {
  assert.deepEqual(parseDeckCompat(DECK_JSON, [620, 10, 30, 1, 5]), { 620: 3, 10: 2, 30: 0, 1: 0, 5: 0 });
  assert.deepEqual(parseDeckCompat(null, [7]), { 7: 0 });
  const url = deckCompatUrl([620, 10]);
  assert.ok(url.startsWith('https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json='));
  const input = JSON.parse(decodeURIComponent(url.split('input_json=')[1]));
  assert.deepEqual(input.ids, [{ appid: 620 }, { appid: 10 }]);
  assert.equal(input.data_request.include_platforms, true);
});

test("matchesDeck follows Steam's library filter levels", () => {
  assert.equal(matchesDeck(1, 'all'), true);
  assert.equal(matchesDeck(undefined, 'all'), true);
  assert.equal(matchesDeck(undefined, 'untested'), false, 'not looked up yet');
  assert.deepEqual([3, 2, 1, 0].map((c) => matchesDeck(c, 'verified')), [true, false, false, false]);
  assert.deepEqual([3, 2, 1, 0].map((c) => matchesDeck(c, 'playable')), [true, true, false, false]);
  assert.deepEqual([3, 2, 1, 0].map((c) => matchesDeck(c, 'untested')), [true, true, false, true]);
});

test('Deck service batches, caches, expires and maps rate limits', async () => {
  let clock = 1_000_000;
  const slept = [];
  const saved = [];
  const progress = [];
  const http = fakeHttp(() => DECK_JSON);
  const svc = createDeckCompatService({
    http, batch: 2, gapMs: 1000, ttlMs: 10_000, now: () => clock,
    sleep: async (ms) => { slept.push(ms); clock += ms; },
    onChange: (e) => saved.push(e),
    initial: { 99: { c: 3, t: clock - 20_000 }, 620: { c: 3, t: clock - 1 } },
  });
  assert.equal(svc.categoryOf(99), undefined, 'stale entry dropped');
  assert.deepEqual(svc.missing([620, 10, 30, 10]), [10, 30]);
  await svc.lookupMany([620, 10, 30, 1], { onProgress: (d, t) => progress.push([d, t]) });
  assert.equal(http.calls.length, 2, 'three missing games in batches of two');
  assert.deepEqual([svc.categoryOf(10), svc.categoryOf(30), svc.categoryOf(1)], [2, 0, 0]);
  assert.deepEqual(progress, [[2, 3], [3, 3]]);
  assert.deepEqual(slept, [1000], 'waited between the two requests');
  assert.equal(saved.at(-1)[10].c, 2);
  await svc.lookupMany([10, 30]);
  assert.equal(http.calls.length, 2, 'cached');
  const limited = createDeckCompatService({
    http: fakeHttp(() => { throw new ApiError('slow down', 429); }), sleep: async () => {},
  });
  await assert.rejects(limited.lookupMany([5]), RateLimitedError);
});
