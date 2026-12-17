import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSizeCache, sizeCacheSaver, clearSizeCache, dropClearedSizes } from '../frontend/steam-ui/size-cache.ts';

function memoryStore(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = v; },
    removeItem: (k) => { delete data[k]; },
  };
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
  clearSizeCache({ removeItem: () => { throw new Error('nope'); } });
  clearSizeCache(null);
});

test('clearing removes saved sizes, and a closed saver never writes them back', async () => {
  const store = memoryStore();
  const save = sizeCacheSaver(store, 5);
  save({ 10: { gb: 1, t: 1 } });
  await new Promise((r) => setTimeout(r, 20));
  save({ 10: { gb: 1, t: 1 }, 20: { gb: 2, t: 2 } }); // still pending when cleared
  save.close();
  clearSizeCache(store);
  save({ 30: { gb: 3, t: 3 } }); // a lookup that finishes after clearing
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(loadSizeCache(store), {});
});

test('sizes looked up before the last clear are left out', () => {
  const entries = { 10: { gb: 1, t: 100 }, 20: { gb: 2, t: 200 }, 30: { gb: 3, t: 300 } };
  assert.deepEqual(dropClearedSizes(entries, 200), { 30: { gb: 3, t: 300 } });
  assert.deepEqual(dropClearedSizes(entries, 0), entries);
});
