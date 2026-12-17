import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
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

test('steam-ui reaches the host only through host.ts', () => {
  const dir = path.join(root, 'frontend/steam-ui');
  const files = readdirSync(dir).filter((f) => /\.tsx?$/.test(f));
  assert.ok(files.length > 0);
  const allowed = /^(react|\.\.\/host|\.\.\/core\/[\w./-]+|\.\/[\w.-]+)$/;
  for (const f of files) {
    const src = read(`frontend/steam-ui/${f}`);
    const specs = [...src.matchAll(/(?:from\s+|import\s*\(\s*)'([^']+)'/g)].map((m) => m[1]);
    for (const spec of specs) assert.match(spec, allowed, `${f} imports ${spec}`);
    assert.doesNotMatch(src, /\bbackend\.\w+\(/, `${f} calls the backend directly`);
  }
});
