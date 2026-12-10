/** Generic class constructor accepted by localized component helpers. */
export type ComponentConstructor = new (...args: Array<never>) => object;

/** Constructor signature compatible with `@spraxium/components` services and factories. */
export type ComponentsTargetConstructor = new (...args: Array<unknown>) => object;
