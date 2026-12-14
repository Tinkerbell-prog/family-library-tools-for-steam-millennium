// Services shared by the Family Library page and the background loader, for the whole
// Steam session: one HTTP adapter, one family client and one size service, so every size
// lookup goes through the same throttle.
import { pluginConfig } from 'millennium';
import { createFamilyClient, createSizeService } from './core/index.js';
import { createBackendAdapter } from './steam-http';
import { findClientSession } from './session';
import { loadSizeCache, sizeCacheSaver, clearSizeCache, dropClearedSizes } from './size-cache';
import { createBackground } from './background';
import { getSettings, loadSettings, type Settings } from './settings';

// Millennium's plugin config: saved to disk right away, unlike the client's localStorage.
const PLUGIN = 'family-library-tools';
const SETTINGS_KEY = 'settings';
const SIZES_CLEARED_KEY = 'sizesClearedAt';

export const http = createBackendAdapter((url) => backend.steam_get(url));
export const family = createFamilyClient(http);

let sizesClearedAt = 0;
let saveSizes = sizeCacheSaver();
let sizeService: ReturnType<typeof createSizeService> | null = null;

/** The current size service. Read it each time; clearing saved sizes replaces it. */
export const sizes = () =>
	(sizeService ??= createSizeService({ http, initial: dropClearedSizes(loadSizeCache(), sizesClearedAt), onChange: saveSizes }));

/** Forget every saved size and start over. Returns how many were saved. */
export function clearSavedSizes(): number {
	const count = Object.keys(sizes().entries()).length;
	saveSizes.close();
	clearSizeCache();
	sizesClearedAt = Date.now();
	const warn = (e: unknown) => console.warn('[Family Library Tools] Could not save when sizes were cleared', e);
	try {
		pluginConfig.set(PLUGIN, SIZES_CLEARED_KEY, sizesClearedAt).catch(warn);
	} catch (e) {
		warn(e);
	}
	saveSizes = sizeCacheSaver();
	sizeService = createSizeService({ http, onChange: saveSizes });
	return count;
}

/**
 * Read the saved settings and when sizes were last cleared. Call once when the plugin loads,
 * before anything uses the settings or the size service.
 */
export async function init() {
	try {
		sizesClearedAt = Number(await pluginConfig.get(PLUGIN, SIZES_CLEARED_KEY)) || 0;
	} catch (_) {
		/* never cleared */
	}
	await loadSettings({
		load: () => pluginConfig.get(PLUGIN, SETTINGS_KEY),
		save: (value: Settings) => pluginConfig.set(PLUGIN, SETTINGS_KEY, value),
	});
}

export const background = createBackground({
	loadLibrary: (session) => family.loadLibrary(session),
	findSession: async () => (await findClientSession()).session,
	sizes,
	settings: () => getSettings(),
});
