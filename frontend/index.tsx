// Family Library Tools for Steam: Millennium plugin entry.
// Adds a Family Library page to the Steam window, a "Show in Family Library" item in the game
// right-click menu, and a panel in Millennium's plugin menu that opens the page and holds the
// optional background loading settings.
import { useEffect, useState } from 'react';
import { definePlugin, DialogButton, Field, Navigation, routerHook, Toggle } from 'millennium';
import { FamilyLibrary } from './FamilyLibrary';
import { LogoMark } from './logo';
import { PANEL_STYLES } from './styles';
import { patchGameContextMenu } from './context-menu';
import { currentRequest, onRequest, openFamilyLibrary, PAGE_ROUTE } from './navigation';
import { background, init } from './shared';
import { getStoredSettings, setSetting, type SettingName } from './settings';

const FamilyLibraryPage = () => {
	const [req, setReq] = useState(currentRequest);
	useEffect(() => onRequest(setReq), []);
	return (
		<div className="flt-page">
			<FamilyLibrary key={req.seq} initialQuery={req.query} onBack={() => Navigation.NavigateBack()} />
		</div>
	);
};

// A setting with its switch beside the name and the description across the full width below.
// The switch sits in the label row, so the Field has no side column to squeeze the description.
const SettingToggle = ({
	label,
	description,
	value,
	disabled,
	onChange,
}: {
	label: string;
	description: string;
	value: boolean;
	disabled?: boolean;
	onChange: (on: boolean) => void;
}) => (
	<Field
		disabled={disabled}
		description={description}
		label={
			<span className="flt-setting-row">
				<span>{label}</span>
				<Toggle value={value} disabled={disabled} onChange={onChange} />
			</span>
		}
	/>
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
			<style>{PANEL_STYLES}</style>
			<Field
				label="Family Library"
				childrenLayout="below"
				description="Copy counts, owner filters, a random picker, install sizes and CSV export for your Steam Family. Unofficial, not affiliated with Valve."
			>
				<DialogButton className="flt-open-btn" onClick={() => openFamilyLibrary()}>Open Family Library</DialogButton>
			</Field>
			<SettingToggle
				label="Load my family library when Steam starts"
				description="The Family Library page opens instantly instead of loading first. The library is kept in memory only and cleared when Steam closes. Use Refresh on the page to reload it. This doesn't look up install sizes."
				value={settings.backgroundLibrary}
				onChange={toggle('backgroundLibrary')}
			/>
			<SettingToggle
				label="Look up install sizes in the background"
				description="Needs the option above. About a minute after Steam starts, sizes for the games in your library are looked up slowly, most copies first, and saved for 30 days. It pauses while the Family Library page is loading sizes and stops once every game is done."
				value={settings.backgroundLibrary && settings.backgroundSizes}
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
		icon: <LogoMark />,
		content: <Panel />,
		onDismount() {
			background.dispose();
			unpatchMenu();
			routerHook.removeRoute(PAGE_ROUTE);
		},
	};
});
