// Adds a "Family Library" button below the search box in the library's left pane, with the
// new games count when that setting is on.
//
// Steam's sidebar is a function component that isn't exported, so it is found at runtime in the
// React tree. The sidebar already on screen gets its type swapped for a wrapper that adds the
// button; the library container class that renders it (a MobX observer) is patched so every later
// sidebar uses the wrapper from the start. If Steam's internals change, the sidebar is left alone.
import { ErrorBoundary, DialogButton, findInReactTree, getReactRoot } from 'millennium';
import { LogoMark } from './steam-ui/logo';
import { NewCountBadge } from './steam-ui/count-badge';
import { openFamilyLibrary } from './steam-ui/navigation';
import { patchObserverRender } from './steam-ui/observer-render';
import {
	ENTRY_KEY,
	findAncestorInstance,
	findFiber,
	insertAfterSearch,
	isSidebarComponent,
} from './steam-ui/library-tree';
import { isDesktopLibraryPath, startLookup, steamWindowPath, type RetryPlan } from './steam-ui/ui-lookup';
import { SIDEBAR_STYLES } from './steam-ui/styles';

const LOG = '[Family Library Tools]';
// The desktop window's page address is checked every 300 ms, which is cheap. Each time a library
// page opens, the React tree is walked to find the sidebar: every 300 ms for 3 s, then slower up
// to every 2 s, for about a minute in all.
const POLL_MS = 300;
const VISIT_TRIES = 40;
const VISIT: RetryPlan = { fastMs: 300, fastTries: 10, maxMs: 2000, slowAfter: Infinity, slowMs: 0 };
// If the address can't be read: look every 2 s for about 30 s, then slower up to every 5 s, and
// after about 10 minutes every 30 s.
const FALLBACK: RetryPlan = { fastMs: 2000, fastTries: 15, maxMs: 5000, slowAfter: 130, slowMs: 30000 };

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

	const lookup = startLookup({
		where: () => steamWindowPath(false),
		wanted: isDesktopLibraryPath,
		scan,
		pollMs: POLL_MS,
		visitTries: VISIT_TRIES,
		visit: VISIT,
		fallback: FALLBACK,
		onMissing: () => console.warn(LOG, 'Library sidebar not found; the sidebar button may be missing'),
		onError: (e) => console.warn(LOG, 'Library sidebar patch failed; skipping the sidebar button', e),
	});
	return () => {
		active = false;
		lookup.stop();
		unpatchContainer?.();
	};
}
