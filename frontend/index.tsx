// Family Library Tools for Steam: Millennium plugin entry.
// Adds a Family Library page to the Steam window, a "Show in Family Library" item in the game
// right-click menu, a Family Library button under the library's search box, a Family Library tab
// in Big Picture's library, and a panel in Millennium's plugin menu that opens the page and holds the
// optional background loading and new games count settings.
import { useEffect, useState } from 'react';
import { definePlugin, DialogButton, Field, routerHook } from 'millennium';
import { FamilyLibrary } from './FamilyLibrary';
import { LogoMark } from './logo';
import { patchGameContextMenu } from './context-menu';
import { patchLibrarySidebar } from './sidebar-entry';
import { patchGamepadLibraryTab } from './gamepad-tab';
import { currentRequest, onRequest, openFamilyLibrary, PAGE_ROUTE } from './navigation';
import { background, init, newCount } from './shared';
import { PluginSettings } from './plugin-settings';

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
	const unpatchTab = patchGamepadLibraryTab();
	init().then(() => {
		background.startup();
		newCount.startup();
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
			unpatchTab();
			routerHook.removeRoute(PAGE_ROUTE);
		},
	};
});
