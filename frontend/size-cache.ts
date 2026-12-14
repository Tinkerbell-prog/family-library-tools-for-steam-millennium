// Persists the core size service's cache in the Steam client's localStorage.
// Only app IDs, listed sizes and lookup times are stored; never anything about the account.

const KEY = 'family-library-tools:size-cache';

export type SizeEntries = Record<string, { gb: number | null; t: number }>;

type Storage = { getItem(k: string): string | null; setItem(k: string, v: string): void };

function storage(): Storage | null {
	try {
		return globalThis.localStorage ?? null;
	} catch (_) {
		return null;
	}
}

export function loadSizeCache(store: Storage | null = storage()): SizeEntries {
	try {
		const parsed = JSON.parse(store?.getItem(KEY) || '{}');
		return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
	} catch (_) {
		return {};
	}
}

/** Returns a debounced saver to pass as the size service's onChange. */
export function sizeCacheSaver(store: Storage | null = storage(), delayMs = 500) {
	let timer: ReturnType<typeof setTimeout> | undefined;
	return (entries: SizeEntries) => {
		clearTimeout(timer);
		timer = setTimeout(() => {
			try {
				store?.setItem(KEY, JSON.stringify(entries));
			} catch (_) {
				/* storage full or unavailable: sizes just get looked up again later */
			}
		}, delayMs);
	};
}
