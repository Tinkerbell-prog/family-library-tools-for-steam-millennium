// Family Library Tools for Steam: Millennium plugin entry.
// Adds a Family Library page to the Steam window, a "Show in Family Library" item in the game
// right-click menu, and a button in Millennium's plugin menu that opens the page.
import { useEffect, useState } from 'react';
import { definePlugin, DialogButton, Field, Navigation, routerHook } from 'millennium';
import { FamilyLibrary } from './FamilyLibrary';
import { patchGameContextMenu } from './context-menu';
import { currentRequest, onRequest, openFamilyLibrary, PAGE_ROUTE } from './navigation';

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

const Panel = () => (
	<>
		<Field
			label="Family Library"
			description="Copy counts, owner filters, a random picker, install sizes and CSV export for your Steam Family. Unofficial, not affiliated with Valve."
		>
			<DialogButton onClick={() => openFamilyLibrary()}>Open Family Library</DialogButton>
		</Field>
	</>
);

export default definePlugin(() => {
	routerHook.addRoute(PAGE_ROUTE, FamilyLibraryPage, { exact: true });
	const unpatchMenu = patchGameContextMenu();

	return {
		title: 'Family Library Tools',
		icon: <Icon />,
		content: <Panel />,
		onDismount() {
			unpatchMenu();
			routerHook.removeRoute(PAGE_ROUTE);
		},
	};
});
