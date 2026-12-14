// The Family Library window: copy counts, filters, owner checklist, random picker, sizes and CSV.
// UI and Steam-client glue only. All Steam logic lives in ./core, shared with the browser extension.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
	DialogButton,
	DialogButtonPrimary,
	type DialogButtonProps,
	DialogCheckbox,
	Dropdown,
	Focusable,
	Menu,
	MenuItem,
	showContextMenu,
	Spinner,
	TextField,
	type TextFieldProps,
} from 'millennium';
import {
	parseLoginValue,
	ApiError, RateLimitedError, NotInFamilyError,
	filterApps, sortApps, copySummary, ownerCounts, pickRandomApp, toCsv, formatSize, sizePrefetchOrder,
} from './core/index.js';
import { findClientSession, type Session } from './session';
import { background, clearSavedSizes, family, sizes } from './shared';
import { getSettings } from './settings';
import { openExternal, openFolder, openStorePage, runGame } from './steam-links';
import { PLUGIN_VERSION, SUPPORT_TEXT, SUPPORT_URL } from './config';
import { MENU_STYLES, STYLES } from './styles';
import { LogoTile } from './logo';
import { CheckRow, FilterBlock, RadioRow, SteamDialog, Tile, useSteamModal } from './gamepad-view';
import { tabActions } from './navigation';
import { showSettingsDialog } from './plugin-settings';

type FamilyApp = { appid: number; name: string; copies: number; ownerIds: string[]; owners: string[] };
type FamilyLibraryData = {
	groupName: string;
	groupId: string;
	memberIds: string[];
	members: Record<string, string>;
	apps: FamilyApp[];
};
type Mode = 'gte' | 'eq' | 'lte';
type SortKey = 'copies' | 'name' | 'size';
type Action = { label: string; primary?: boolean; onClick: () => void };
type View =
	| { kind: 'status'; message: string; error?: boolean; actions?: Action[]; tip?: boolean }
	| { kind: 'paste'; error?: string }
	| { kind: 'library' };
type PickState = { kind: 'msg'; text: string } | { kind: 'app'; app: FamilyApp } | null;

const PROGRESS: Record<string, string> = {
	family: 'Finding your Steam Family...',
	library: 'Loading the shared library...',
	names: 'Looking up member names...',
};

// Big Picture mode (Steam's EUIMode.GamePad) draws its own header over the page and its own
// controller menus, so the page adjusts to it.
const GAMEPAD_UI = 4;
let gamepadUI = false;
function useGamepadUI() {
	const [on, setOn] = useState(gamepadUI);
	useEffect(() => {
		const ui = (globalThis as any).SteamClient?.UI;
		if (!ui) return undefined;
		let live = true;
		const set = (mode: number) => {
			gamepadUI = mode === GAMEPAD_UI;
			if (live) setOn(gamepadUI);
		};
		Promise.resolve(ui.GetUIMode?.()).then(set, () => {});
		const reg = ui.RegisterForUIModeChanged?.(set);
		return () => {
			live = false;
			reg?.unregister?.();
		};
	}, []);
	return on;
}

// Steam draws a Dropdown's options in its own menu, outside this page and often in a separate
// popup window, so the page's styles cannot reach it. Each option label marks its menu when it
// appears and adds a small stylesheet to that menu's document. The rules only match menus marked
// this way, so Steam's other menus keep their look. Marks are data attributes rather than
// classes because Steam re-renders an option's classes when the controller moves over it.
function markMenu(el: HTMLElement | null) {
	if (!el || el.closest('.flt')) return; // skip the label shown on the dropdown button itself
	const doc = el.ownerDocument;
	if (!doc.getElementById('flt-menu-style')) {
		const style = doc.createElement('style');
		style.id = 'flt-menu-style';
		style.textContent = MENU_STYLES;
		doc.head.appendChild(style);
	}
	// The option's row is the ancestor that sits in a list holding all the options.
	let item: HTMLElement | null = el;
	while (item?.parentElement && item.parentElement.querySelectorAll('.flt-opt').length < 2) item = item.parentElement;
	const list = item?.parentElement;
	if (!item || !list || list === doc.body) return;
	item.setAttribute('data-flt-mi', '');
	// Big Picture keeps Steam's own menu look. Only the rows that are not options (the Cancel row
	// and spacer bars) are hidden; the controller's B button still closes the menu.
	if (gamepadUI) {
		for (const row of Array.from(list.children)) {
			if (!row.querySelector('.flt-opt')) row.setAttribute('data-flt-hide', '');
		}
		return;
	}
	// Of the menu's own wrappers, find the ones Steam paints. The outermost takes the store's look
	// and the rest go clear. Stop before anything that holds more than the menu, or that is much
	// bigger than it.
	const painted: HTMLElement[] = [list];
	const view = doc.defaultView;
	const box = list.getBoundingClientRect();
	for (let up = list.parentElement; up && up !== doc.body && (up.textContent || '').length - (list.textContent || '').length < 40; up = up.parentElement) {
		const r = up.getBoundingClientRect();
		if (r.width > box.width + 120 || r.height > box.height * 1.5 + 160) break;
		const cs = view?.getComputedStyle(up);
		if (cs && (!/^(transparent|rgba\(0, 0, 0, 0\))$/.test(cs.backgroundColor) || cs.backgroundImage !== 'none' || cs.boxShadow !== 'none')) {
			painted.push(up);
		}
	}
	for (const node of painted) node.setAttribute('data-flt-menu', '');
	painted[painted.length - 1].setAttribute('data-flt-root', 'desktop');
}

