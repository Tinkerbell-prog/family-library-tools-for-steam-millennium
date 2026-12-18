import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withMark } from '../frontend/steam-ui/marks.ts';

test('a newer mark is saved, per family group', () => {
  assert.deepEqual(withMark({}, 'g1', 100), { g1: 100 });
  assert.deepEqual(withMark({ g1: 100, g2: 5 }, 'g1', 200), { g1: 200, g2: 5 });
});

test('marks never move backward, like the extension', () => {
  // The newest game left the library (a member left), so the page offers an older mark.
  assert.equal(withMark({ g1: 200 }, 'g1', 150), null);
  assert.equal(withMark({ g1: 200 }, 'g1', 200), null, 'the same mark: nothing to save');
});

test('missing group or mark: nothing to save', () => {
  assert.equal(withMark({}, '', 100), null);
  assert.equal(withMark({}, 'g1', null), null);
  assert.equal(withMark({}, 'g1', 0), null);
});
