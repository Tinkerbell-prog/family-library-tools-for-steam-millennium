// Opens the Family Library page, optionally searching for one game (used by the game context menu).
import { Navigation } from 'millennium';

export const PAGE_ROUTE = '/family-library';

export interface PageRequest {
	query: string;
	seq: number;
}

let pending: PageRequest = { query: '', seq: 0 };
const listeners = new Set<(req: PageRequest) => void>();

export function openFamilyLibrary(query = '') {
	pending = { query, seq: pending.seq + 1 };
	listeners.forEach((fn) => fn(pending));
	Navigation.Navigate(PAGE_ROUTE);
}

export const currentRequest = () => pending;

// Lets an open page pick up a new request (for example a second right-click while it is showing).
export function onRequest(fn: (req: PageRequest) => void): () => void {
	listeners.add(fn);
	return () => {
		listeners.delete(fn);
	};
}
