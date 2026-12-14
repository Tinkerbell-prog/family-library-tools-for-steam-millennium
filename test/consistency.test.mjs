import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(path.join(root, p), 'utf8');

test('plugin version matches in package.json, millennium.toml and the UI', () => {
  const pkg = JSON.parse(read('package.json')).version;
  const toml = read('millennium.toml').match(/^\[plugin\][\s\S]*?^version\s*=\s*"([^"]+)"/m)?.[1];
  const ui = read('frontend/config.ts').match(/PLUGIN_VERSION = '([^']+)'/)?.[1];
  assert.equal(toml, pkg);
  assert.equal(ui, pkg);
});

test('core was synced by sync-core, not hand-made', () => {
  const src = JSON.parse(read('frontend/core/CORE_SOURCE.json'));
  assert.equal(src.repo, 'family-library-tools-for-steam');
  assert.match(src.version, /^\d+\.\d+\.\d+$/);
});
