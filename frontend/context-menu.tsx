// Adds "Show in Family Library" to the game right-click menu in the Steam library.
//
// Steam's menu is a MobX observer class. Its prototype render runs once per menu: it locks a
// reactive render onto the instance with Object.defineProperty (non-writable, non-configurable)
// and every later redraw uses that locked render. So we wrap the prototype render, and while it
// runs we intercept that one defineProperty call to wrap the locked render too. That way the item
// is added on every draw. If Steam's internals change, this logs a warning and does nothing.
import { fakeRenderComponent, findModule, MenuItem } from 'millennium';
import { openFamilyLibrary } from './navigation';

const ITEM_KEY = 'family-library-tools';
const LOG = '[Family Library Tools]';
const RETRY_MS = 1000;
const RETRY_LIMIT = 30;

const src = (v: unknown) => {
	try {
		return Function.prototype.toString.call(v);
	} catch {
		return '';
	}
};

function findMenuComponent(): any {
	const mod = findModule(
		(m: any) =>
			m && typeof m === 'object' && Object.values(m).some((v) => typeof v === 'function' && src(v).includes('LibraryContextMenu')),
	);
	const outer = mod && Object.values(mod).find((v) => typeof v === 'function' && src(v).includes('navigator:'));
	return outer ? fakeRenderComponent(outer as Function)?.type : null;
}

function gameName(appid: number): string {
	try {
		return (window as any).appStore?.GetAppOverviewByAppID(appid)?.display_name || '';
	} catch {
		return '';
	}
}

function addItem(children: unknown, appid: number | undefined) {
	if (!Array.isArray(children) || !appid) return;
	const existing = children.findIndex((c: any) => c?.key === ITEM_KEY);
	if (existing !== -1) children.splice(existing, 1);
	children.push(
		<MenuItem key={ITEM_KEY} onSelected={() => openFamilyLibrary(gameName(appid))}>
			Show in Family Library
		</MenuItem>,
	);
}

// Adds our item to one rendered menu. Never throws: on any error Steam's menu is left unchanged.
function decorate(instance: any, ret: any) {
	try {
		addItem(ret?.props?.children, instance?.props?.overview?.appid);
	} catch (e) {
		console.warn(LOG, 'Context menu patch failed', e);
	}
	return ret;
}

function attach(menu: any): () => void {
	const proto = menu.prototype;
	const original = proto.render;

	proto.render = function (this: any, ...args: any[]) {
		const instance = this;
		const realDefine = Object.defineProperty;
		// Only intercepts the instance's own "render" lock; every other call passes straight through.
		Object.defineProperty = function (target: any, prop: PropertyKey, desc: PropertyDescriptor) {
			if (target === instance && prop === 'render' && typeof desc?.value === 'function') {
				const locked = desc.value;
				desc = {
					...desc,
					value: function (this: any, ...a: any[]) {
						return decorate(instance, locked.apply(this, a));
					},
				};
			}
			return realDefine(target, prop, desc);
		} as typeof Object.defineProperty;
		try {
			return original.apply(this, args);
		} finally {
			Object.defineProperty = realDefine;
		}
	};

	return () => {
		if (proto.render !== original) proto.render = original;
	};
}

export function patchGameContextMenu(): () => void {
	let stopped = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let attempts = 0;
	let unpatch: (() => void) | null = null;

	const tryPatch = () => {
		if (stopped) return;
		let menu: any;
		try {
			menu = findMenuComponent();
		} catch (e) {
			console.warn(LOG, 'Could not find the game context menu', e);
		}
		if (typeof menu?.prototype?.render !== 'function') {
			if (++attempts < RETRY_LIMIT) timer = setTimeout(tryPatch, RETRY_MS);
			else console.warn(LOG, 'Game context menu not found; skipping the menu item');
			return;
		}
		unpatch = attach(menu);
	};

	tryPatch();
	return () => {
		stopped = true;
		clearTimeout(timer);
		unpatch?.();
	};
}
