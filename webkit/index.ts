// Store page script for Millennium: adds family copy counts to the client's Store, desktop and
// Big Picture. The page code is shared with the Decky plugin (frontend/steam-ui/store-page.ts);
// this file only connects it to the plugin's main script, which loads the family library
// (familyStatus, bundleStatus and optionsStatus in frontend/index.tsx).
import { startStorePage, type BundleReply, type FamilyStatusReply, type OptionBar, type StoreItem } from '../frontend/steam-ui/store-page';

// Functions the plugin's main script offers this page (marked @ffi there). Millennium passes
// only plain values between them and garbles non-ASCII text both ways, so the items and the
// answers both travel as URL-encoded JSON. Each answer arrives wrapped as { type, value }.
declare const frontend: {
	familyStatus(appid: string): Promise<unknown>;
	bundleStatus(encodedItems: string): Promise<unknown>;
	optionsStatus(encodedOptions: string): Promise<unknown>;
};

/** The answer's text, whether it arrives as a string or wrapped as { type: 'string', value }. */
function replyText(reply: unknown): string | null {
	if (typeof reply === 'string') return reply;
	const value = (reply as { value?: unknown } | null)?.value;
	return typeof value === 'string' ? value : null;
}

const LOG = '[Family Library Tools]';

// Calls to the plugin go one at a time: Millennium loses or holds up answers when several are
// waiting at once.
let queue: Promise<unknown> = Promise.resolve();

function ask<T>(what: string, call: () => Promise<unknown>): Promise<T | null> {
	const next = queue.then(() => askNow<T>(what, call));
	queue = next;
	return next;
}

async function askNow<T>(what: string, call: () => Promise<unknown>): Promise<T | null> {
	try {
		const reply = await call();
		const text = replyText(reply);
		if (text === null) {
			console.warn(LOG, `Unexpected ${what} reply from the plugin`, reply);
			return null;
		}
		return JSON.parse(decodeURIComponent(text)) as T | null;
	} catch (e) {
		console.warn(LOG, `Could not get the ${what} from the plugin`, e); // add nothing
		return null;
	}
}

const encode = (value: unknown) => encodeURIComponent(JSON.stringify(value));

export default async function main() {
	startStorePage({
		familyStatus: (appid: string) => ask<FamilyStatusReply>('copy count', () => frontend.familyStatus(appid)),
		bundleStatus: (items: StoreItem[]) => ask<BundleReply>('bundle copy counts', () => frontend.bundleStatus(encode(items))),
		optionsStatus: (options: StoreItem[][]) =>
			ask<OptionBar[]>('purchase option copy counts', () => frontend.optionsStatus(encode(options))),
	});
}
