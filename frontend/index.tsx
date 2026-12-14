// Family Library Tools for Steam: Millennium plugin entry.
// Adds a Family Library page to the Steam window, a "Show in Family Library" item in the game
// right-click menu, and a panel in Millennium's plugin menu that opens the page and holds the
// optional background loading settings.
import { useEffect, useState } from 'react';
import { definePlugin, DialogButton, Field, Navigation, routerHook, ToggleField } from 'millennium';
import { FamilyLibrary } from './FamilyLibrary';
import { patchGameContextMenu } from './context-menu';
import { currentRequest, onRequest, openFamilyLibrary, PAGE_ROUTE } from './navigation';
import { background, init } from './shared';
import { getStoredSettings, setSetting, type SettingName } from './settings';

const FamilyLibraryPage = () => {
	const [req, setReq] = useState(currentRequest);
	useEffect(() => onRequest(setReq), []);
	return (
		<div style={{ height: '100%', minHeight: 0, display: 'flex', flexDirection: 'column' }}>
			<FamilyLibrary key={req.seq} initialQuery={req.query} onBack={() => Navigation.NavigateBack()} />
		</div>
	);
};

const Icon = () => (
	<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
		<rect x="1" y="2" width="3" height="12" rx="1" />
		<rect x="5.5" y="2" width="3" height="12" rx="1" />
		<rect x="10" y="3" width="3" height="11" rx="1" transform="rotate(-12 11.5 8.5)" />
	</svg>
);

const Panel = () => {
	const [settings, setSettings] = useState(getStoredSettings);
	const toggle = (name: SettingName) => (on: boolean) => {
		setSetting(name, on);
		setSettings(getStoredSettings());
		background.apply();
	};
	return (
		<>
			<Field
				label="Family Library"
				description="Copy counts, owner filters, a random picker, install sizes and CSV export for your Steam Family. Unofficial, not affiliated with Valve."
			>
				<DialogButton onClick={() => openFamilyLibrary()}>Open Family Library</DialogButton>
			</Field>
			<ToggleField
				label="Load my family library when Steam starts"
				description="The Family Library page opens instantly instead of loading first. The library is kept in memory only and cleared when Steam closes. Use Refresh on the page to reload it. This doesn't look up install sizes."
				checked={settings.backgroundLibrary}
				onChange={toggle('backgroundLibrary')}
			/>
			<ToggleField
				label="Look up install sizes in the background"
				description="Needs the option above. About a minute after Steam starts, sizes for the games in your library are looked up slowly, most copies first, and saved for 30 days. It pauses while the Family Library page is loading sizes and stops once every game is done."
				checked={settings.backgroundLibrary && settings.backgroundSizes}
				disabled={!settings.backgroundLibrary}
				onChange={toggle('backgroundSizes')}
			/>
		</>
	);
};

export default definePlugin(() => {
	routerHook.addRoute(PAGE_ROUTE, FamilyLibraryPage, { exact: true });
	const unpatchMenu = patchGameContextMenu();
	init().then(() => background.startup());

	return {
		title: 'Family Library Tools',
		icon: <Icon />,
		content: <Panel />,
		onDismount() {
			background.dispose();
			unpatchMenu();
			routerHook.removeRoute(PAGE_ROUTE);
		},
	};
});
