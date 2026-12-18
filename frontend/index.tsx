// Family Library Tools for Steam: Millennium plugin entry.
// Adds a Family Library page to the Steam window, a "Show in Family Library" item in the game
// menu, a Family Library button under the library's search box, a Family Library tab in Big
// Picture's library (a setting, on unless turned off), and a panel in Millennium's plugin menu that opens the page and holds the
// optional background loading and new games count settings.
import { useEffect, useState } from 'react';
import { definePlugin, DialogButton, Field, routerHook } from 'millennium';
import { FamilyLibrary } from './steam-ui/FamilyLibrary';
import { LogoMark } from './steam-ui/logo';
import { patchGameContextMenu } from './steam-ui/game-menu';
import { patchLibrarySidebar } from './sidebar-entry';
import { startLibraryTab } from './steam-ui/library-tab';
import { currentRequest, onRequest, openFamilyLibrary, PAGE_ROUTE } from './steam-ui/navigation';
import { background, family, init, newCount } from './steam-ui/shared';
import { clientSteamId, findClientSession } from './steam-ui/session';
import { PluginSettings } from './steam-ui/plugin-settings';
import { createStoreStatus } from './steam-ui/store-status';

// Copy counts on store pages, for the store page script. They share the background's library.
const storeStatus = createStoreStatus({
	steamId: clientSteamId,
	findSession: async () => (await findClientSession()).session,
	loadLibrary: (session) => family.loadLibrary(session) as Promise<any>,
	recent: (steamid, maxAgeMs) => background.recent(steamid, maxAgeMs) as any,
	remember: (steamid, lib) => background.remember(steamid, lib as any),
});

// Called by the store page script (frontend/steam-ui/store-page.ts, loaded by webkit/index.ts) to fill in Steam's family markers. Millennium
// passes only plain values between them and garbles non-ASCII text, so the answers are
// URL-encoded JSON strings.
/** @ffi */
export async function familyStatus(appid: string): Promise<string> {
	return storeStatus.familyStatusJson(appid);
}

/** @ffi */
export async function bundleStatus(encodedItems: string): Promise<string> {
	return storeStatus.bundleStatusJson(encodedItems);
}

/** @ffi */
export async function optionsStatus(encodedOptions: string): Promise<string> {
	return storeStatus.optionsStatusJson(encodedOptions);
}

const FamilyLibraryPage = () => {
	const [req, setReq] = useState(currentRequest);
	useEffect(() => onRequest(setReq), []);
	return (
		<div className="flt-page">
			<FamilyLibrary key={req.seq} initialQuery={req.query} />
		</div>
	);
};

const Panel = () => (
	<>
		<Field
			label="Family Library"
			childrenLayout="below"
			description="Copy counts, owner filters, a random picker, install sizes and CSV export for your Steam Family. Unofficial, not affiliated with Valve."
		>
			<DialogButton className="flt-open-btn" onClick={() => openFamilyLibrary()}>Open Family Library</DialogButton>
		</Field>
		<PluginSettings />
	</>
);

export default definePlugin(() => {
	routerHook.addRoute(PAGE_ROUTE, FamilyLibraryPage, { exact: true });
	const unpatchMenu = patchGameContextMenu();
	const unpatchSidebar = patchLibrarySidebar();
	// The tab follows its setting, so it starts once settings are loaded.
	let dismounted = false;
	let stopTab: (() => void) | null = null;
	init().then(() => {
		background.startup();
		newCount.startup();
		if (!dismounted) stopTab = startLibraryTab();
	});

	return {
		title: 'Family Library Tools',
		icon: <LogoMark />,
		content: <Panel />,
		onDismount() {
			background.dispose();
			newCount.dispose();
			unpatchMenu();
			unpatchSidebar();
			dismounted = true;
			stopTab?.();
			routerHook.removeRoute(PAGE_ROUTE);
		},
	};
});
