import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('Lua backend: host allowlist, redirects, CSV export', (t) => {
  const r = spawnSync('luajit', [path.join(root, 'test/backend_test.lua'), root], { encoding: 'utf8' });
  if (r.error?.code === 'ENOENT') return t.skip('luajit is not installed');
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
