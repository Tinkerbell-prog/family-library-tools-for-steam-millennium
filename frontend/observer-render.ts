// Patches the render of one of Steam's MobX observer class components.
//
// An observer class's prototype render runs once per instance: it locks a reactive render onto the
// instance with Object.defineProperty (non-writable, non-configurable) and every later redraw uses
// that locked render. So we wrap the prototype render, and while it runs we intercept that one
// defineProperty call to wrap the locked render too. That way `decorate` sees every draw of every
// instance created after this call. Instances that already exist keep their locked render.
export type Decorate = (instance: any, ret: any) => any;

export function patchObserverRender(cls: any, decorate: Decorate): () => void {
	const proto = cls.prototype;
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
