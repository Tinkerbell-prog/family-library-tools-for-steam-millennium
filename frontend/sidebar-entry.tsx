// Adds a "Family Library" button below the search box in the library's left pane, with the
// new games count when that setting is on.
//
// Steam's sidebar is a function component that isn't exported, so it is found at runtime in the
// React tree. The sidebar already on screen gets its type swapped for a wrapper that adds the
// button; the library container class that renders it (a MobX observer) is patched so every later
// sidebar uses the wrapper from the start. If Steam's internals change, the sidebar is left alone.
import { ErrorBoundary, DialogButton, findInReactTree, getReactRoot } from 'millennium';
import { LogoMark } from './logo';
import { NewCountBadge } from './count-badge';
import { openFamilyLibrary } from './navigation';
import { patchObserverRender } from './observer-render';
import { ENTRY_KEY, findAncestorInstance, findFiber, insertAfterSearch, isSidebarComponent } from './library-tree';
import { SIDEBAR_STYLES } from './styles';

const LOG = '[Family Library Tools]';
const POLL_MS = 2000;

const SidebarEntry = () => (
	<ErrorBoundary>
		<div className="flt-sidebar-entry">
			<style>{SIDEBAR_STYLES}</style>
			<DialogButton className="flt-sidebar-btn" onClick={() => openFamilyLibrary()}>
				<LogoMark size={16} />
				<span>Family Library</span>
				<NewCountBadge />
			</DialogButton>
		</div>
	</ErrorBoundary>
);

// The library container class keeps a ref to the game list's container element.
const isLibraryContainer = (instance: any) =>
	instance && 'm_elGamesListContainerRef' in instance && typeof instance.forceUpdate === 'function';

export function patchLibrarySidebar(): () => void {
	let active = true;
	let stopped = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let unpatchContainer: (() => void) | null = null;
	let Sidebar: ((props: any) => any) | null = null;
	let Wrapped: ((props: any) => any) | null = null;
	let warned = false;
	const warnOnce = (...args: unknown[]) => {
		if (!warned) console.warn(...args);
		warned = true;
	};

	const wrap = (original: (props: any) => any) =>
		function FamilyLibrarySidebar(props: any) {
			// Steam's sidebar renders here, so its hooks belong to this component.
			const ret = original(props);
			if (!active || props?.bSmallMode) return ret;
			try {
				if (!insertAfterSearch(ret?.props?.children, <SidebarEntry key={ENTRY_KEY} />)) {
					warnOnce(LOG, 'Library search box not found; skipping the sidebar button');
				}
			} catch (e) {
				warnOnce(LOG, 'Library sidebar patch failed', e);
			}
			return ret;
		};

	// Later library views: render our wrapper in place of Steam's sidebar.
	const decorate = (_instance: any, ret: any) => {
		try {
			const el = findInReactTree(ret, (n: any) => n?.type === Sidebar && n?.props?.bSmallMode === false);
			if (el && Wrapped) el.type = Wrapped;
		} catch (e) {
			warnOnce(LOG, 'Library sidebar patch failed', e);
		}
		return ret;
	};

	// Looks for the sidebar on screen. Returns true once it is patched for good.
	const scan = (): boolean => {
		const container = document.getElementById('root');
		const host = container && getReactRoot(container);
		const root = host?.stateNode?.current ?? host;
		if (!root) return false;
		const fiber = findFiber(
			root,
			(f) => isSidebarComponent(f.elementType) && f.type !== Wrapped && f.memoizedProps?.bSmallMode === false,
		);
		if (!fiber) return false;

		if (!Sidebar) {
			Sidebar = fiber.elementType;
			Wrapped = wrap(Sidebar!);
		}
		// The sidebar on screen: React keeps reusing this fiber, now with our wrapper as its type.
		fiber.type = Wrapped;
		if (fiber.alternate) fiber.alternate.type = Wrapped;

		const libraryView = findAncestorInstance(fiber, isLibraryContainer);
		libraryView?.forceUpdate();
		if (!libraryView) return false; // Keep watching, so each new sidebar is swapped instead.
		unpatchContainer = patchObserverRender(libraryView.constructor, decorate);
		return true;
	};

	const tick = () => {
		if (stopped) return;
		try {
			if (scan()) return;
		} catch (e) {
			console.warn(LOG, 'Library sidebar patch failed; skipping the sidebar button', e);
			return;
		}
		timer = setTimeout(tick, POLL_MS);
	};

	tick();
	return () => {
		active = false;
		stopped = true;
		clearTimeout(timer);
		unpatchContainer?.();
	};
}
