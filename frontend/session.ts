// Finds the signed-in account's session inside the Steam client.
//
// The SteamID comes from the client itself. The access token comes from the
// steamLoginSecure cookie that the client's built-in Store is signed in with, read from the
// client's own cookie store through the Chrome DevTools Protocol. This is the same cookie the
// browser extension reads. Nothing is saved; the session lives in memory only.
import { ChromeDevToolsProtocol } from 'millennium';
import { parseLoginValue } from './core/index.js';

export type Session = { steamid: string; token: string };

type Cookie = { name: string; value: string; domain?: string };

const COOKIE_NAME = 'steamLoginSecure';
const COOKIE_DOMAINS = ['store.steampowered.com', 'steamcommunity.com'];

/** SteamID64 of the account signed in to the client, or null. */
export function clientSteamId(): string | null {
	try {
		const id = String((window as any).App?.m_CurrentUser?.strSteamID ?? '');
		return /^\d{17}$/.test(id) ? id : null;
	} catch (_) {
		return null;
	}
}

async function readCookies(): Promise<Cookie[]> {
	const cdp = ChromeDevToolsProtocol as any;
	const attempts: Array<() => Promise<any>> = [
		() => cdp.send('Storage.getCookies', {}),
		() => cdp.send('Network.getCookies', { urls: COOKIE_DOMAINS.map((d) => `https://${d}/`) }),
	];
	for (const attempt of attempts) {
		try {
			const r = await attempt();
			if (Array.isArray(r?.cookies)) return r.cookies as Cookie[];
		} catch (_) {
			/* try the next method */
		}
	}
	return [];
}

export type SessionResult = {
	session: Session | null;
	/** Why there is no session, when session is null. */
	reason?: 'no-user' | 'no-cookie' | 'other-account';
};

/** Look up the session. Never throws. */
export async function findClientSession(): Promise<SessionResult> {
	const steamid = clientSteamId();
	if (!steamid) return { session: null, reason: 'no-user' };

	const candidates = (await readCookies()).filter(
		(c) => c.name === COOKIE_NAME && COOKIE_DOMAINS.some((d) => (c.domain || '').replace(/^\./, '') === d),
	);
	let otherAccount = false;
	for (const c of candidates) {
		const s = parseLoginValue(c.value) as Session | null;
		if (!s) continue;
		if (s.steamid === steamid) return { session: s };
		otherAccount = true;
	}
	return { session: null, reason: otherAccount ? 'other-account' : 'no-cookie' };
}
