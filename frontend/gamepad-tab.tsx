// Adds a "Family Library" tab to the library in Big Picture mode, after Steam's own tabs, with
// the new games count beside its title when that setting is on.
//
// Big Picture's library tabs come from a memoized component that isn't exported, so it is found
// at runtime in the React tree while Big Picture is open. Its memo is patched so every later
// library view lists our tab; the view already on screen gets its type swapped for the same
// wrapper. If Steam's internals change, the library is left alone.
import { ErrorBoundary, findInReactTree, getReactRoot } from 'millennium';
import { FamilyLibrary } from './FamilyLibrary';
import { tabActions } from './navigation';
import { NewCountBadge } from './count-badge';
import { addLibraryTab, findFiber, isLibraryTabsComponent, TAB_ID } from './library-tree';

const LOG = '[Family Library Tools]';
const POLL_MS = 300;
const GAMEPAD_UI = 4; // Steam's EUIMode.GamePad

// The same buttons as Steam's library tabs: X filters, Y sorts, the menu button shows options.
// These cover the tab's header; the page sets its own for its contents.
const HEADER_BUTTONS = {
	onSecondaryButton: (e: Event) => tabActions.filter?.(e),
	onSecondaryActionDescription: 'Filter',
	onOptionsButton: (e: Event) => tabActions.sort?.(e),
	onOptionsActionDescription: 'Sort by',
	onMenuButton: (e: Event) => tabActions.menu?.(e),
	onMenuActionDescription: 'Options',
};

const TabContent = () => (
	<ErrorBoundary>
		<FamilyLibrary embedded />
	</ErrorBoundary>
);

// Steam draws a tab's addon beside its title. It renders inside Steam's tab bar, so it is its own
// component with its own state, not part of the patched library tabs.
const renderTabAddon = () => (
	<ErrorBoundary>
		<span className="flt-tab-count">
			<NewCountBadge />
		</span>
	</ErrorBoundary>
);

const isTabBar = (n: any) => Array.isArray(n?.props?.tabs) && 'activeTab' in n.props;

export function patchGamepadLibraryTab(): () => void {
	let active = true;
	let stopped = false;
	let gamepad = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let memo: any = null;
	let original: ((props: any) => any) | null = null;
	let Wrapped: ((props: any) => any) | null = null;
	let warned = false;
	const warnOnce = (...args: unknown[]) => {
		if (!warned) console.warn(...args);
		warned = true;
	};

	const ui = (globalThis as any).SteamClient?.UI;
	const setMode = (mode: number) => {
		gamepad = mode === GAMEPAD_UI;
	};
	Promise.resolve(ui?.GetUIMode?.()).then(setMode, () => {});
	const reg = ui?.RegisterForUIModeChanged?.(setMode);

	const wrap = (tabs: (props: any) => any) =>
		function FamilyLibraryTabs(props: any) {
			// Steam's library tabs render here, so their hooks belong to this component.
			const ret = tabs(props);
			if (!active || !ret) return ret;
			try {
				const bar = findInReactTree(ret, isTabBar);
				const tab = { id: TAB_ID, title: 'Family Library', bTitleAlreadyLocalized: true, content: <TabContent />, footer: HEADER_BUTTONS, renderTabAddon };
				if (!bar || !addLibraryTab(bar.props, tab, props?.tab)) {
					warnOnce(LOG, 'Big Picture library tabs not found; skipping the Family Library tab');
				}
			} catch (e) {
				warnOnce(LOG, 'Big Picture library tab patch failed', e);
			}
			return ret;
		};

	// Looks for the library tabs on screen. Returns true once they are patched.
	const scan = (): boolean => {
		const container = document.getElementById('root');
		const host = container && getReactRoot(container);
		const root = host?.stateNode?.current ?? host;
		if (!root) return false;
		const fiber = findFiber(
			root,
			(f) => typeof f.elementType === 'object' && f.elementType?.type === f.type && isLibraryTabsComponent(f.type),
		);
		if (!fiber) return false;

		memo = fiber.elementType;
		original = fiber.type;
		Wrapped = wrap(original!);
		// Every later library view.
		memo.type = Wrapped;
		// The view on screen: React keeps reusing this fiber, now with our wrapper as its type.
		fiber.type = Wrapped;
		if (fiber.alternate) fiber.alternate.type = Wrapped;
		// Redraw it. The view shares a state setter for its filter dialog through a context; setting
		// it to null redraws the view and leaves the dialog closed.
		const setFilterDialog = fiber.child?.memoizedProps?.value;
		if (typeof setFilterDialog === 'function') setFilterDialog(null);
		return true;
	};

	const tick = () => {
		if (stopped) return;
		try {
			if (gamepad && scan()) return;
		} catch (e) {
			console.warn(LOG, 'Big Picture library tab patch failed; skipping the Family Library tab', e);
			return;
		}
		timer = setTimeout(tick, POLL_MS);
	};

	tick();
	return () => {
		active = false;
		stopped = true;
		clearTimeout(timer);
		reg?.unregister?.();
		if (memo && memo.type === Wrapped) memo.type = original;
	};
}
