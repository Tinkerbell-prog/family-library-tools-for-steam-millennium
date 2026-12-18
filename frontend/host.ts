// Everything the shared client UI in ./steam-ui needs from the plugin host, for Millennium.
// The files in ./steam-ui import Steam's components and the host's services only from here,
// never from 'millennium' directly.
//
// Plain imports, then exports: the plugin's other files only ever import from 'millennium', so
// the build treats it the same way here.
import {
	ChromeDevToolsProtocol,
	ConfirmModal,
	DialogButton,
	DialogButtonPrimary,
	DialogCheckbox,
	Dropdown,
	ErrorBoundary,
	fakeRenderComponent,
	Field,
	findClassModule,
	findInReactTree,
	findModule,
	Focusable,
	focusRingClasses,
	getReactRoot,
	Menu,
	MenuItem,
	ModalPosition,
	Navigation,
	pluginConfig,
	showContextMenu,
	showModal,
	Spinner,
	TextField,
	Toggle,
} from 'millennium';
import { PLUGIN_VERSION } from './config';
import type { SettingDefaults } from './steam-ui/settings';

export {
	ConfirmModal,
	DialogButton,
	DialogButtonPrimary,
	DialogCheckbox,
	Dropdown,
	ErrorBoundary,
	fakeRenderComponent,
	Field,
	findClassModule,
	findInReactTree,
	findModule,
	Focusable,
	focusRingClasses,
	getReactRoot,
	Menu,
	MenuItem,
	ModalPosition,
	Navigation,
	PLUGIN_VERSION,
	showContextMenu,
	showModal,
	Spinner,
	TextField,
	Toggle,
};
export type { DialogButtonProps, ShowModalResult, TextFieldProps } from 'millennium';

/** Wording that depends on where the host shows the plugin. */
export const HOST_TEXT = {
	/** Where the settings live, after "Turn on <setting>". */
	settingsPlace: 'under Family Library Tools in the Millennium plugin menu',
	/** The controller interface the page adapts to. */
	gamepadMode: 'Big Picture',
	/** Where the new games count shows. */
	countPlaces: 'on the Family Library button and the Big Picture tab',
};

export type Cookie = { name: string; value: string; domain?: string };

/**
 * The client's cookies for these hosts, read from its own cookie store through the Chrome
 * DevTools Protocol. Empty when they can't be read. Never throws.
 */
export async function readCookies(domains: string[]): Promise<Cookie[]> {
	const cdp = ChromeDevToolsProtocol as any;
	const attempts: Array<() => Promise<any>> = [
		() => cdp.send('Storage.getCookies', {}),
		() => cdp.send('Network.getCookies', { urls: domains.map((d) => `https://${d}/`) }),
	];
	for (const attempt of attempts) {
		try {
			const r = await attempt();
			if (Array.isArray(r?.cookies)) return r.cookies as Cookie[];
		} catch (_) {
			/* try the next method */
		}
	}
	return [];
}

/** A GET to a Steam host through the Lua backend (backend/steam_http.lua). */
export const steamGet = (url: string) => backend.steam_get(url);

export type SaveCsvResult = { ok?: boolean; path?: string; folder?: string; error?: string };

/** Save the CSV export to the Downloads folder through the Lua backend (backend/export.lua). */
export const saveCsv = async (csv: string): Promise<SaveCsvResult> => (await backend.save_csv(csv)) as SaveCsvResult;

// Millennium's plugin config: saved to disk right away, unlike the client's localStorage.
// Called as get(key) / set(key, value), which use this plugin's own config. Millennium reads
// set(plugin, key, value) as set(key, value), and its types only allow a string as the second
// argument, so this wrapper types the form that actually works.
export const config = {
	get: (key: string): Promise<unknown> => pluginConfig.get(key),
	set: (key: string, value: unknown): Promise<void> =>
		(pluginConfig.set as unknown as (key: string, value: unknown) => Promise<void>)(key, value),
};

/** Searches inside Steam's modules, not just their exports. Millennium has no such search. */
export const findVar: ((filter: (value: any) => boolean) => any) | undefined = undefined;

/** The Big Picture library tab starts on, and nothing rules it out. */
export const libraryTabHost = async (): Promise<SettingDefaults> => ({ libraryTab: true });