const options = <T,>(list: [T, string][]) =>
	list.map(([data, text]) => ({
		data,
		text,
		label: (
			<span className="flt-opt" ref={markMenu}>
				{text}
			</span>
		),
	}));
const SORT_OPTIONS = options<string>([
	['copies:-1', 'Most copies'],
	['copies:1', 'Fewest copies'],
	['name:1', 'Name'],
	['size:1', 'Smallest install'],
	['size:-1', 'Largest install'],
]);
const MODE_OPTIONS = options<Mode>([
	['gte', 'at least'],
	['eq', 'exactly'],
	['lte', 'at most'],
]);
const supportReady = /^https:\/\//.test(SUPPORT_URL) && !SUPPORT_URL.includes('YOUR_');

function Capsule({ appid, kind = 'capsule_184x69' }: { appid: number; kind?: string }) {
	const [hidden, setHidden] = useState(false);
	return (
		<img
			loading="lazy"
			alt=""
			className={hidden ? 'img-missing' : undefined}
			src={`https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${appid}/${kind}.jpg`}
			onError={() => setHidden(true)}
		/>
	);
}

// Steam's TextField passes placeholder through to its input (the Millennium docs use it),
// but the generated types leave it out.
const placeholder = (text: string) => ({ placeholder: text }) as Partial<TextFieldProps>;

// Steam's dialog button, styled like the store's buttons; primary gets the highlighted style.
function Button({ primary, className = '', ...props }: { primary?: boolean } & DialogButtonProps) {
	return primary ? (
		<DialogButtonPrimary className={`btn primary ${className}`} {...props} />
	) : (
		<DialogButton className={`btn ${className}`} {...props} />
	);
}

