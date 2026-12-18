import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getSettings, getStoredSettings, libraryTabBlockedBy, loadSettings, onSettingsChange, setSetting } from '../frontend/steam-ui/settings.ts';

const SAVED_OFF = { backgroundLibrary: false, backgroundSizes: false, newCount: false, listLayout: false };
const OFF = { ...SAVED_OFF, libraryTab: false };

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
  assert.deepEqual(getSettings(), { backgroundLibrary: true, backgroundSizes: true, newCount: true, listLayout: true, libraryTab: false });
});

test('saves each change, and sizes only count as on with the library option', async () => {
  const io = memoryIo(undefined);
  await loadSettings(io);
  await setSetting('backgroundSizes', true);
  assert.deepEqual(io.value, { ...SAVED_OFF, backgroundSizes: true });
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

test('the library tab follows the host default until the user changes it', async () => {
  const io = memoryIo(undefined);
  await loadSettings(io, { libraryTab: true });
  assert.equal(getSettings().libraryTab, true);
  assert.equal(getStoredSettings().libraryTab, true);
  await setSetting('newCount', true);
  assert.equal('libraryTab' in io.value, false, 'an untouched default is not saved');
  await setSetting('libraryTab', false);
  assert.equal(io.value.libraryTab, false);
  await loadSettings(io, { libraryTab: true });
  assert.equal(getSettings().libraryTab, false, 'a saved choice wins over the default');
  await loadSettings(memoryIo({ libraryTab: true }));
  assert.equal(getSettings().libraryTab, true);
  await loadSettings(memoryIo(undefined));
  assert.equal(getSettings().libraryTab, false, 'off without a host default');
});

test('a host can rule the library tab out, whatever was saved', async () => {
  const io = memoryIo({ libraryTab: true });
  await loadSettings(io, { libraryTab: false, libraryTabBlockedBy: 'TabMaster' });
  assert.equal(libraryTabBlockedBy(), 'TabMaster');
  assert.equal(getSettings().libraryTab, false);
  assert.equal(getStoredSettings().libraryTab, false);
  assert.equal(io.value.libraryTab, true, 'the saved choice is kept for when it is allowed again');
  await loadSettings(io, { libraryTab: false });
  assert.equal(libraryTabBlockedBy(), undefined);
  assert.equal(getSettings().libraryTab, true);
});
