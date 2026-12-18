import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSteamFilters, setSteamDeck, setSteamPlay, setSteamPlayer, installState } from '../frontend/steam-ui/library-filters.ts';

// A stand-in for Steam's controller library filter, behaving like the client's SelectOption:
// a Steam Deck choice clears the others (15 = all games), and play states combine freely.
function fakeSteam(groups) {
  const filterGroups = groups.map((rgOptions) => ({ rgOptions: [...rgOptions], bAcceptUnion: false }));
  const filter = {
    m_filterSpec: { filterGroups },
    SelectOption(group, option, selected) {
      const r = filterGroups[group].rgOptions;
      if (group === 2 && option >= 12 && option <= 15 && selected) {
        for (let o = 12; o <= 15; o++) if (r.includes(o)) r.splice(r.indexOf(o), 1);
        if (option === 15) return;
      }
      const i = r.indexOf(option);
      if (selected && i < 0) r.push(option); else if (!selected && i >= 0) r.splice(i, 1);
    },
  };
  globalThis.uiStore = { m_collectionsAppFilterGamepad: filter };
  return filterGroups;
}

test('reads Steam Deck compatibility, play state and players from Steam\'s filter', () => {
  fakeSteam([[1, 2, 8192], [3, 2], [13, 7]]);
  const f = readSteamFilters();
  assert.equal(f.deck, 'playable');
  assert.deepEqual([...f.play].sort(), ['played', 'ready']);
  assert.deepEqual([...f.players], ['single']);
  fakeSteam([[1, 2, 8192], [], [27, 9]]);
  const g = readSteamFilters();
  assert.equal(g.deck, 'all');
  assert.equal(g.play.size, 0);
  assert.deepEqual([...g.players].sort(), ['coop', 'onecopy']);
  delete globalThis.uiStore;
  assert.equal(readSteamFilters(), null, 'no library filters in this client');
});

test('changes Steam\'s filter through its own SelectOption', () => {
  const groups = fakeSteam([[1, 2, 8192], [1], [12, 8]]);
  setSteamDeck('untested');
  assert.deepEqual(groups[2].rgOptions, [8, 14]);
  setSteamDeck('all');
  assert.deepEqual(groups[2].rgOptions, [8]);
  setSteamPlay('played', true);
  assert.deepEqual(groups[1].rgOptions, [1, 3], 'installed and played combine');
  setSteamPlay('never', true);
  assert.deepEqual(groups[1].rgOptions, [1, 4], 'never played unchecks played');
  setSteamPlay('ready', true);
  assert.deepEqual(groups[1].rgOptions, [4, 2], 'ready to play unchecks installed');
  setSteamPlay('never', false);
  assert.deepEqual(groups[1].rgOptions, [2], 'unchecking leaves the others alone');
  setSteamPlayer('single', true);
  setSteamPlayer('multi', false);
  assert.deepEqual(groups[2].rgOptions, [7]);
  assert.deepEqual(groups[0].rgOptions, [1, 2, 8192], 'other groups left alone');
  delete globalThis.uiStore;
  setSteamPlay('played', true); // no filter: does nothing, doesn't throw
});

test('install state comes from the client\'s app details', () => {
  const apps = {
    1: { local_per_client_data: { installed: true }, per_client_data: [{ installed: true }] },
    2: { local_per_client_data: { installed: false }, per_client_data: [{ installed: false }, { installed: true }] },
    3: { local_per_client_data: { installed: false }, per_client_data: [] },
  };
  globalThis.appStore = { GetAppOverviewByAppID: (id) => apps[id] };
  assert.deepEqual(installState(1), { installed: true, ready: true });
  assert.deepEqual(installState(2), { installed: false, ready: true }, 'installed on another computer');
  assert.deepEqual(installState(3), { installed: false, ready: false });
  assert.deepEqual(installState(4), { installed: false, ready: false }, 'not in this library');
  delete globalThis.appStore;
});
