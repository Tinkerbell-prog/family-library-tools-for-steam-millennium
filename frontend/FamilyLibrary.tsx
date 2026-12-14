// The Family Library window: copy counts, filters, owner checklist, random picker, sizes and CSV.
// UI and Steam-client glue only. All Steam logic lives in ./core, shared with the browser extension.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
const supportReady = /^https:\/\//.test(SUPPORT_URL) && !SUPPORT_URL.includes('YOUR_');

function Capsule({ appid, kind = 'capsule_184x69' }: { appid: number; kind?: string }) {
	const [hidden, setHidden] = useState(false);
	return (
		<img
			loading="lazy"
			alt=""
			style={hidden ? { visibility: 'hidden' } : undefined}
			src={`https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${appid}/${kind}.jpg`}
			onError={() => setHidden(true)}
		/>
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
	const [menuOpen, setMenuOpen] = useState(false);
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
	const menuRef = useRef<HTMLTableCellElement>(null);
	const unmounted = useRef(false);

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

	// Close the owner menu on outside click or Escape (in whichever window this renders).
	useEffect(() => {
		if (!menuOpen) return undefined;
		const doc = menuRef.current?.ownerDocument;
		if (!doc) return undefined;
		const onClick = (e: MouseEvent) => {
			if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
		};
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') setMenuOpen(false);
		};
		doc.addEventListener('mousedown', onClick);
		doc.addEventListener('keydown', onKey);
		return () => {
			doc.removeEventListener('mousedown', onClick);
			doc.removeEventListener('keydown', onKey);
		};
	}, [menuOpen]);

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

	const sortHeader = (key: SortKey, className: string) => (
		<th className={`sortable ${className}`} onClick={() => onSort(key)}>
			{SORT_LABELS[key]}
			{key === sortKey ? (sortDir > 0 ? ' ▲' : ' ▼') : ''}
		</th>
	);

	return (
		<div className="flt">
			<style>{STYLES}</style>

			<header className="top">
				{onBack && (
					<button type="button" className="btn" onClick={onBack}>
						Back
					</button>
				)}
				<div className="titles">
					<h1>Family Library Tools</h1>
					<div className="sub">{lib?.groupName || 'Steam Family library'}</div>
				</div>
				{supportReady && (
					<span>
						<button type="button" className="link-btn" onClick={() => openSupport('header')}>
							Support this project
						</button>
						{supportNoteEl('header')}
					</span>
				)}
				{view.kind !== 'paste' && (lib || view.kind === 'status') && (
					<button type="button" className="btn" onClick={() => start(undefined, { fresh: true })}>
						Refresh
					</button>
				)}
			</header>

			<div className="body">
				{view.kind === 'status' && (
					<section className="status">
						<div className={view.error ? 'err' : ''}>{view.message}</div>
						<div>
							{view.actions?.map((a) => (
								<button key={a.label} type="button" className={`btn${a.primary ? ' primary' : ''}`} onClick={a.onClick}>
									{a.label}
								</button>
							))}
						</div>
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
						<div className="row">
							<input
								type="password"
								placeholder="Paste steamLoginSecure value"
								value={pasteValue}
								onChange={(e) => setPasteValue(e.target.value)}
								onKeyDown={(e) => e.key === 'Enter' && submitPaste()}
							/>
							<button type="button" className="btn primary" onClick={submitPaste}>
								Use it
							</button>
						</div>
						<p className="err">{view.error}</p>
						<button type="button" className="link-btn" onClick={() => start()}>
							Back
						</button>
					</section>
				)}

				{view.kind === 'library' && lib && (
					<section>
						<div className="chips">
							{chips.map((c) => (
								<button
									key={c.label}
									type="button"
									className={`chip${mode === c.mode && n === c.n ? ' active' : ''}`}
									onClick={() => setFilter(c.mode, c.n)}
								>
									<b>{c.value}</b>
									{c.label}
								</button>
							))}
						</div>

						<div className="controls">
							<label>
								Show games with{' '}
								<select value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
									<option value="gte">at least</option>
									<option value="eq">exactly</option>
									<option value="lte">at most</option>
								</select>
							</label>
							<input
								type="number"
								min={0}
								value={n}
								aria-label="Number of copies"
								onChange={(e) => setN(parseInt(e.target.value, 10) || 0)}
							/>{' '}
							copies
							<input type="search" placeholder="Search games" value={query} onChange={(e) => setQuery(e.target.value)} />
							<button type="button" className="btn" onClick={exportCsv}>
								Export CSV
							</button>
							<span className="muted">{exportMsg}</span>
							<span className="count muted">
								{rows.length} of {lib.apps.length} games
							</span>
						</div>

						<div className="picker">
							<button type="button" className="btn primary" disabled={picking} onClick={onPick}>
								Pick a random game
							</button>
							<label className="check">
								<input type="checkbox" checked={sizeOn} onChange={(e) => setSizeOn(e.target.checked)} /> Max install size
							</label>
							<span className="size-input">
								<input
									type="number"
									min={0.1}
									step={0.5}
									value={sizeMax}
									disabled={!sizeOn}
									aria-label="Maximum install size in GB"
									onChange={(e) => setSizeMax(e.target.value)}
								/>{' '}
								GB
							</span>
							<label className="check">
								<input
									type="checkbox"
									checked={allowUnknown}
									disabled={!sizeOn}
									onChange={(e) => setAllowUnknown(e.target.checked)}
								/>{' '}
								Allow unknown sizes
							</label>
							<span className="spacer" />
							<button type="button" className="btn" onClick={loadSizesForShown}>
								{sizeJob ? 'Stop' : 'Load sizes for shown games'}
							</button>
							<button type="button" className="btn" disabled={!!sizeJob || picking} onClick={onClearSizes}>
								Clear saved sizes
							</button>
							<span className="muted">{sizeProgress}</span>
						</div>
						<p className="hint muted">
							The picker chooses from the games currently shown, so search, copy count and owner filters all apply. Sizes
							come from each game's listed storage requirement on its store page, so they are estimates. They are saved on
							this computer for 30 days.
						</p>

						{pick?.kind === 'msg' && <div className="pick-result msg">{pick.text}</div>}
						{pick?.kind === 'app' && (
							<div className="pick-result">
								<Capsule appid={pick.app.appid} kind="header" />
								<div>
									<h3>
										<button type="button" className="link-btn" onClick={() => openStorePage(pick.app.appid)}>
											{pick.app.name}
										</button>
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
									<div className="btns">
										<button type="button" className="btn primary" onClick={onPick}>
											Pick again
										</button>
										<button type="button" className="btn" onClick={() => runGame(pick.app.appid)}>
											Play in Steam
										</button>
									</div>
								</div>
							</div>
						)}

						<table>
							<thead>
								<tr>
									{sortHeader('name', '')}
									{sortHeader('copies', 'num')}
									{sortHeader('size', 'size')}
									<th className="owners-th" ref={menuRef}>
										<button
											type="button"
											className={`th-btn${ownerSel ? ' filtered' : ''}`}
											aria-haspopup="true"
											aria-expanded={menuOpen}
											onClick={() => setMenuOpen((o) => !o)}
										>
											{ownerSel ? `Owned by (${ownerSel.size} of ${lib.memberIds.length})` : 'Owned by'}
										</button>
										{menuOpen && (
											<div className="menu">
												<div className="menu-actions">
													<button type="button" className="link-btn" onClick={() => setOwnerSel(null)}>
														Select all
													</button>
													<button type="button" className="link-btn" onClick={() => setOwnerSel(new Set())}>
														Clear
													</button>
												</div>
												<div className="owner-list">
													{memberOrder.map((id) => (
														<label key={id}>
															<input
																type="checkbox"
																checked={!ownerSel || ownerSel.has(id)}
																onChange={(e) => toggleOwner(id, e.target.checked)}
															/>
															<span>{lib.members[id] || id}</span>
															<span className="n">{counts[id] || 0}</span>
														</label>
													))}
												</div>
												<p className="menu-note muted">Shows games owned by any checked member.</p>
											</div>
										)}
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
													<button type="button" className="link-btn" onClick={() => openStorePage(a.appid)}>
														{a.name}
													</button>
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
						<button type="button" className="link-btn" onClick={() => openSupport('footer')}>
							Support this project
						</button>
						{supportNoteEl('footer')}
					</span>
				)}
			</footer>
		</div>
	);
}