// Steam's checkbox in a row that lights up when checked, like the store's filter lists.
function Check({ checked, disabled, onChange, children }: { checked: boolean; disabled?: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
	return (
		<div className={`cb${checked ? ' on' : ''}${disabled ? ' off' : ''}`}>
			<DialogCheckbox controlled checked={checked} disabled={disabled} onChange={onChange} label={children} bottomSeparator="none" />
		</div>
	);
}

// A filter name with its game count after it, like the store's tag list.
function Counted({ count, children }: { count: number; children: ReactNode }) {
	return (
		<span className="cb-label">
			<span>{children}</span>
			<i className="count">{count.toLocaleString()}</i>
		</span>
	);
}

// A titled block in the sidebar, like the store's "Narrow by" sections. Clicking the title folds it.
function Section({ title, startClosed, children }: { title: string; startClosed?: boolean; children: ReactNode }) {
	const [open, setOpen] = useState(!startClosed);
	return (
		<Focusable className={`side-block${open ? '' : ' closed'}`} flow-children="column">
			<Focusable className="side-head" onActivate={() => setOpen((o) => !o)}>
				{title}
			</Focusable>
			{open && <div className="side-body">{children}</div>}
		</Focusable>
	);
}

// Text that acts like a link. Steam's onActivate fires for both mouse clicks and the
// controller's A button, so one handler covers both.
function TextLink({ onActivate, className, children }: { onActivate: () => void; className?: string; children: ReactNode }) {
	return (
		<Focusable className={`text-link${className ? ` ${className}` : ''}`} onActivate={onActivate}>
			{children}
		</Focusable>
	);
}

// initialQuery pre-fills the search (from the game right-click menu) and shows every copy count.
// embedded: shown as a tab in Big Picture's library. It then looks like Steam's own library tabs: a
// grid of game tiles, with filters on X, sorting on Y and everything else on the menu button.
export function FamilyLibrary({ initialQuery = '', embedded = false }: { initialQuery?: string; embedded?: boolean } = {}) {
	const [view, setView] = useState<View>({ kind: 'status', message: 'Loading...' });
	const [lib, setLib] = useState<FamilyLibraryData | null>(null);
	const [pasted, setPasted] = useState<Session | null>(null); // manual fallback, memory only
	const [mode, setMode] = useState<Mode>('gte');
	const [n, setN] = useState(initialQuery ? 0 : 2);
	const [query, setQuery] = useState(initialQuery);
	const [ownerSel, setOwnerSel] = useState<Set<string> | null>(null);
	const [sortKey, setSortKey] = useState<SortKey>('copies');
	const [sortDir, setSortDir] = useState<1 | -1>(-1);
	const [sizeOn, setSizeOn] = useState(false);
	const [sizeMax, setSizeMax] = useState('5');
	const [allowUnknown, setAllowUnknown] = useState(false);
	const [sizeProgress, setSizeProgress] = useState('');
	const [sizeJob, setSizeJob] = useState<{ cancel: boolean } | null>(null);
	const [picking, setPicking] = useState(false);
	const [pick, setPick] = useState<PickState>(null);
	const [exportMsg, setExportMsg] = useState('');
	const [pasteValue, setPasteValue] = useState('');
	const [, setSizeVersion] = useState(0); // bump to re-render after size lookups
	const [supportNote, setSupportNote] = useState<'header' | 'footer' | null>(null);
	const [filterOpen, setFilterOpen] = useState(false);
	const [pickOpen, setPickOpen] = useState(false);
	// Steam's dialogs and menus need an element in the window they open in (Big Picture's, not the
	// desktop's): the one the controller button was pressed on, or else this anchor in the page.
	const anchor = useRef<HTMLSpanElement>(null);
	const pressedOn = useRef<EventTarget | undefined>(undefined);
	const dialogParent = () => pressedOn.current ?? anchor.current ?? undefined;
	const supportTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	const unmounted = useRef(false);
	const gamepad = useGamepadUI();

	const refreshSizes = () => setSizeVersion((v) => v + 1);

	// Show sizes the background finds while this page is open, a couple of seconds at a time.
	useEffect(() => {
		let timer: ReturnType<typeof setTimeout> | undefined;
		const off = background.onSize(() => {
			if (timer !== undefined) return;
			timer = setTimeout(() => {
				timer = undefined;
				refreshSizes();
			}, 2000);
		});
		return () => {
			off();
			clearTimeout(timer);
		};
	}, []);

	// Some desktops (KDE and other Wayland desktops) open the page in a background tab without
	// raising the browser, so confirm the click next to the link that was used.
	const openSupport = (where: 'header' | 'footer') => {
		setSupportNote(where);
		clearTimeout(supportTimer.current);
		supportTimer.current = setTimeout(() => setSupportNote(null), 4000);
		try {
			openExternal(SUPPORT_URL);
		} catch (e) {
			console.warn('[Family Library Tools] Could not open the support page', e);
		}
	};
	useEffect(() => () => clearTimeout(supportTimer.current), []);
	const clearedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	useEffect(() => () => clearTimeout(clearedTimer.current), []);
	const supportNoteEl = (where: 'header' | 'footer') =>
		supportNote === where && (
			<span className="note" role="status">
				Opened in your browser
			</span>
		);

	// ------------------------------------------------------------------ loading
	// fresh: skip the library loaded in the background (the Refresh button)
	const start = useCallback(async (session?: Session | null, { fresh = false } = {}) => {
		let s = session ?? pasted;
		const fromClient = !s;
		if (!s) {
			setView({ kind: 'status', message: 'Reading your Steam session...' });
			const found = await findClientSession();
			if (found.session) s = found.session;
			else {
				const message =
					found.reason === 'no-user'
						? 'Steam does not seem to be signed in yet. Sign in, then try again.'
						: found.reason === 'other-account'
							? "The Steam Store is signed in to a different account than the client. Open the Store tab once so Steam refreshes it, then try again."
							: 'Could not read your Steam session automatically. Open the Store tab once so Steam refreshes it, then try again.';
				setView({
					kind: 'status',
					message,
					actions: [
						{ label: 'Try again', primary: true, onClick: () => start() },
						{ label: 'Paste session instead', onClick: () => setView({ kind: 'paste' }) },
					],
				});
				return;
			}
		}

		try {
			// A pasted session may be another account, so only the client's own login uses the
			// library loaded in the background, and only that one is kept for it.
			const { backgroundLibrary } = getSettings();
			const keep = fromClient && backgroundLibrary;
			const cached = keep && !fresh ? (background.library(s.steamid) as FamilyLibraryData | null) : null;
			const tip = fromClient && !backgroundLibrary;
			const data =
				cached ??
				((await family.loadLibrary(s, {
					onProgress: (step: string) => setView({ kind: 'status', message: PROGRESS[step] || 'Loading...', tip }),
				})) as FamilyLibraryData);
			if (keep && !cached) background.remember(s.steamid, data);
			if (unmounted.current) return;
			setLib(data);
			setOwnerSel(null);
			setPick(null);
			setView({ kind: 'library' });
		} catch (e: any) {
			if (e instanceof NotInFamilyError) {
				setView({ kind: 'status', message: e.message, actions: [
					{ label: 'About Steam Families', onClick: () => openExternal('https://store.steampowered.com/account/familymanagement') },
				] });
			} else if (e instanceof ApiError && (e as any).isAuthError) {
				setPasted(null);
				setView({
					kind: 'status',
					error: true,
					message: 'Your Steam login has expired. Open the Store tab in Steam once so it refreshes, then try again.',
					actions: [{ label: 'Try again', primary: true, onClick: () => start(null) }],
				});
			} else {
				setView({
					kind: 'status',
					error: true,
					message: `Something went wrong: ${e?.message || e}`,
					actions: [{ label: 'Try again', primary: true, onClick: () => start() }],
				});
			}
		}
	}, [pasted]);

	useEffect(() => {
		start();
		return () => {
			unmounted.current = true;
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	// ------------------------------------------------------------------ derived
	const filters = { mode, n, query, ownerIds: ownerSel };
	const shown: FamilyApp[] = lib ? filterApps(lib.apps, filters) : [];
	const rows: FamilyApp[] = sortApps(shown, { key: sortKey, dir: sortDir, sizeOf: sizes().known });
	const summary = useMemo(() => (lib ? copySummary(lib.apps) : null), [lib]);
	const counts = useMemo<Record<string, number>>(() => (lib ? (ownerCounts(lib.apps) as Record<string, number>) : {}), [lib]);
	const memberOrder = useMemo(
		() => (lib ? lib.memberIds.slice().sort((a, b) => (lib.members[a] || a).localeCompare(lib.members[b] || b)) : []),
		[lib],
	);

	// ------------------------------------------------------------------ actions
	function setFilter(m: Mode, value: number) {
		setMode(m);
		setN(value);
	}

	function onSort(value: string) {
		const [key, dir] = value.split(':');
		setSortKey(key as SortKey);
		setSortDir(dir === '1' ? 1 : -1);
	}

	// Like the store's tag filters: nothing checked shows everyone's games, and each checked
	// member narrows to the games any of them own.
	function toggleOwner(id: string, on: boolean) {
		const next = new Set(ownerSel ?? []);
		if (on) next.add(id);
		else next.delete(id);
		setOwnerSel(next.size ? next : null);
	}

	async function loadSizesForShown() {
		if (sizeJob) {
			sizeJob.cancel = true;
			return;
		}
		// Most copies first, whatever the table's sort (same order as the browser extension).
		const todo: number[] = sizePrefetchOrder(shown, sizes().known);
		if (!todo.length) {
			setSizeProgress('All shown sizes are loaded.');
			return;
		}
		const job = { cancel: false };
		setSizeJob(job);
		const release = background.pageLookups();
		let done = 0;
		try {
			for (const appid of todo) {
				if (job.cancel || unmounted.current) break;
				const mins = Math.ceil(((todo.length - done) * sizes().gapMs) / 60000);
				setSizeProgress(`Loading sizes: ${done} of ${todo.length} (about ${mins} min left)`);
				await sizes().lookup(appid);
				done++;
				if (done % 5 === 0) refreshSizes();
			}
			setSizeProgress(job.cancel ? `Stopped after ${done} games.` : `Loaded ${done} sizes.`);
		} catch (e: any) {
			setSizeProgress(e?.message || String(e));
		} finally {
			release();
			setSizeJob(null);
			refreshSizes();
		}
	}

	function onClearSizes() {
		if (sizeJob || picking) return;
		const count = clearSavedSizes();
		const msg = count ? `Cleared ${count} saved ${count === 1 ? 'size' : 'sizes'}.` : 'No sizes were saved.';
		setSizeProgress(msg);
		refreshSizes();
		// Hide the message after a few seconds, like the support link's note, unless something replaced it.
		clearTimeout(clearedTimer.current);
		clearedTimer.current = setTimeout(() => setSizeProgress((p) => (p === msg ? '' : p)), 4000);
	}

	async function onPick() {
		if (picking) return;
		const maxGb = sizeOn ? parseFloat(sizeMax) : null;
		if (sizeOn && !(maxGb! > 0)) {
			setPick({ kind: 'msg', text: 'Enter a max install size above 0 GB.' });
			return;
		}
		setPicking(true);
		const release = background.pageLookups();
		try {
			const r = await pickRandomApp(shown, {
				maxGb,
				allowUnknown,
				sizes: sizes(),
				onProgress: (checked: number) => setPick({ kind: 'msg', text: `Checking install sizes... (${checked} checked)` }),
			});
			if (r.lookups) refreshSizes();
			if (r.app) setPick({ kind: 'app', app: r.app as FamilyApp });
			else if (r.reason === 'empty') setPick({ kind: 'msg', text: 'No games match the current filters.' });
			else if (r.reason === 'lookup-limit')
				setPick({ kind: 'msg', text: `No game under ${maxGb} GB found in the ${r.lookups} checked so far. Pick again to keep looking.` });
			else setPick({ kind: 'msg', text: `None of the shown games are listed at ${maxGb} GB or less.` });
		} catch (e: any) {
			setPick({ kind: 'msg', text: e instanceof RateLimitedError ? e.message : `Something went wrong: ${e?.message || e}` });
		} finally {
			release();
			setPicking(false);
		}
	}

	async function exportCsv() {
		if (!lib) return;
		setExportMsg('Saving...');
		try {
			const r = (await backend.save_csv(toCsv(lib.apps, sizes().known))) as { ok?: boolean; path?: string; folder?: string; error?: string };
			if (r?.ok && r.path) {
				setExportMsg(`Saved to ${r.path}`);
				if (r.folder) openFolder(r.folder);
			} else setExportMsg(r?.error || 'Could not save the CSV.');
		} catch (e: any) {
			setExportMsg(`Could not save the CSV: ${e?.message || e}`);
		}
	}

	function submitPaste() {
		const s = parseLoginValue(pasteValue) as Session | null;
		setPasteValue('');
		if (!s) {
			setView({ kind: 'paste', error: 'That does not look like a steamLoginSecure value.' });
			return;
		}
		setPasted(s);
		start(s);
	}

	// ------------------------------------------------------------------ render
	const chips = summary
		? [
			{ label: 'All games', value: summary.all, mode: 'gte' as Mode, n: 0 },
			{ label: '1 copy', value: summary.one, mode: 'eq' as Mode, n: 1 },
			{ label: '2 copies', value: summary.two, mode: 'eq' as Mode, n: 2 },
			{ label: '3+ copies', value: summary.threePlus, mode: 'gte' as Mode, n: 3 },
		]
		: [];

	const loading = view.kind === 'status' && !view.error && !view.actions?.length;

	// The filter and picker controls: in the sidebar on the page, and in dialogs in the Big Picture tab.
	const copiesFilters = (
		<>
			{chips.map((c) => (
				<Check
					key={c.label}
					checked={mode === c.mode && n === c.n}
					onChange={(on) => (on ? setFilter(c.mode, c.n) : setFilter('gte', 0))}
				>
					<Counted count={c.value}>{c.label}</Counted>
				</Check>
			))}
			<div className="custom">
				<span>Show games with</span>
				<div className="custom-row">
					<div className="field dd mode">
						<Dropdown
							rgOptions={MODE_OPTIONS}
							selectedOption={mode}
							menuLabel="Show games with"
							strDefaultLabel={MODE_OPTIONS.find((o) => o.data === mode)?.text}
							onChange={(o) => setMode(o.data as Mode)}
						/>
					</div>
					<div className="field num">
						<TextField
							mustBeNumeric
							rangeMin={0}
							aria-label="Number of copies"
							value={String(n)}
							onChange={(e) => setN(parseInt(e.target.value, 10) || 0)}
						/>
					</div>
					<span>copies</span>
				</div>
			</div>
		</>
	);
	const ownerFilters = lib && (
		<>
			{memberOrder.map((id) => (
				<Check key={id} checked={!!ownerSel?.has(id)} onChange={(on) => toggleOwner(id, on)}>
					<Counted count={counts[id] || 0}>{lib.members[id] || id}</Counted>
				</Check>
			))}
			{ownerSel && (
				<TextLink className="side-link" onActivate={() => setOwnerSel(null)}>
					Show every owner
				</TextLink>
			)}
		</>
	);
	const pickOptions = (
		<>
			<Check checked={sizeOn} onChange={setSizeOn}>
				Max install size
			</Check>
			<div className={`size-row${sizeOn ? '' : ' muted'}`}>
				<span>Up to</span>
				<div className="field num">
					<TextField
						mustBeNumeric
						rangeMin={0}
						disabled={!sizeOn}
						aria-label="Maximum install size in GB"
						value={sizeMax}
						onChange={(e) => setSizeMax(e.target.value)}
					/>
				</div>
				<span>GB</span>
			</div>
			<Check checked={allowUnknown} disabled={!sizeOn} onChange={setAllowUnknown}>
				Allow unknown sizes
			</Check>
			<p className="hint">Picks from the games currently shown, so search, copy count and owner filters all apply.</p>
		</>
	);
	const pickResult = (
		<>
			{pick?.kind === 'msg' && (
				<div className="pick-result msg">
					{picking && <Spinner className="spinner" />}
					{pick.text}
				</div>
			)}
			{pick?.kind === 'app' && (
				<div className="pick-result">
					<Capsule appid={pick.app.appid} kind="header" />
					<TextLink className="pick-title" onActivate={() => openStorePage(pick.app.appid)}>
						{pick.app.name}
					</TextLink>
					<div className="meta">
						{[
							`${pick.app.copies} ${pick.app.copies === 1 ? 'copy' : 'copies'}`,
							`owned by ${pick.app.owners.join(', ')}`,
							(() => {
								const s = formatSize(sizes().known(pick.app.appid));
								return s && s !== '?' ? `about ${s}` : '';
							})(),
						]
							.filter(Boolean)
							.join(' · ')}
					</div>
					<Button className="wide" onClick={() => runGame(pick.app.appid)}>
						Play in Steam
					</Button>
				</div>
			)}
		</>
	);

	// ------------------------------------------------------------------ Big Picture tab
	const inDialog = (body: ReactNode, extra = '') => (
		<div className={`flt gamepad flt-dialog${extra}`}>
			<style>{STYLES}</style>
			{body}
		</div>
	);
	useSteamModal(
		embedded && filterOpen && !!lib,
		(closeModal) =>
			inDialog(
				<SteamDialog
					title="Family Library Filters"
					closeModal={closeModal}
					description={
						<>
							Choose which family games this tab shows.{' '}
							{rows.length.toLocaleString()} of {(lib?.apps.length ?? 0).toLocaleString()} games match.
						</>
					}
				>
					<Focusable className="fd-rows" flow-children="column">
						{chips.map((c) => (
							<RadioRow
								key={c.label}
								selected={mode === c.mode && n === c.n}
								onSelect={() => setFilter(c.mode, c.n)}
								label={c.label}
								count={c.value}
							/>
						))}
					</Focusable>
					<FilterBlock title="Search">
						<div className="field search">
							<TextField {...placeholder('Search games')} bShowClearAction value={query} onChange={(e) => setQuery(e.target.value)} />
						</div>
					</FilterBlock>
					<FilterBlock title="Exact copy count">
						<div className="custom-row">
							<span>Show games with</span>
							<div className="field dd mode">
								<Dropdown
									rgOptions={MODE_OPTIONS}
									selectedOption={mode}
									menuLabel="Show games with"
									strDefaultLabel={MODE_OPTIONS.find((o) => o.data === mode)?.text}
									onChange={(o) => setMode(o.data as Mode)}
								/>
							</div>
							<div className="field num">
								<TextField
									mustBeNumeric
									rangeMin={0}
									aria-label="Number of copies"
									value={String(n)}
									onChange={(e) => setN(parseInt(e.target.value, 10) || 0)}
								/>
							</div>
							<span>copies</span>
						</div>
					</FilterBlock>
					{lib && (
						<FilterBlock title="Owned by">
							{memberOrder.map((id) => (
								<CheckRow
									key={id}
									checked={!!ownerSel?.has(id)}
									onChange={(on) => toggleOwner(id, on)}
									label={lib.members[id] || id}
									count={counts[id] || 0}
								/>
							))}
							{ownerSel && (
								<Focusable className="fd-check fd-action" onActivate={() => setOwnerSel(null)}>
									Show every owner
								</Focusable>
							)}
						</FilterBlock>
					)}
				</SteamDialog>,
				' flt-filters',
			),
		() => setFilterOpen(false),
		dialogParent,
	);
	useSteamModal(
		embedded && pickOpen && !!lib,
		(closeModal) =>
			inDialog(
				<SteamDialog title="Pick a random game" closeModal={closeModal}>
					<Focusable className="d-actions" flow-children="row">
						<Button primary disabled={picking} onClick={onPick}>
							{pick?.kind === 'app' ? 'Pick again' : 'Pick a game'}
						</Button>
					</Focusable>
					{pickResult}
					<FilterBlock title="Options">{pickOptions}</FilterBlock>
				</SteamDialog>,
			),
		() => setPickOpen(false),
		dialogParent,
	);
	const startPick = (e?: any) => {
		pressed(e);
		setPickOpen(true);
		onPick();
	};
	const showSortMenu = (target?: EventTarget) =>
		showContextMenu(
			<Menu label="Sort by">
				{SORT_OPTIONS.map((o) => (
					<MenuItem key={o.data} onSelected={() => onSort(o.data)}>
						{o.data === `${sortKey}:${sortDir}` ? `${o.text} (current)` : o.text}
					</MenuItem>
				))}
			</Menu>,
			target ?? dialogParent(),
		);
	const showOptionsMenu = (target?: EventTarget) =>
		showContextMenu(
			<Menu label="Family Library">
				<MenuItem disabled={!lib || picking} onSelected={startPick}>
					Pick a random game
				</MenuItem>
				<MenuItem disabled={!lib} onSelected={loadSizesForShown}>
					{sizeJob ? 'Stop loading sizes' : 'Load sizes for shown games'}
				</MenuItem>
				<MenuItem disabled={!!sizeJob || picking} onSelected={onClearSizes}>
					Clear saved sizes
				</MenuItem>
				<MenuItem disabled={!lib} onSelected={exportCsv}>
					Export CSV
				</MenuItem>
				<MenuItem onSelected={() => start(undefined, { fresh: true })}>Refresh</MenuItem>
				<MenuItem onSelected={() => showSettingsDialog(dialogParent())}>Settings</MenuItem>
				{supportReady && <MenuItem onSelected={() => openSupport('footer')}>Support this project</MenuItem>}
			</Menu>,
			target ?? dialogParent(),
		);
	// Remembers the element a controller button was pressed on, for dialogs and menus to open from.
	const pressed = (e?: any) => {
		const t: EventTarget | undefined = e?.currentTarget ?? e?.target ?? undefined;
		if (t) pressedOn.current = t;
		return t;
	};
	const openFilters = (e?: any) => {
		pressed(e);
		if (lib) setFilterOpen(true);
	};
	// In the tab, move focus to the first game once the library loads (or reloads), instead of
	// leaving it on whatever was focusable while it loaded.
	useEffect(() => {
		if (!embedded || view.kind !== 'library' || !lib) return undefined;
		const frame = requestAnimationFrame(() => {
			const tile = anchor.current?.parentElement?.querySelector<HTMLElement>('.g-grid .tile');
			tile?.focus();
		});
		return () => cancelAnimationFrame(frame);
	}, [embedded, view.kind, lib]);

	const padButtons = embedded
		? {
			onSecondaryButton: openFilters,
			onSecondaryActionDescription: 'Filter',
			onOptionsButton: (e: any) => showSortMenu(pressed(e)),
			onOptionsActionDescription: 'Sort by',
			onMenuButton: (e: any) => showOptionsMenu(pressed(e)),
			onMenuActionDescription: 'Options',
		}
		: {};
	// The tab's header sits outside this page, so it reaches these through tabActions.
	useEffect(() => {
		if (!embedded) return undefined;
		tabActions.filter = openFilters;
		tabActions.sort = (e) => showSortMenu(pressed(e));
		tabActions.menu = (e) => showOptionsMenu(pressed(e));
		return () => {
			tabActions.filter = tabActions.sort = tabActions.menu = undefined;
		};
	});
	const activeFilters = [
		query && `"${query}"`,
		!(mode === 'gte' && n === 0) && `${MODE_OPTIONS.find((o) => o.data === mode)?.text} ${n} ${n === 1 ? 'copy' : 'copies'}`,
		ownerSel && `owned by ${[...ownerSel].map((id) => lib?.members[id] || id).join(' or ')}`,
	].filter(Boolean);

	return (
		<Focusable className={['flt', gamepad && 'gamepad', embedded && 'embedded'].filter(Boolean).join(' ')} {...padButtons}>
			<style>{STYLES}</style>
			<span ref={anchor} hidden />

			{!embedded && <div className="top">
				<Focusable className="top-inner" flow-children="row">
					{!embedded && <LogoTile className="logo" />}
					<div className="titles">
						{!embedded && <h1>Family Library Tools</h1>}
						<div className="sub">{lib?.groupName || 'Steam Family library'}</div>
					</div>
					{supportReady && (
						<span>
							<TextLink onActivate={() => openSupport('header')}>Support this project</TextLink>
							{supportNoteEl('header')}
						</span>
					)}
					{view.kind !== 'paste' && (lib || view.kind === 'status') && (
						<Button onClick={() => start(undefined, { fresh: true })}>Refresh</Button>
					)}
				</Focusable>
			</div>}

			<div className="body">
				{view.kind === 'status' && (
					<section className="status">
						{loading && <Spinner className="spinner big" />}
						<div className={view.error ? 'err' : ''}>{view.message}</div>
						{!!view.actions?.length && (
							<Focusable className="status-actions" flow-children="row">
								{view.actions.map((a) => (
									<Button key={a.label} primary={a.primary} onClick={a.onClick}>
										{a.label}
									</Button>
								))}
							</Focusable>
						)}
						{view.tip && (
							<p className="tip">
								{embedded ? (
									<>
										Want this tab to open instantly? Press the menu button, choose <b>Settings</b> and turn on{' '}
										<b>Load my family library when Steam starts</b>.
									</>
								) : (
									<>
										Want this page to open instantly? Turn on <b>Load my family library when Steam starts</b> under
										Family Library Tools in the Millennium plugin menu.
									</>
								)}
							</p>
						)}
					</section>
				)}

				{view.kind === 'paste' && (
					<section className="panel">
						<h2>Paste your Steam session</h2>
						<p>
							The plugin could not read your Steam login automatically. As a fallback, sign in to{' '}
							<b>store.steampowered.com</b> in a web browser, press F12, open <b>Application</b> (Chrome, Brave,
							Edge) or <b>Storage</b> (Firefox) &gt; <b>Cookies</b> &gt; <b>https://store.steampowered.com</b>, and
							copy the <b>Value</b> of <b>steamLoginSecure</b>.
						</p>
						<p className="muted">It is kept in memory only and never saved. Treat it like a password and never share it.</p>
						<Focusable className="row" flow-children="row">
							<div className="field grow">
								<TextField
									bIsPassword
									{...placeholder('Paste steamLoginSecure value')}
									value={pasteValue}
									onChange={(e) => setPasteValue(e.target.value)}
									onKeyDown={(e) => e.key === 'Enter' && submitPaste()}
								/>
							</div>
							<Button primary onClick={submitPaste}>
								Use it
							</Button>
						</Focusable>
						<p className="err">{view.error}</p>
						<TextLink onActivate={() => start()}>Back</TextLink>
					</section>
				)}

				{view.kind === 'library' && lib && embedded && (
					<Focusable className="grid-view" flow-children="column">
						<Focusable className="g-bar" flow-children="row">
							<Button primary disabled={picking} onClick={startPick}>
								Pick a random game
							</Button>
							<span className="g-summary">
								{rows.length.toLocaleString()} of {lib.apps.length.toLocaleString()} games
								{activeFilters.length ? `: ${activeFilters.join(', ')}` : ` in ${lib.groupName || 'your family'}`}
							</span>
							<span className="spacer" />
							{(sizeJob || sizeProgress || exportMsg) && (
								<span className="muted progress">
									{sizeJob && <Spinner className="spinner" />}
									{sizeProgress || exportMsg}
								</span>
							)}
							{supportReady && (
								<span className="g-support">
									<TextLink onActivate={() => openSupport('header')}>Support this project</TextLink>
									{supportNoteEl('header')}
								</span>
							)}
						</Focusable>
						<Focusable className="g-grid" flow-children="grid">
							{rows.map((a) => (
								<Tile
									key={a.appid}
									appid={a.appid}
									name={a.name}
									copies={a.copies}
									owners={a.owners}
									size={formatSize(sizes().known(a.appid))}
								/>
							))}
						</Focusable>
						{!rows.length && <p className="status">No games match these filters. Press X to change them.</p>}
					</Focusable>
				)}

				{view.kind === 'library' && lib && !embedded && (
					<Focusable className="layout" flow-children="row">
						<Focusable className="main" flow-children="column">
							<Focusable className="searchbar" flow-children="row">
								<div className="field search">
									<TextField {...placeholder('Search games')} bShowClearAction value={query} onChange={(e) => setQuery(e.target.value)} />
								</div>
								<span className="spacer" />
								<span className="muted">Sort by</span>
								<div className="field dd sort">
									<Dropdown
										rgOptions={SORT_OPTIONS}
										selectedOption={`${sortKey}:${sortDir}`}
										menuLabel="Sort by"
										strDefaultLabel={SORT_OPTIONS.find((o) => o.data === `${sortKey}:${sortDir}`)?.text}
										onChange={(o) => onSort(o.data as string)}
									/>
								</div>
							</Focusable>
							<Focusable className="resultsbar" flow-children="row">
								<span>
									{rows.length.toLocaleString()} of {lib.apps.length.toLocaleString()} games match your filters.
								</span>
								<span className="spacer" />
								<span className="muted">{exportMsg}</span>
								<Button onClick={exportCsv}>Export CSV</Button>
							</Focusable>

							<Focusable className="results" flow-children="column">
								{rows.map((a) => {
									const entry = sizes().known(a.appid);
									return (
										<Focusable key={a.appid} className="result" onActivate={() => openStorePage(a.appid)}>
											<Capsule appid={a.appid} />
											<div className="r-main">
												<div className="r-name">{a.name}</div>
												<div className="r-owners">{a.owners.join(', ')}</div>
											</div>
											<div className="r-size" title={entry && entry.gb === null ? 'No storage requirement listed on the store page' : undefined}>
												{formatSize(entry)}
											</div>
											<div className="r-copies">
												<b>{a.copies}</b> {a.copies === 1 ? 'copy' : 'copies'}
											</div>
										</Focusable>
									);
								})}
							</Focusable>
							{!rows.length && <p className="status">No games match these filters.</p>}
						</Focusable>

						<Focusable className="side" flow-children="column">
							<Section title="Pick a random game" startClosed>
								<Button primary className="wide" disabled={picking} onClick={onPick}>
									{pick?.kind === 'app' ? 'Pick again' : 'Pick a random game'}
								</Button>
								{pickOptions}
								{pickResult}
							</Section>

							<Section title="Narrow by copies">{copiesFilters}</Section>

							<Section title="Narrow by owner">{ownerFilters}</Section>

							<Section title="Install sizes" startClosed>
								<Button className="wide" onClick={loadSizesForShown}>
									{sizeJob ? 'Stop' : 'Load sizes for shown games'}
								</Button>
								<Button className="wide" disabled={!!sizeJob || picking} onClick={onClearSizes}>
									Clear saved sizes
								</Button>
								{(sizeJob || sizeProgress) && (
									<div className="muted progress">
										{sizeJob && <Spinner className="spinner" />}
										{sizeProgress}
									</div>
								)}
								<p className="hint">
									Sizes come from each game's listed storage requirement on its store page, so they are estimates. They
									are saved on this computer for 30 days.
								</p>
							</Section>
						</Focusable>
					</Focusable>
				)}
			</div>

			<footer className="footer">
				<span>
					Unofficial tool. Not affiliated with or endorsed by Valve or Steam. Your login stays on this computer and is only
					sent to Steam.
				</span>
				<span className="muted">v{PLUGIN_VERSION}</span>
				{supportReady && (
					<span>
						{SUPPORT_TEXT}{' '}
						<TextLink onActivate={() => openSupport('footer')}>Support this project</TextLink>
						{supportNoteEl('footer')}
					</span>
				)}
			</footer>
		</Focusable>
	);
}
