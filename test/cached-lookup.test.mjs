import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cachedLookup, RETRY_MS } from '../frontend/steam-ui/cached-lookup.ts';

function setup(results) {
  let t = 1_000_000;
  let calls = 0;
  const get = cachedLookup(() => results[Math.min(calls++, results.length - 1)], () => t);
  return { get, calls: () => calls, advance: (ms) => { t += ms; } };
}

test('a miss is not looked up again for a few seconds, then is', () => {
  const l = setup([null, { a: 'x' }]);
  assert.equal(l.get(), null);
  for (let i = 0; i < 50; i++) l.get(); // renders in the meantime
  assert.equal(l.calls(), 1);
  l.advance(RETRY_MS);
  assert.deepEqual(l.get(), { a: 'x' });
  assert.equal(l.calls(), 2);
});

test('a found result is kept for good', () => {
  const l = setup([{ a: 'x' }, null]);
  assert.deepEqual(l.get(), { a: 'x' });
  l.advance(RETRY_MS * 10);
  assert.deepEqual(l.get(), { a: 'x' });
  assert.equal(l.calls(), 1);
});
