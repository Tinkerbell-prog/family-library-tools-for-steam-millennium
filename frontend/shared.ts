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
// Called as get(key) / set(key, value), which use this plugin's own config. Millennium reads
// set(plugin, key, value) as set(key, value), and its types only allow a string as the second
// argument, so this wrapper types the form that actually works.
const config = {
	get: (key: string): Promise<unknown> => pluginConfig.get(key),
	set: (key: string, value: unknown): Promise<void> =>
		(pluginConfig.set as unknown as (key: string, value: unknown) => Promise<void>)(key, value),
};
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
		config.set(SIZES_CLEARED_KEY, sizesClearedAt).catch(warn);
	} catch (e) {
		warn(e);
	}
	saveSizes = sizeCacheSaver();
	sizeService = createSizeService({ http, onChange: saveSizes });
	return count;
}

// "Since your last visit": one timestamp per family group (Steam's newest latest-copy date seen),
// never a list of games.
const LAST_VISIT_KEY = 'lastVisit';
let lastVisit: Record<string, number> = {};

/** When the family library was last seen, or 0 for the first visit. */
export const readLastVisit = (groupId: string): number => Number(lastVisit[groupId]) || 0;

/** Remember what has been seen. Saving finishes in the background. Never throws. */
export function writeLastVisit(groupId: string, mark: number | null) {
	if (!groupId || !(mark! > 0) || lastVisit[groupId] === mark) return;
	lastVisit = { ...lastVisit, [groupId]: mark! };
	const warn = (e: unknown) => console.warn('[Family Library Tools] Could not save the last visit', e);
	try {
		config.set(LAST_VISIT_KEY, lastVisit).catch(warn);
	} catch (e) {
		warn(e);
	}
}

/**
 * Read the saved settings and when sizes were last cleared. Call once when the plugin loads,
 * before anything uses the settings or the size service.
 */
export async function init() {
	try {
		sizesClearedAt = Number(await config.get(SIZES_CLEARED_KEY)) || 0;
	} catch (_) {
		/* never cleared */
	}
	try {
		const saved = await config.get(LAST_VISIT_KEY);
		if (saved && typeof saved === 'object' && !Array.isArray(saved)) lastVisit = { ...(saved as Record<string, number>) };
	} catch (_) {
		/* first visit */
	}
	await loadSettings({
		load: () => config.get(SETTINGS_KEY),
		save: (value: Settings) => config.set(SETTINGS_KEY, value),
	});
}

export const background = createBackground({
	loadLibrary: (session) => family.loadLibrary(session),
	findSession: async () => (await findClientSession()).session,
	sizes,
	settings: () => getSettings(),
});
