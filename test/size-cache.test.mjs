import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSizeCache, sizeCacheSaver } from '../frontend/size-cache.ts';

function memoryStore(initial = {}) {
  const data = { ...initial };
  return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = v; } };
}

test('loads an empty cache when nothing is saved or the value is broken', () => {
  assert.deepEqual(loadSizeCache(memoryStore()), {});
  assert.deepEqual(loadSizeCache(memoryStore({ 'family-library-tools:size-cache': 'not json' })), {});
  assert.deepEqual(loadSizeCache(memoryStore({ 'family-library-tools:size-cache': '[1,2]' })), {});
  assert.deepEqual(loadSizeCache(null), {});
});

test('saves debounced and loads back', async () => {
  const store = memoryStore();
  const save = sizeCacheSaver(store, 5);
  save({ 10: { gb: 1, t: 1 } });
  save({ 10: { gb: 1, t: 1 }, 20: { gb: null, t: 2 } });
  await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual(loadSizeCache(store), { 10: { gb: 1, t: 1 }, 20: { gb: null, t: 2 } });
});

test('a failing store does not throw', async () => {
  const save = sizeCacheSaver({ getItem: () => null, setItem: () => { throw new Error('full'); } }, 1);
  save({});
  await new Promise((r) => setTimeout(r, 10));
});
