import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getSettings, getStoredSettings, loadSettings, onSettingsChange, setSetting } from '../frontend/steam-ui/settings.ts';

const OFF = { backgroundLibrary: false, backgroundSizes: false, newCount: false, listLayout: false };

function memoryIo(initial) {
  const io = { value: initial, saves: 0, load: async () => io.value, save: async (v) => { io.saves++; io.value = v; } };
  return io;
}

test('everything is off by default, and with a missing or broken saved value', async () => {
  for (const v of [undefined, null, 'not an object', 42]) {
    await loadSettings(memoryIo(v));
    assert.deepEqual(getSettings(), OFF);
  }
  await loadSettings({ load: async () => { throw new Error('no config'); }, save: async () => {} });
  assert.deepEqual(getSettings(), OFF);
});

test('loads saved settings', async () => {
  await loadSettings(memoryIo({ backgroundLibrary: true, backgroundSizes: true, newCount: true, listLayout: true }));
  assert.deepEqual(getSettings(), { backgroundLibrary: true, backgroundSizes: true, newCount: true, listLayout: true });
});

test('saves each change, and sizes only count as on with the library option', async () => {
  const io = memoryIo(undefined);
  await loadSettings(io);
  await setSetting('backgroundSizes', true);
  assert.deepEqual(io.value, { ...OFF, backgroundSizes: true });
  assert.deepEqual(getStoredSettings(), { ...OFF, backgroundSizes: true });
  assert.deepEqual(getSettings(), OFF);
  await setSetting('backgroundLibrary', true);
  assert.deepEqual(getSettings(), { ...OFF, backgroundLibrary: true, backgroundSizes: true });
  assert.equal(io.saves, 2);
});

test('a change still applies if saving fails', async () => {
  await loadSettings({ load: async () => ({}), save: async () => { throw new Error('full'); } });
  await setSetting('backgroundLibrary', true);
  assert.equal(getSettings().backgroundLibrary, true);
});

test('the new games count is on its own, without the library option', async () => {
  await loadSettings(memoryIo(undefined));
  await setSetting('newCount', true);
  assert.deepEqual(getSettings(), { ...OFF, newCount: true });
});

test('the list layout is on its own, and an open page hears about changes', async () => {
  await loadSettings(memoryIo(undefined));
  let heard = 0;
  const off = onSettingsChange(() => heard++);
  await setSetting('listLayout', true);
  assert.deepEqual(getSettings(), { ...OFF, listLayout: true });
  assert.equal(heard, 1);
  off();
  await setSetting('listLayout', false);
  assert.equal(heard, 1);
});
