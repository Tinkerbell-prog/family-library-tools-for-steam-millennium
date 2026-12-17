import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { forgetPages, keepFilters, keepOpened, keptPage } from '../frontend/steam-ui/page-memory.ts';

beforeEach(() => forgetPages());

test('a page opened fresh has nothing to restore', () => {
  assert.equal(keptPage(false, 1), null);
  assert.equal(keptPage(true, 1), null);
});

test('coming back to the same request restores filters and the opened game', () => {
  keepFilters(false, 3, { query: 'portal', n: 1 });
  keepOpened(false, 3, 620);
  assert.deepEqual(keptPage(false, 3), { filters: { query: 'portal', n: 1 }, openedAppid: 620 });
});

test('later filter changes keep the opened game', () => {
  keepOpened(false, 3, 620);
  keepFilters(false, 3, { query: 'half' });
  assert.deepEqual(keptPage(false, 3), { filters: { query: 'half' }, openedAppid: 620 });
});

test('opening the page anew starts fresh and forgets the opened game', () => {
  keepFilters(false, 3, { query: 'portal' });
  keepOpened(false, 3, 620);
  assert.equal(keptPage(false, 4), null);
  keepFilters(false, 4, { query: '' });
  assert.deepEqual(keptPage(false, 4), { filters: { query: '' }, openedAppid: null });
});

test("the Big Picture tab keeps its own memory whatever the page's request", () => {
  keepFilters(true, 3, { sortKey: 'name' });
  keepOpened(true, 3, 70);
  keepFilters(false, 5, { query: 'x' });
  assert.deepEqual(keptPage(true, 9), { filters: { sortKey: 'name' }, openedAppid: 70 });
  assert.deepEqual(keptPage(false, 5), { filters: { query: 'x' }, openedAppid: null });
});
