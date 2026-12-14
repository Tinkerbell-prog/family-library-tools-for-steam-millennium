// The Family Library window: copy counts, filters, owner checklist, random picker, sizes and CSV.
// UI and Steam-client glue only. All Steam logic lives in ./core, shared with the browser extension.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
	DialogButton,
	DialogButtonPrimary,
	type DialogButtonProps,
	Dropdown,
	Focusable,
	Spinner,
	TextField,
	type TextFieldProps,
	Toggle,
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
import { STYLES } from './styles';
import { LogoTile } from './logo';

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
const SORT_LABELS: Record<SortKey, string> = { name: 'Game', copies: 'Copies', size: 'Size' };
const MODE_OPTIONS: { data: Mode; label: string }[] = [
	{ data: 'gte', label: 'at least' },
	{ data: 'eq', label: 'exactly' },
	{ data: 'lte', label: 'at most' },
];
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

// Steam's dialog button; primary gets the highlighted style.
function Button({ primary, className = 'btn', ...props }: { primary?: boolean } & DialogButtonProps) {
	return primary ? <DialogButtonPrimary className={className} {...props} /> : <DialogButton className={className} {...props} />;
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

// onBack is set when the view is shown as a page in the Steam window rather than a pop-out.
// initialQuery pre-fills the search (from the game right-click menu) and shows every copy count.
export function FamilyLibrary({ onBack, initialQuery = '' }: { onBack?: () => void; initialQuery?: string } = {}) {
	const [view, setView] = useState<View>({ kind: 'status', message: 'Loading...' });
	const [lib, setLib] = useState<FamilyLibraryData | null>(null);
	const [pasted, setPasted] = useState<Session | null>(null); // manual fallback, memory only
	const [mode, setMode] = useState<Mode>('gte');
	const [n, setN] = useState(initialQuery ? 0 : 2);
	const [query, setQuery] = useState(initialQuery);
	const [ownerSel, setOwnerSel] = useState<Set<string> | null>(null);
	const [sortKey, setSortKey] = useState<SortKey>('copies');
	const [sortDir, setSortDir] = useState<1 | -1>(-1);
	const [ownersOpen, setOwnersOpen] = useState(false);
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
	const supportTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	const unmounted = useRef(false);
	const ownersRef = useRef<HTMLDivElement>(null);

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

	// Close the owner popup on a click outside it or Escape (in whichever window this renders).
	useEffect(() => {
		if (!ownersOpen) return undefined;
		const doc = ownersRef.current?.ownerDocument;
		if (!doc) return undefined;
		const onDown = (e: MouseEvent) => {
			if (!ownersRef.current?.contains(e.target as Node)) setOwnersOpen(false);
		};
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') setOwnersOpen(false);
		};
		doc.addEventListener('mousedown', onDown);
		doc.addEventListener('keydown', onKey);
		return () => {
			doc.removeEventListener('mousedown', onDown);
			doc.removeEventListener('keydown', onKey);
		};
	}, [ownersOpen]);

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

	function onSort(key: SortKey) {
		if (sortKey === key) setSortDir((d) => (d === 1 ? -1 : 1));
		else {
			setSortKey(key);
			setSortDir(key === 'copies' ? -1 : 1);
		}
	}

	function toggleOwner(id: string, on: boolean) {
		if (!lib) return;
		const next = new Set(ownerSel ?? lib.memberIds);
		if (on) next.add(id);
		else next.delete(id);
		setOwnerSel(next.size === lib.memberIds.length ? null : next);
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

	const sortHeader = (key: SortKey, className?: string) => (
		<th className={className}>
			<TextLink className="th-link" onActivate={() => onSort(key)}>
				{SORT_LABELS[key]}
				{key === sortKey ? (sortDir > 0 ? ' ▲' : ' ▼') : ''}
			</TextLink>
		</th>
	);

	const loading = view.kind === 'status' && !view.error && !view.actions?.length;

	return (
		<div className="flt">
			<style>{STYLES}</style>

			<Focusable className="top" flow-children="row">
				{onBack && <Button onClick={onBack}>Back</Button>}
				<LogoTile className="logo" />
				<div className="titles">
					<h1>Family Library Tools</h1>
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
								Want this page to open instantly? Turn on <b>Load my family library when Steam starts</b> under
								Family Library Tools in the Millennium plugin menu.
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

				{view.kind === 'library' && lib && (
					<section>
						<Focusable className="chips" flow-children="row">
							{chips.map((c) => (
								<Button key={c.label} primary={mode === c.mode && n === c.n} className="btn chip" onClick={() => setFilter(c.mode, c.n)}>
									<b>{c.value}</b>
									{c.label}
								</Button>
							))}
						</Focusable>

						<Focusable className="controls" flow-children="row">
							<span>Show games with</span>
							<div className="field mode">
								<Dropdown
									rgOptions={MODE_OPTIONS}
									selectedOption={mode}
									menuLabel="Show games with"
									strDefaultLabel={MODE_OPTIONS.find((o) => o.data === mode)?.label}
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
							<div className="field search">
								<TextField {...placeholder('Search games')} bShowClearAction value={query} onChange={(e) => setQuery(e.target.value)} />
							</div>
							<Button onClick={exportCsv}>Export CSV</Button>
							<span className="muted">{exportMsg}</span>
							<span className="count muted">
								{rows.length} of {lib.apps.length} games
							</span>
						</Focusable>

						<Focusable className="picker" flow-children="row">
							<Button primary disabled={picking} onClick={onPick}>
								Pick a random game
							</Button>
							<span className="check">
								<Toggle value={sizeOn} onChange={setSizeOn} />
								<span>Max install size</span>
							</span>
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
							<span className={sizeOn ? '' : 'muted'}>GB</span>
							<span className="check">
								<Toggle value={allowUnknown} disabled={!sizeOn} onChange={setAllowUnknown} />
								<span className={sizeOn ? '' : 'muted'}>Allow unknown sizes</span>
							</span>
							<span className="spacer" />
							<Button onClick={loadSizesForShown}>{sizeJob ? 'Stop' : 'Load sizes for shown games'}</Button>
							<Button disabled={!!sizeJob || picking} onClick={onClearSizes}>
								Clear saved sizes
							</Button>
							<span className="muted progress">
								{sizeJob && <Spinner className="spinner" />}
								{sizeProgress}
							</span>
						</Focusable>
						<p className="hint muted">
							The picker chooses from the games currently shown, so search, copy count and owner filters all apply. Sizes
							come from each game's listed storage requirement on its store page, so they are estimates. They are saved on
							this computer for 30 days.
						</p>

						{pick?.kind === 'msg' && (
							<div className="pick-result msg">
								{picking && <Spinner className="spinner" />}
								{pick.text}
							</div>
						)}
						{pick?.kind === 'app' && (
							<div className="pick-result">
								<Capsule appid={pick.app.appid} kind="header" />
								<div>
									<h3>
										<TextLink className="pick-title" onActivate={() => openStorePage(pick.app.appid)}>
											{pick.app.name}
										</TextLink>
									</h3>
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
									<Focusable className="btns" flow-children="row">
										<Button primary disabled={picking} onClick={onPick}>
											Pick again
										</Button>
										<Button onClick={() => runGame(pick.app.appid)}>Play in Steam</Button>
									</Focusable>
								</div>
							</div>
						)}

						<table>
							<thead>
								<tr>
									{sortHeader('name')}
									{sortHeader('copies', 'num')}
									{sortHeader('size', 'size')}
									<th className="owners-th">
										<div className="owners-anchor" ref={ownersRef}>
											<TextLink
												className={`th-link menu-link${ownerSel ? ' filtered' : ''}${ownersOpen ? ' open' : ''}`}
												onActivate={() => setOwnersOpen((o) => !o)}
											>
												{ownerSel ? `Owned by (${ownerSel.size} of ${lib.memberIds.length})` : 'Owned by'}
											</TextLink>
											{ownersOpen && (
												<Focusable className="owners-pop" flow-children="column" onCancelButton={() => setOwnersOpen(false)}>
													<div className="owners-title">Show games owned by</div>
													<Focusable className="owners-actions" flow-children="row">
														<Button onClick={() => setOwnerSel(null)}>Select all</Button>
														<Button onClick={() => setOwnerSel(new Set())}>Clear</Button>
													</Focusable>
													<Focusable className="owners-grid" flow-children="column">
														{memberOrder.map((id) => (
															<span key={id} className="check owner">
																<Toggle value={!ownerSel || ownerSel.has(id)} onChange={(on) => toggleOwner(id, on)} />
																<span>{lib.members[id] || id}</span>
																<span className="muted">{counts[id] || 0}</span>
															</span>
														))}
													</Focusable>
												</Focusable>
											)}
										</div>
									</th>
								</tr>
							</thead>
							<tbody>
								{rows.map((a) => {
									const entry = sizes().known(a.appid);
									return (
										<tr key={a.appid}>
											<td>
												<div className="game">
													<Capsule appid={a.appid} />
													<TextLink className="game-name" onActivate={() => openStorePage(a.appid)}>
														{a.name}
													</TextLink>
												</div>
											</td>
											<td>
												<span className={`pill c${Math.min(a.copies, 3)}`}>{a.copies}</span>
											</td>
											<td className="size" title={entry && entry.gb === null ? 'No storage requirement listed on the store page' : undefined}>
												{formatSize(entry)}
											</td>
											<td className="owners">{a.owners.join(', ')}</td>
										</tr>
									);
								})}
							</tbody>
						</table>
						{!rows.length && <p className="status">No games match these filters.</p>}
					</section>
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
		</div>
	);
}
